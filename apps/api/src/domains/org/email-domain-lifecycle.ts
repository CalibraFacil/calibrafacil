import { withOrg } from "../../lib/org-context";
import { readEmailConfig } from "@calibra-facil/config";
import {
  organization,
  organizationEmailDomain,
  organizationEventLog,
} from "@calibra-facil/db/schema";
import {
  createResendDomain,
  deleteResendDomain,
  type ResendFailureClass,
} from "@calibra-facil/email-sender";
import type { ApiErrorCode } from "@calibra-facil/contracts";
import { eq } from "drizzle-orm";
import { DomainError } from "../../lib/domain-errors";
import {
  buildFromAddress,
  otherOrganizationHoldsHostname,
} from "./email-domains";
import { log } from "../../lib/logger";

type Actor = { organizationId: string; userId: string; memberId: string };

function emailDomainError(
  code: ApiErrorCode,
  message: string,
  status: 400 | 409 | 500 | 502,
): never {
  throw new DomainError({ code, status, message });
}

function emailProviderError(failureClass: ResendFailureClass): never {
  if (failureClass === "invalid_key") {
    return emailDomainError(
      "email_domain_provider_failed",
      "O serviço de envio precisa de uma atualização de acesso. Avise quem administra o servidor.",
      502,
    );
  }
  if (failureClass === "sender_config") {
    return emailDomainError(
      "email_domain_provider_failed",
      "Não foi possível configurar este domínio. Confira o nome; se ele já estiver cadastrado em outro serviço de envio, avise quem administra o servidor.",
      400,
    );
  }
  return emailDomainError(
    "email_domain_provider_failed",
    "Não foi possível concluir a operação no serviço de envio. Aguarde alguns instantes e tente novamente.",
    502,
  );
}

function platformKey(): string {
  return (
    readEmailConfig().resendApiKey ||
    emailDomainError(
      "email_domain_server_config",
      "O serviço de envio ainda não está configurado. Avise quem administra o servidor.",
      500,
    )
  );
}

export async function saveManagedEmailDomain(
  actor: Actor,
  input: { hostname: string; fromLocalPart: string },
) {
  const apiKey = platformKey();
  const hostnameHeldElsewhere = await otherOrganizationHoldsHostname(
    input.hostname,
    actor.organizationId,
  );
  return withOrg(
    actor.organizationId,
    { userId: actor.userId, ipAddress: null },
    async ({ o: lab, tx }) => {
      await tx
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.id, actor.organizationId))
        .for("update");
      const [existing] = await lab
        .select()
        .from(organizationEmailDomain)
        .where(eq(organizationEmailDomain.organizationId, actor.organizationId))
        .limit(1);
      if (existing) {
        if (
          existing.mode !== "managed" ||
          existing.hostname !== input.hostname
        ) {
          return emailDomainError(
            "conflict",
            "Remova a configuração atual antes de configurar outro domínio.",
            409,
          );
        }
        const fromAddress = buildFromAddress(
          input.fromLocalPart,
          input.hostname,
        );
        if (existing.fromAddress === fromAddress)
          return { domain: existing, created: false };
        const [updated] = await lab
          .update(organizationEmailDomain)
          .set({
            fromAddress,
            isActive: false,
            activatedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(organizationEmailDomain.id, existing.id))
          .returning();
        await lab.insert(organizationEventLog).values({
          organizationId: actor.organizationId,
          actorUserId: actor.userId,
          actorMemberId: actor.memberId,
          action: "email_sender_domain.updated",
          entityType: "email_sender_domain",
          entityId: existing.id,
          details: { hostname: input.hostname, fromAddress },
        });
        return { domain: updated!, created: false };
      }
      if (hostnameHeldElsewhere)
        return emailDomainError(
          "email_domain_in_use",
          "Este domínio já está em uso por outra organização",
          409,
        );

      const details = await createResendDomain(apiKey, input.hostname);
      if (!details.ok) return emailProviderError(details.failureClass);
      try {
        const now = new Date();
        const [created] = await lab
          .insert(organizationEmailDomain)
          .values({
            id: crypto.randomUUID(),
            organizationId: actor.organizationId,
            createdBy: actor.userId,
            mode: "managed",
            hostname: input.hostname,
            resendDomainId: details.data.id,
            resendApiKeyEncrypted: null,
            resendApiKeyIv: null,
            resendApiKeyLast4: null,
            fromAddress: buildFromAddress(input.fromLocalPart, input.hostname),
            dnsRecords: details.data.records,
            status: details.data.status,
            verifiedAt: details.data.status === "verified" ? now : null,
            lastVerifiedAt: details.data.status === "verified" ? now : null,
            keyStatus: "ok",
            keyLastError: null,
          })
          .returning();
        await lab.insert(organizationEventLog).values({
          organizationId: actor.organizationId,
          actorUserId: actor.userId,
          actorMemberId: actor.memberId,
          action: "email_sender_domain.created",
          entityType: "email_sender_domain",
          entityId: created!.id,
          details: {
            hostname: input.hostname,
            fromAddress: created!.fromAddress,
          },
        });
        return { domain: created!, created: true };
      } catch (error) {
        const cleanup = await deleteResendDomain(apiKey, details.data.id);
        if (!cleanup.ok) {
          log("error", "email_domain_provider_cleanup_required", {
            organizationId: actor.organizationId,
            hostname: input.hostname,
            resendDomainId: details.data.id,
            failureClass: cleanup.failureClass,
          });
        }
        throw error;
      }
    },
  );
}

export async function removeEmailDomain(actor: Actor) {
  await withOrg(
    actor.organizationId,
    { userId: actor.userId, ipAddress: null },
    async ({ o: lab, tx }) => {
      await tx
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.id, actor.organizationId))
        .for("update");
      const [record] = await lab
        .select()
        .from(organizationEmailDomain)
        .where(eq(organizationEmailDomain.organizationId, actor.organizationId))
        .limit(1);
      if (!record) return;
      if (record.mode === "managed") {
        const result = await deleteResendDomain(
          platformKey(),
          record.resendDomainId,
        );
        if (!result.ok) return emailProviderError(result.failureClass);
      }
      await lab
        .delete(organizationEmailDomain)
        .where(eq(organizationEmailDomain.id, record.id));
      await lab.insert(organizationEventLog).values({
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorMemberId: actor.memberId,
        action: "email_sender_domain.deleted",
        entityType: "email_sender_domain",
        entityId: record.id,
        details: {
          hostname: record.hostname,
          wasVerified: Boolean(record.verifiedAt),
          wasActive: record.isActive,
        },
      });
    },
  );
}
