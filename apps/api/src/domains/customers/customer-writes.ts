import type { AuditFact } from "@calibra-facil/contracts/audit-facts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  asset,
  customer,
  customerGroup,
  type CustomerAddress,
} from "@calibra-facil/db/schema";
import type {
  CreateCustomerInput,
  PartyIdentifierInput,
  UpdateCustomerSchema,
} from "@calibra-facil/schemas";
import { inferPartyCountry } from "@calibra-facil/shared/country";
import { toRecord } from "@calibra-facil/shared/record";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { invalid } from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import { customerAddressColumns } from "../../lib/party-address";
import {
  listPartyIdentifiers,
  replacePartyIdentifiers,
  type PartyIdentifierRecord,
} from "../../lib/party-identifiers";

type CustomerRow = typeof customer.$inferSelect;
type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>;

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

export function identifierAuditList(records: readonly PartyIdentifierRecord[]) {
  return records.map((record) => ({
    scheme: record.scheme,
    value: record.value,
    display: record.display,
    isPrimary: record.isPrimary,
    validationState: record.validationState,
  }));
}

function identifierKey(records: readonly PartyIdentifierRecord[]): string {
  return JSON.stringify(
    records.map((record) => [record.scheme, record.value, record.isPrimary]),
  );
}

function sameIdentifiers(
  a: readonly PartyIdentifierRecord[],
  b: readonly PartyIdentifierRecord[],
): boolean {
  return identifierKey(a) === identifierKey(b);
}

function primaryInputValue(
  identifiers: readonly PartyIdentifierInput[] | undefined,
): string | null {
  if (!identifiers) return null;
  const primary =
    identifiers.find((identifier) => identifier.isPrimary) ?? identifiers[0];
  return primary?.value.trim() || null;
}

function addressFor(
  address: CustomerAddress | null | undefined,
  country: string | null,
): CustomerAddress | null {
  if (!address) return null;
  return customerAddressColumns(address, country);
}

async function writeIdentifiers(
  ctx: OrgContext,
  customerId: number,
  identifiers: readonly PartyIdentifierInput[] | undefined,
): Promise<PartyIdentifierRecord[] | null> {
  if (identifiers === undefined) return null;
  return replacePartyIdentifiers(
    ctx.o,
    { kind: "customer", customerId },
    identifiers,
    ctx.actor.userId,
  );
}

export async function createLabCustomer(
  ctx: OrgContext,
  input: CreateCustomerInput,
) {
  const country =
    input.country !== undefined && input.country !== null
      ? input.country
      : inferPartyCountry({
          taxId: primaryInputValue(input.identifiers),
          postalCode: input.address?.postalCode ?? null,
        });

  const [inserted] = await ctx.o
    .insert(customer)
    .values({
      name: input.name,
      tradeName: input.tradeName || null,
      country,
      email: input.email || null,
      phone: input.phone || null,
      address: addressFor(input.address, country),
      labOrganizationId: ctx.org,
      groupId: input.groupId ?? null,
      certificateLanguage: input.certificateLanguage ?? null,
      partyKind: input.partyKind ?? null,
      taxTreatment: input.taxTreatment ?? "auto",
      taxExemptionReason: input.taxExemptionReason?.trim() || null,
      buyerReference: input.buyerReference?.trim() || null,
      einvoiceEndpoint: input.einvoiceEndpoint?.trim() || null,
    })
    .returning();
  if (!inserted) throw new Error("Erro ao criar cliente");

  const identifiers =
    (await writeIdentifiers(ctx, inserted.id, input.identifiers)) ?? [];
  const created = inserted;

  await ctx.audit("customer", created.id, {
    action: "create",
    changes: {
      customer: { old: null, new: created },
      ...(identifiers.length > 0
        ? {
            identifiers: { old: [], new: identifierAuditList(identifiers) },
          }
        : {}),
    },
  });
  return { ...created, identifiers };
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
    throw invalid("invalid_request", "Grupo inválido");
  }

  const { identifiers: identifierInputs, ...columns } = input;
  const set: Partial<typeof customer.$inferInsert> = { ...columns };
  if (columns.buyerReference !== undefined) {
    set.buyerReference = columns.buyerReference?.trim() || null;
  }
  if (columns.einvoiceEndpoint !== undefined) {
    set.einvoiceEndpoint = columns.einvoiceEndpoint?.trim() || null;
  }
  const identifiersBefore = await listPartyIdentifiers(ctx.o, {
    kind: "customer",
    customerId: existing.id,
  });
  if (columns.country === undefined && existing.country === null) {
    const inferred = inferPartyCountry({
      taxId:
        identifierInputs !== undefined
          ? primaryInputValue(identifierInputs)
          : (identifiersBefore.find((record) => record.isPrimary)?.value ??
            null),
      postalCode:
        columns.address?.postalCode ?? existing.address?.postalCode ?? null,
    });
    if (inferred) set.country = inferred;
  }
  const country = set.country === undefined ? existing.country : set.country;
  if (columns.address !== undefined) {
    set.address = addressFor(columns.address, country ?? null);
  }

  const changes: Record<string, { old: unknown; new: unknown }> = {};
  const existingRecord = toRecord(existing);
  for (const [key, value] of Object.entries(set)) {
    if (value === undefined) continue;
    const oldValue = existingRecord[key];
    if (JSON.stringify(oldValue) !== JSON.stringify(value)) {
      changes[key] = { old: oldValue, new: value };
    }
  }

  const written = await writeIdentifiers(ctx, existing.id, identifierInputs);
  const identifiers = written ?? identifiersBefore;
  if (!sameIdentifiers(identifiersBefore, identifiers)) {
    changes.identifiers = {
      old: identifierAuditList(identifiersBefore),
      new: identifierAuditList(identifiers),
    };
  }

  const [updated] = await ctx.o
    .update(customer)
    .set({ ...set, updatedAt: new Date() })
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
  return updated ? { ...updated, identifiers } : undefined;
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
      changes: {
        asset: { old: assetRow, new: null },
        fact: { key: "customer_deleted" } satisfies AuditFact,
      },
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
}
