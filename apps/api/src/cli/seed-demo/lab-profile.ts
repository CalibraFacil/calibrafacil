import { systemDb as ownerDb } from "@calibra-facil/db";
import { organization, partyIdentifier } from "@calibra-facil/db/schema";
import { checkIdentifier } from "@calibra-facil/shared/country";
import { and, eq } from "drizzle-orm";

import { LAB_ID } from "./api";

async function seedLabCnpjIdentifier(): Promise<void> {
  const [lab] = await ownerDb
    .select({ cnpj: organization.cnpj })
    .from(organization)
    .where(eq(organization.id, LAB_ID))
    .limit(1);
  const raw = lab?.cnpj?.trim();
  if (!raw) return;
  const check = checkIdentifier("BR_CNPJ", raw);
  if (!check.value) return;
  const [existing] = await ownerDb
    .select({ id: partyIdentifier.id })
    .from(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.organizationId, LAB_ID),
        eq(partyIdentifier.ownerKind, "organization"),
        eq(partyIdentifier.scheme, "BR_CNPJ"),
      ),
    )
    .limit(1);
  if (existing) return;
  await ownerDb.insert(partyIdentifier).values({
    organizationId: LAB_ID,
    ownerKind: "organization",
    scheme: check.scheme,
    value: check.value,
    display: check.display || check.value,
    issuingCountry: check.issuingCountry,
    isPrimary: true,
    validationState: check.state,
  });
}

export async function seedLabProfile(): Promise<void> {
  await ownerDb
    .update(organization)
    .set({
      country: "BR",
      countryConfirmed: true,
      street: "Rua das Calibrações",
      number: "1250",
      complement: "Bloco B, sala 3",
      neighbourhood: "Centro Cívico",
      locality: "Centro Cívico",
      city: "Curitiba",
      state: "PR",
      subdivision: "BR-PR",
      cep: "80530-000",
      postalCode: "80530-000",
      phone: "(41) 3000-1250",
      email: "contato@laboratorio.test",
      website: "https://laboratorio.test",
      technicalManagerName: "Rui Revisor",
      technicalManagerTitle: "Gerente Técnico",
    })
    .where(eq(organization.id, LAB_ID));
  await seedLabCnpjIdentifier();
}
