import { systemDb as ownerDb } from "@calibra-facil/db";
import { organization } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";

import { LAB_ID } from "./api";

export async function seedLabProfile(): Promise<void> {
  await ownerDb
    .update(organization)
    .set({
      country: "BR",
      countryConfirmed: true,
      street: "Rua das Calibrações",
      number: "1250",
      complement: "Bloco B, sala 3",
      locality: "Centro Cívico",
      city: "Curitiba",
      subdivision: "BR-PR",
      postalCode: "80530-000",
      phone: "(41) 3000-1250",
      email: "contato@laboratorio.test",
      website: "https://laboratorio.test",
      technicalManagerName: "Rui Revisor",
      technicalManagerTitle: "Gerente Técnico",
    })
    .where(eq(organization.id, LAB_ID));
}
