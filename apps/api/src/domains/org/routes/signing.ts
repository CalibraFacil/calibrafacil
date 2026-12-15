import { createRouter } from "../../../server/router";
import { signingCertificateEndpoints } from "@calibra-facil/contracts";
import {
  organization,
  organizationSigningCertificate,
  organizationUnit,
  user,
} from "@calibra-facil/db/schema";
import { eq, and, desc } from "drizzle-orm";
import {
  requireLabProtected,
  requireOrgType,
  requirePermission,
  type AuthVariables,
} from "../../../middleware/permission";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { writeComplianceAuditEvent } from "../../../lib/compliance-audit";
import {
  DomainError,
  conflict,
  invalid,
  notFound,
  unprocessable,
} from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { requestActor } from "../../../middleware/request-actor";
import {
  checkTimestampAuthorityUrl,
  parsePkcs12,
  sealSigningCredential,
  shippedTrustListInfo,
  signingKeyringFromEnv,
  validateCredentialForProfile,
  SigningError,
} from "@calibra-facil/signing";
import {
  isSigningProfileAllowed,
  resolveSigningProfile,
  signingForCountry,
  SIGNING_PROFILE_TRAITS,
  trustListsForCountry,
  type SigningProfile,
} from "@calibra-facil/shared/signing-profile";
import type { SigningProfileState } from "@calibra-facil/contracts";
import {
  requireUnitOperationalSettingsManager,
  resolveAccessibleUnitContext,
} from "../unit-operational-settings";

import { requireFreshSession } from "../../../middleware/fresh-session";
import { log } from "../../../lib/logger";

interface SigningEnv {
  SIGNING_MASTER_KEY: string;
  SIGNING_MASTER_KEY_ID?: string;
  SIGNING_MASTER_KEY_PREVIOUS?: string;
  SIGNING_TRUST_STORE_FILE?: string;
  SIGNING_TSA_URL?: string;
}

type OrgReader = Pick<ReturnType<typeof orgDb>, "select">;

async function loadSigningProfileState(
  o: OrgReader,
  organizationId: string,
  env: Pick<SigningEnv, "SIGNING_TSA_URL"> | undefined,
): Promise<SigningProfileState> {
  const [lab] = await o
    .select({
      country: organization.country,
      signingProfile: organization.signingProfile,
      signingTsaUrl: organization.signingTsaUrl,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const country = lab?.country?.trim().toUpperCase() || "BR";
  const signing = signingForCountry(country);
  return {
    current: resolveSigningProfile({
      country,
      signingProfile: lab?.signingProfile ?? null,
    }),
    stored: lab?.signingProfile ?? null,
    countryDefault: signing.default,
    allowed: [...signing.allowed],
    country,
    tsaUrl: lab?.signingTsaUrl ?? null,
    serverTsaConfigured: Boolean(env?.SIGNING_TSA_URL?.trim()),
    trustLists: trustListsForCountry(country).lists.map((list) => {
      const info = shippedTrustListInfo(list);
      return {
        list,
        sequenceNumber: info.sequenceNumber,
        builtAt: info.builtAt,
      };
    }),
  };
}

function isCryptographic(profile: SigningProfile): boolean {
  return SIGNING_PROFILE_TRAITS[profile].cryptographic;
}

function signingNotConfigured() {
  return new DomainError({
    code: "signing_not_configured",
    status: 500,
    message: "Assinatura digital não configurada no servidor",
  });
}

function certificateNotFound() {
  return notFound("certificate_not_found", "Certificado não encontrado");
}

const PREFIX = "/api/signing";

export const signingRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: SigningEnv;
}>();

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.list,
  [...requireLabProtected, requireOrgType("LAB")],
  async (c) => {
    return orgDb(c.get("member").organizationId).transaction(async (o) => {
      const memberData = c.get("member");
      requireUnitOperationalSettingsManager(memberData);
      const unit = resolveAccessibleUnitContext(memberData);

      const certificates = await o
        .select({
          id: organizationSigningCertificate.id,
          unitId: organizationSigningCertificate.unitId,
          name: organizationSigningCertificate.name,
          serialNumber: organizationSigningCertificate.serialNumber,
          issuerCn: organizationSigningCertificate.issuerCn,
          subjectCn: organizationSigningCertificate.subjectCn,
          subjectCpfCnpj: organizationSigningCertificate.subjectCpfCnpj,
          subjectIdentifier: organizationSigningCertificate.subjectIdentifier,
          signingProfile: organizationSigningCertificate.signingProfile,
          qualifiedService: organizationSigningCertificate.qualifiedService,
          validFrom: organizationSigningCertificate.validFrom,
          validUntil: organizationSigningCertificate.validUntil,
          isActive: organizationSigningCertificate.isActive,
          isDefault: organizationSigningCertificate.isDefault,
          createdAt: organizationSigningCertificate.createdAt,
          createdByName: user.name,
          revokedAt: organizationSigningCertificate.revokedAt,
          revokedReason: organizationSigningCertificate.revokedReason,
        })
        .from(organizationSigningCertificate)
        .leftJoin(user, eq(organizationSigningCertificate.createdBy, user.id))
        .where(
          and(
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
          ),
        )
        .orderBy(desc(organizationSigningCertificate.createdAt));

      const now = new Date();
      const certificatesWithStatus = certificates.map((cert) => ({
        ...cert,
        status: !cert.isActive
          ? ("revoked" as const)
          : cert.validUntil < now
            ? ("expired" as const)
            : cert.validFrom > now
              ? ("not_yet_valid" as const)
              : ("valid" as const),
      }));

      const policyRow = await o
        .select({
          requireSignature: organizationUnit.requireSignature,
          unsignedIssuanceReason: organizationUnit.unsignedIssuanceReason,
          unsignedIssuanceSetAt: organizationUnit.unsignedIssuanceSetAt,
          unsignedIssuanceSetByName: user.name,
        })
        .from(organizationUnit)
        .leftJoin(user, eq(organizationUnit.unsignedIssuanceSetBy, user.id))
        .where(
          and(
            eq(organizationUnit.id, unit.unitId),
            eq(organizationUnit.organizationId, memberData.organizationId),
          ),
        )
        .limit(1);

      return {
        certificates: certificatesWithStatus,
        unit,
        profile: await loadSigningProfileState(
          o,
          memberData.organizationId,
          c.env,
        ),
        requireSignature: policyRow[0]?.requireSignature ?? false,
        unsignedIssuance: {
          enabled: Boolean(policyRow[0]?.unsignedIssuanceReason),
          reason: policyRow[0]?.unsignedIssuanceReason ?? null,
          setAt: policyRow[0]?.unsignedIssuanceSetAt ?? null,
          setByName: policyRow[0]?.unsignedIssuanceSetByName ?? null,
        },
      };
    });
  },
);

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.getProfile,
  [...requireLabProtected, requireOrgType("LAB")],
  async (c) => {
    const organizationId = c.get("member").organizationId;
    return orgDb(organizationId).transaction(async (o) => ({
      profile: await loadSigningProfileState(o, organizationId, c.env),
    }));
  },
);

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.setProfile,
  [
    ...requireLabProtected,
    requireFreshSession,
    requireOrgType("LAB"),
    requirePermission({ settings: ["update"] }),
  ],
  async (c, { body }) => {
    const memberData = c.get("member");
    const tsaUrl = body.tsaUrl?.trim() || null;
    if (tsaUrl) {
      const check = checkTimestampAuthorityUrl(tsaUrl);
      if (!check.ok) {
        throw invalid(
          "invalid_tsa_url",
          `Endereço da autoridade de carimbo do tempo não aceito: ${check.reason}`,
        );
      }
    }

    return withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const before = await loadSigningProfileState(
        ctx.o,
        memberData.organizationId,
        c.env,
      );
      if (
        body.profile &&
        !isSigningProfileAllowed(before.country, body.profile)
      ) {
        throw invalid(
          "signing_profile_not_allowed",
          "Este perfil de assinatura não está disponível para o país do laboratório",
        );
      }
      const next = body.profile ?? before.countryDefault;
      if (!isCryptographic(next)) {
        const [unitRequiring] = await ctx.o
          .select({ id: organizationUnit.id })
          .from(organizationUnit)
          .where(
            and(
              eq(organizationUnit.organizationId, memberData.organizationId),
              eq(organizationUnit.requireSignature, true),
            ),
          )
          .limit(1);
        if (unitRequiring) {
          throw conflict(
            "signature_required_in_unit",
            "Uma unidade exige assinatura digital: desative essa exigência antes de escolher um perfil sem assinatura",
          );
        }
      }

      await ctx.o
        .update(organization)
        .set({ signingProfile: body.profile, signingTsaUrl: tsaUrl })
        .where(eq(organization.id, memberData.organizationId));

      const after = await loadSigningProfileState(
        ctx.o,
        memberData.organizationId,
        c.env,
      );
      if (before.stored !== after.stored || before.tsaUrl !== after.tsaUrl) {
        await writeComplianceAuditEvent(
          {
            organizationId: memberData.organizationId,
            unitId: null,
            action: "signing_policy.profile_changed",
            entityType: "organization",
            entityId: memberData.organizationId,
            changes: {
              before: {
                profile: before.stored,
                effective: before.current,
                tsaUrl: before.tsaUrl,
              },
              after: {
                profile: after.stored,
                effective: after.current,
                tsaUrl: after.tsaUrl,
              },
            },
            performedBy: ctx.actor.userId,
            ipAddress: c.req.header("x-forwarded-for") ?? null,
          },
          ctx.o,
        );
        await writeOrganizationAuditEvent(
          {
            organizationId: memberData.organizationId,
            unitId: null,
            actorUserId: ctx.actor.userId,
            actorMemberId: memberData.id,
            action: "signing.profile_changed",
            entityType: "organization",
            entityId: memberData.organizationId,
            details: {
              before: before.current,
              after: after.current,
              tsaUrlChanged: before.tsaUrl !== after.tsaUrl,
              ipAddress: ctx.actor.ipAddress,
            },
          },
          ctx.o,
        );
      }
      return { profile: after };
    });
  },
);

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.setUnsignedIssuance,
  [
    ...requireLabProtected,
    requireFreshSession,
    requireOrgType("LAB"),
    requirePermission({ settings: ["update"] }),
  ],
  async (c, { body }) => {
    const input = body;
    const memberData = c.get("member");

    return withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const unit = resolveAccessibleUnitContext(memberData);
      if (unit.unitId === null) {
        throw invalid("invalid_request", "Selecione uma unidade");
      }
      const scope = and(
        eq(organizationUnit.id, unit.unitId),
        eq(organizationUnit.organizationId, memberData.organizationId),
      );

      const [before] = await ctx.o
        .select({
          requireSignature: organizationUnit.requireSignature,
          reason: organizationUnit.unsignedIssuanceReason,
        })
        .from(organizationUnit)
        .where(scope)
        .limit(1)
        .for("update");
      if (!before) {
        throw notFound("unit_not_found", "Unidade não encontrada");
      }
      if (input.enabled && before.requireSignature) {
        throw conflict(
          "conflict",
          "A assinatura é obrigatória nesta unidade: desative-a antes de permitir a emissão sem assinatura digital",
        );
      }

      const now = new Date();
      await ctx.o
        .update(organizationUnit)
        .set(
          input.enabled
            ? {
                unsignedIssuanceReason: input.reason,
                unsignedIssuanceSetBy: ctx.actor.userId,
                unsignedIssuanceSetAt: now,
              }
            : {
                unsignedIssuanceReason: null,
                unsignedIssuanceSetBy: null,
                unsignedIssuanceSetAt: null,
              },
        )
        .where(scope);

      await writeComplianceAuditEvent(
        {
          organizationId: memberData.organizationId,
          unitId: unit.unitId,
          action: "signing_policy.unsigned_issuance_changed",
          entityType: "organization_unit",
          entityId: String(unit.unitId),
          changes: {
            before: {
              enabled: Boolean(before.reason),
              reason: before.reason,
            },
            after: {
              enabled: input.enabled,
              reason: input.enabled ? input.reason : null,
            },
          },
          performedBy: ctx.actor.userId,
          ipAddress: c.req.header("x-forwarded-for") ?? null,
        },
        ctx.o,
      );

      await writeOrganizationAuditEvent(
        {
          organizationId: memberData.organizationId,
          unitId: unit.unitId,
          actorUserId: ctx.actor.userId,
          actorMemberId: memberData.id,
          action: input.enabled
            ? "signing.unsigned_issuance_enabled"
            : "signing.unsigned_issuance_disabled",
          entityType: "organization_unit",
          entityId: String(unit.unitId),
          details: {
            enabled: input.enabled,
            wasEnabled: Boolean(before.reason),
            ...(input.enabled ? { reason: input.reason } : {}),
            previousReason: before.reason,
            ipAddress: ctx.actor.ipAddress,
          },
        },
        ctx.o,
      );

      return {
        unsignedIssuance: {
          enabled: input.enabled,
          reason: input.enabled ? input.reason : null,
          setAt: input.enabled ? now : null,
        },
      };
    });
  },
);

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.setPolicy,
  [...requireLabProtected, requireFreshSession, requireOrgType("LAB")],
  async (c, { body }) => {
    const memberData = c.get("member");
    return withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      requireUnitOperationalSettingsManager(memberData);
      const unit = resolveAccessibleUnitContext(memberData);
      const { requireSignature } = body;

      const [current] = await ctx.o
        .select({
          reason: organizationUnit.unsignedIssuanceReason,
          requireSignature: organizationUnit.requireSignature,
        })
        .from(organizationUnit)
        .where(
          and(
            eq(organizationUnit.id, unit.unitId),
            eq(organizationUnit.organizationId, memberData.organizationId),
          ),
        )
        .limit(1)
        .for("update");
      if (requireSignature && current?.reason) {
        throw conflict(
          "conflict",
          "Esta unidade emite sem assinatura digital: desative essa opção antes de tornar a assinatura obrigatória",
        );
      }
      if (requireSignature) {
        const state = await loadSigningProfileState(
          ctx.o,
          memberData.organizationId,
          c.env,
        );
        if (!isCryptographic(state.current)) {
          throw conflict(
            "signing_profile_without_signature",
            "O perfil de assinatura do laboratório não usa assinatura digital: a assinatura não pode ser obrigatória",
          );
        }
      }

      const updated = await ctx.o
        .update(organizationUnit)
        .set({ requireSignature })
        .where(
          and(
            eq(organizationUnit.id, unit.unitId),
            eq(organizationUnit.organizationId, memberData.organizationId),
          ),
        )
        .returning();

      const row = updated[0];
      if (!row) {
        throw notFound("unit_not_found", "Unidade não encontrada");
      }
      if ((current?.requireSignature ?? false) !== row.requireSignature) {
        await writeComplianceAuditEvent(
          {
            organizationId: memberData.organizationId,
            unitId: unit.unitId,
            action: "signing_policy.require_signature_changed",
            entityType: "organization_unit",
            entityId: String(unit.unitId),
            changes: {
              before: {
                requireSignature: current?.requireSignature ?? false,
              },
              after: { requireSignature: row.requireSignature },
            },
            performedBy: ctx.actor.userId,
            ipAddress: c.req.header("x-forwarded-for") ?? null,
          },
          ctx.o,
        );
      }
      return { requireSignature: row.requireSignature };
    });
  },
);

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.upload,
  [...requireLabProtected, requireFreshSession, requireOrgType("LAB")],
  async (c, { body }) => {
    const input = body;
    const memberData = c.get("member");
    const env = c.env;
    requireUnitOperationalSettingsManager(memberData);
    const unit = resolveAccessibleUnitContext(memberData);

    if (!env.SIGNING_MASTER_KEY) {
      log("error", "signing_master_key_not_configured");
      throw signingNotConfigured();
    }

    const keyring = signingKeyringFromEnv(env);
    if (!keyring) {
      throw signingNotConfigured();
    }

    const p12Buffer = Buffer.from(input.p12Base64, "base64");

    let certInfo;
    try {
      certInfo = parsePkcs12(p12Buffer, input.password);
    } catch (error) {
      if (error instanceof SigningError) {
        if (error.code === "WRONG_PASSWORD") {
          throw invalid("invalid_request", "Senha do certificado inválida");
        }
        throw invalid("invalid_request", error.message);
      }
      throw error;
    }

    const profileState = await loadSigningProfileState(
      orgDb(memberData.organizationId),
      memberData.organizationId,
      env,
    );
    const profile = profileState.current;
    if (
      profile !== "icp_brasil" &&
      profile !== "eu_seal_qualified_certificate" &&
      profile !== "pades_advanced"
    ) {
      throw conflict(
        "signing_profile_without_certificate",
        "O perfil de assinatura do laboratório não usa certificado digital",
      );
    }
    const verdict = await validateCredentialForProfile(certInfo, {
      profile,
      env,
      country: profileState.country,
    });
    if (!verdict.ok) {
      throw unprocessable("unprocessable", verdict.message, {
        details: { reason: verdict.code, profile },
      });
    }

    const newCert = await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        const [existing] = await ctx.o
          .select({ id: organizationSigningCertificate.id })
          .from(organizationSigningCertificate)
          .where(
            and(
              eq(
                organizationSigningCertificate.organizationId,
                memberData.organizationId,
              ),
              eq(organizationSigningCertificate.unitId, unit.unitId),
              eq(
                organizationSigningCertificate.serialNumber,
                certInfo.serialNumber,
              ),
            ),
          )
          .limit(1);

        if (existing) {
          throw invalid(
            "invalid_request",
            "Certificado com este número de série já existe",
          );
        }

        const sealed = sealSigningCredential(
          { p12: p12Buffer, password: input.password },
          {
            organizationId: memberData.organizationId,
            unitId: unit.unitId,
            serialNumber: certInfo.serialNumber,
          },
          keyring,
        );

        let displaced: { id: number; serialNumber: string } | null = null;
        if (input.setAsDefault) {
          const [previous] = await ctx.o
            .select({
              id: organizationSigningCertificate.id,
              serialNumber: organizationSigningCertificate.serialNumber,
            })
            .from(organizationSigningCertificate)
            .where(
              and(
                eq(
                  organizationSigningCertificate.organizationId,
                  memberData.organizationId,
                ),
                eq(organizationSigningCertificate.unitId, unit.unitId),
                eq(organizationSigningCertificate.isDefault, true),
              ),
            )
            .limit(1);
          displaced = previous ?? null;
          await ctx.o
            .update(organizationSigningCertificate)
            .set({ isDefault: false })
            .where(
              and(
                eq(
                  organizationSigningCertificate.organizationId,
                  memberData.organizationId,
                ),
                eq(organizationSigningCertificate.unitId, unit.unitId),
                eq(organizationSigningCertificate.isDefault, true),
              ),
            );
        }

        const [inserted] = await ctx.o
          .insert(organizationSigningCertificate)
          .values({
            organizationId: memberData.organizationId,
            unitId: unit.unitId,
            name: input.name,
            serialNumber: certInfo.serialNumber,
            issuerCn: certInfo.issuerCn,
            subjectCn: certInfo.subjectCn,
            subjectCpfCnpj: certInfo.subjectCpfCnpj,
            subjectIdentifier: verdict.subjectIdentifier,
            signingProfile: profile,
            qualifiedService: verdict.qualifiedService,
            validFrom: certInfo.validFrom,
            validUntil: certInfo.validUntil,
            encryptedP12: sealed.encryptedP12,
            encryptedPassword: sealed.encryptedPassword,
            passwordIv: sealed.passwordIv,
            kekId: sealed.kekId,
            custodyFormatVersion: sealed.formatVersion,
            isActive: true,
            isDefault: input.setAsDefault,
            createdBy: ctx.actor.userId,
          })
          .returning();

        if (!inserted) throw new Error("Erro ao inserir certificado");

        {
          const ipAddress = c.req.header("x-forwarded-for") ?? null;
          await writeComplianceAuditEvent(
            {
              organizationId: memberData.organizationId,
              unitId: unit.unitId,
              action: "signing_credential.created",
              entityType: "organization_signing_certificate",
              entityId: String(inserted.id),
              changes: {
                before: null,
                after: {
                  name: inserted.name,
                  serialNumber: inserted.serialNumber,
                  issuerCn: inserted.issuerCn,
                  subjectCn: inserted.subjectCn,
                  validFrom: inserted.validFrom.toISOString(),
                  validUntil: inserted.validUntil.toISOString(),
                  isDefault: inserted.isDefault,
                  signingProfile: profile,
                  subjectIdentifier: verdict.subjectIdentifier,
                  qualifiedService: verdict.qualifiedService,
                  kekId: sealed.kekId,
                  custodyFormatVersion: sealed.formatVersion,
                },
              },
              performedBy: ctx.actor.userId,
              ipAddress,
            },
            ctx.o,
          );
          if (displaced) {
            await writeComplianceAuditEvent(
              {
                organizationId: memberData.organizationId,
                unitId: unit.unitId,
                action: "signing_credential.default_replaced",
                entityType: "organization_signing_certificate",
                entityId: String(inserted.id),
                changes: {
                  before: {
                    defaultCertificateId: displaced.id,
                    serialNumber: displaced.serialNumber,
                  },
                  after: {
                    defaultCertificateId: inserted.id,
                    serialNumber: inserted.serialNumber,
                  },
                },
                performedBy: ctx.actor.userId,
                ipAddress,
              },
              ctx.o,
            );
          }
        }

        return inserted;
      },
    );

    return {
      message: "Certificado adicionado com sucesso",
      certificate: {
        id: newCert.id,
        unitId: newCert.unitId,
        name: newCert.name,
        serialNumber: newCert.serialNumber,
        issuerCn: newCert.issuerCn,
        subjectCn: newCert.subjectCn,
        subjectIdentifier: newCert.subjectIdentifier,
        signingProfile: newCert.signingProfile,
        qualifiedService: newCert.qualifiedService,
        validFrom: newCert.validFrom,
        validUntil: newCert.validUntil,
        isDefault: newCert.isDefault,
      },
    };
  },
);

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.setDefault,
  [...requireLabProtected, requireFreshSession, requireOrgType("LAB")],
  async (c, { params }) => {
    const memberData = c.get("member");
    return withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const id = params.id;
      requireUnitOperationalSettingsManager(memberData);
      const unit = resolveAccessibleUnitContext(memberData);

      if (isNaN(id)) {
        throw invalid("invalid_request", "ID inválido");
      }

      const [cert] = await ctx.o
        .select({
          id: organizationSigningCertificate.id,
          isActive: organizationSigningCertificate.isActive,
          serialNumber: organizationSigningCertificate.serialNumber,
        })
        .from(organizationSigningCertificate)
        .where(
          and(
            eq(organizationSigningCertificate.id, id),
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
          ),
        )
        .limit(1);

      if (!cert) {
        throw certificateNotFound();
      }

      if (!cert.isActive) {
        throw invalid(
          "invalid_request",
          "Certificado revogado não pode ser padrão",
        );
      }

      const [previousDefault] = await ctx.o
        .select({
          id: organizationSigningCertificate.id,
          serialNumber: organizationSigningCertificate.serialNumber,
        })
        .from(organizationSigningCertificate)
        .where(
          and(
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
            eq(organizationSigningCertificate.isDefault, true),
          ),
        )
        .limit(1);

      await ctx.o
        .update(organizationSigningCertificate)
        .set({ isDefault: false })
        .where(
          and(
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
            eq(organizationSigningCertificate.isDefault, true),
          ),
        );

      await ctx.o
        .update(organizationSigningCertificate)
        .set({ isDefault: true })
        .where(
          and(
            eq(organizationSigningCertificate.id, id),
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
          ),
        );

      if (previousDefault?.id !== id) {
        await writeComplianceAuditEvent(
          {
            organizationId: memberData.organizationId,
            unitId: unit.unitId,
            action: "signing_credential.default_replaced",
            entityType: "organization_signing_certificate",
            entityId: String(id),
            changes: {
              before: previousDefault
                ? {
                    defaultCertificateId: previousDefault.id,
                    serialNumber: previousDefault.serialNumber,
                  }
                : null,
              after: {
                defaultCertificateId: id,
                serialNumber: cert.serialNumber,
              },
            },
            performedBy: ctx.actor.userId,
            ipAddress: c.req.header("x-forwarded-for") ?? null,
          },
          ctx.o,
        );
      }

      return { message: "Certificado definido como padrão" };
    });
  },
);

mount(
  signingRouter,
  PREFIX,
  signingCertificateEndpoints.revoke,
  [...requireLabProtected, requireFreshSession, requireOrgType("LAB")],
  async (c, { params, body }) => {
    const memberData = c.get("member");
    return withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const id = params.id;
      const { reason } = body;
      requireUnitOperationalSettingsManager(memberData);
      const unit = resolveAccessibleUnitContext(memberData);

      if (isNaN(id)) {
        throw invalid("invalid_request", "ID inválido");
      }

      const [cert] = await ctx.o
        .select({
          id: organizationSigningCertificate.id,
          isActive: organizationSigningCertificate.isActive,
          isDefault: organizationSigningCertificate.isDefault,
          serialNumber: organizationSigningCertificate.serialNumber,
          validUntil: organizationSigningCertificate.validUntil,
        })
        .from(organizationSigningCertificate)
        .where(
          and(
            eq(organizationSigningCertificate.id, id),
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
          ),
        )
        .limit(1);

      if (!cert) {
        throw certificateNotFound();
      }

      if (!cert.isActive) {
        throw invalid("invalid_request", "Certificado já está revogado");
      }

      await ctx.o
        .update(organizationSigningCertificate)
        .set({
          isActive: false,
          isDefault: false,
          revokedAt: new Date(),
          revokedBy: ctx.actor.userId,
          revokedReason: reason,
        })
        .where(
          and(
            eq(organizationSigningCertificate.id, id),
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
          ),
        );

      await writeComplianceAuditEvent(
        {
          organizationId: memberData.organizationId,
          unitId: unit.unitId,
          action: "signing_credential.deleted",
          entityType: "organization_signing_certificate",
          entityId: String(id),
          changes: {
            before: {
              serialNumber: cert.serialNumber,
              validUntil: cert.validUntil.toISOString(),
              isActive: true,
              isDefault: cert.isDefault,
            },
            after: { isActive: false, isDefault: false, reason },
          },
          performedBy: ctx.actor.userId,
          ipAddress: c.req.header("x-forwarded-for") ?? null,
        },
        ctx.o,
      );

      return { message: "Certificado revogado com sucesso" };
    });
  },
);

signingRouter.get(
  "/certificates/:id",
  ...requireLabProtected,
  requireOrgType("LAB"),
  async (c) => {
    return orgDb(c.get("member").organizationId).transaction(async (o) => {
      const id = parseInt(c.req.param("id"));
      const memberData = c.get("member");
      requireUnitOperationalSettingsManager(memberData);
      const unit = resolveAccessibleUnitContext(memberData);

      if (isNaN(id)) {
        throw invalid("invalid_request", "ID inválido");
      }

      const [cert] = await o
        .select({
          id: organizationSigningCertificate.id,
          unitId: organizationSigningCertificate.unitId,
          name: organizationSigningCertificate.name,
          serialNumber: organizationSigningCertificate.serialNumber,
          issuerCn: organizationSigningCertificate.issuerCn,
          subjectCn: organizationSigningCertificate.subjectCn,
          subjectCpfCnpj: organizationSigningCertificate.subjectCpfCnpj,
          validFrom: organizationSigningCertificate.validFrom,
          validUntil: organizationSigningCertificate.validUntil,
          isActive: organizationSigningCertificate.isActive,
          isDefault: organizationSigningCertificate.isDefault,
          createdAt: organizationSigningCertificate.createdAt,
          createdByName: user.name,
          revokedAt: organizationSigningCertificate.revokedAt,
          revokedReason: organizationSigningCertificate.revokedReason,
        })
        .from(organizationSigningCertificate)
        .leftJoin(user, eq(organizationSigningCertificate.createdBy, user.id))
        .where(
          and(
            eq(organizationSigningCertificate.id, id),
            eq(
              organizationSigningCertificate.organizationId,
              memberData.organizationId,
            ),
            eq(organizationSigningCertificate.unitId, unit.unitId),
          ),
        )
        .limit(1);

      if (!cert) {
        throw certificateNotFound();
      }

      const now = new Date();
      const status = !cert.isActive
        ? "revoked"
        : cert.validUntil < now
          ? "expired"
          : cert.validFrom > now
            ? "not_yet_valid"
            : "valid";

      return c.json({
        ...cert,
        status,
        unit,
        daysUntilExpiry: Math.ceil(
          (cert.validUntil.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
        ),
      });
    });
  },
);
