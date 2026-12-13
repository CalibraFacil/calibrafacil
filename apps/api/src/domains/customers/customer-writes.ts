import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  asset,
  customer,
  customerGroup,
  organization,
} from "@calibra-facil/db/schema";
import type {
  CreateCustomerInput,
  UpdateCustomerSchema,
} from "@calibra-facil/schemas";
import { toRecord } from "@calibra-facil/shared/record";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { invalid } from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import { createClientOrganizationAsServiceOwner } from "./portal-service-account";
import { uniqueSlug } from "./unique-slug";

type CustomerRow = typeof customer.$inferSelect;
type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>;

export function provisionCustomerOrganization(name: string) {
  return createClientOrganizationAsServiceOwner({
    name,
    slug: uniqueSlug(name),
  });
}

export async function groupBelongsToLab(
  groupId: number,
  labOrganizationId: string,
  o: Pick<OrgDb, "select">,
): Promise<boolean> {
  const [group] = await o
    .select({ id: customerGroup.id })
    .from(customerGroup)
    .where(
      and(
        eq(customerGroup.id, groupId),
        eq(customerGroup.labOrganizationId, labOrganizationId),
      ),
    )
    .limit(1);
  return Boolean(group);
}

export async function createLabCustomer(
  ctx: OrgContext,
  input: CreateCustomerInput,
  authOrganizationId: string,
) {
  const [created] = await ctx.o
    .insert(customer)
    .values({
      name: input.name,
      tradeName: input.tradeName || null,
      taxId: input.taxId || null,
      email: input.email || null,
      phone: input.phone || null,
      address: input.address || null,
      authOrganizationId,
      labOrganizationId: ctx.org,
      groupId: input.groupId ?? null,
      certificateLanguage: input.certificateLanguage ?? null,
    })
    .returning();
  if (!created) throw new Error("Erro ao criar cliente");

  await ctx.audit("customer", created.id, {
    action: "create",
    changes: { customer: { old: null, new: created } },
  });
  return created;
}

export async function updateLabCustomer(
  ctx: OrgContext,
  existing: CustomerRow,
  input: UpdateCustomerInput,
) {
  if (
    input.groupId != null &&
    !(await groupBelongsToLab(input.groupId, ctx.org, ctx.o))
  ) {
    throw invalid("invalid_request", "Grupo invalido");
  }

  const changes: Record<string, { old: unknown; new: unknown }> = {};
  const existingRecord = toRecord(existing);
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    const oldValue = existingRecord[key];
    if (JSON.stringify(oldValue) !== JSON.stringify(value)) {
      changes[key] = { old: oldValue, new: value };
    }
  }

  const [updated] = await ctx.o
    .update(customer)
    .set({ ...input, updatedAt: new Date() })
    .where(
      and(
        eq(customer.id, existing.id),
        eq(customer.labOrganizationId, ctx.org),
      ),
    )
    .returning();

  if (Object.keys(changes).length > 0) {
    await ctx.audit("customer", existing.id, { action: "update", changes });
  }
  return updated;
}

export async function deleteLabCustomer(
  ctx: OrgContext,
  existing: CustomerRow,
) {
  await ctx.audit("customer", existing.id, {
    action: "delete",
    changes: { customer: { old: existing, new: null } },
  });

  const customerAssets = await ctx.o
    .select()
    .from(asset)
    .where(eq(asset.customerId, existing.id));
  for (const assetRow of customerAssets) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    await ctx.audit("asset", assetRow.id, {
      action: "delete",
      changes: { asset: { old: assetRow, new: null } },
      reason: "Cliente excluído",
    });
  }

  await ctx.o
    .delete(customer)
    .where(
      and(
        eq(customer.id, existing.id),
        eq(customer.labOrganizationId, ctx.org),
      ),
    );
  await ctx.o
    .delete(organization)
    .where(eq(organization.id, existing.authOrganizationId));
}
