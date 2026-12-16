import { systemDb as ownerDb } from "@calibra-facil/db";
import {
  member,
  organization,
  organizationUnit,
  partyIdentifier,
  user,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";

export type Actor = "owner" | "reviewer" | "technician";

type Person = {
  userId: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "technician";
};

type Profile = Partial<typeof organization.$inferInsert>;

export type DemoLab = {
  id: string;
  name: string;
  slug: string;
  unitName: string;
  identifier: {
    scheme: "BR_CNPJ" | "EU_VAT";
    value: string;
    display: string;
    issuingCountry: string;
  };
  people: Record<Actor, Person>;
  profile: Profile;
};

export const BRAZIL_LAB: DemoLab = {
  id: "demo-lab",
  name: "Laboratório Modelo",
  slug: "laboratorio-demonstracao",
  unitName: "Matriz",
  identifier: {
    scheme: "BR_CNPJ",
    value: "11222333000181",
    display: "11.222.333/0001-81",
    issuingCountry: "BR",
  },
  people: {
    owner: {
      userId: "demo-admin",
      name: "Ana Administradora",
      email: "admin@laboratorio.test",
      role: "owner",
    },
    reviewer: {
      userId: "demo-reviewer",
      name: "Rui Revisor",
      email: "revisor@laboratorio.test",
      role: "admin",
    },
    technician: {
      userId: "demo-technician",
      name: "Tina Técnica",
      email: "tecnico@laboratorio.test",
      role: "technician",
    },
  },
  profile: {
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
  },
};

export const GERMAN_LAB: DemoLab = {
  id: "demo-lab-de",
  name: "Kalibrierlabor Rheinland GmbH",
  slug: "kalibrierlabor-rheinland",
  unitName: "Köln",
  identifier: {
    scheme: "EU_VAT",
    value: "DE318472657",
    display: "DE318472657",
    issuingCountry: "DE",
  },
  people: {
    owner: {
      userId: "demo-de-admin",
      name: "Anna Becker",
      email: "leitung@kalibrierlabor.test",
      role: "owner",
    },
    reviewer: {
      userId: "demo-de-reviewer",
      name: "Jonas Weber",
      email: "qualitaet@kalibrierlabor.test",
      role: "admin",
    },
    technician: {
      userId: "demo-de-technician",
      name: "Lena Fischer",
      email: "technik@kalibrierlabor.test",
      role: "technician",
    },
  },
  profile: {
    country: "DE",
    countryConfirmed: true,
    street: "Messeallee",
    number: "18",
    locality: "Deutz",
    city: "Köln",
    subdivision: "DE-NW",
    postalCode: "50679",
    phone: "+49 221 4711 0815",
    email: "kontakt@kalibrierlabor.test",
    website: "https://kalibrierlabor.test",
    currency: "EUR",
    timeZone: "Europe/Berlin",
    certificateLanguage: "en",
    paperSize: "A4",
    paymentIban: "DE89370400440532013000",
    paymentBic: "COBADEFFXXX",
    paymentAccountName: "Kalibrierlabor Rheinland GmbH",
    technicalManagerName: "Jonas Weber",
    technicalManagerTitle: "Leiter des Kalibrierlaboratoriums",
  },
};

export const DEMO_LABS: readonly DemoLab[] = [BRAZIL_LAB, GERMAN_LAB];

export async function ensureLab(lab: DemoLab, now: Date): Promise<void> {
  const people = Object.values(lab.people);
  for (const person of people) {
    await ownerDb
      .insert(user)
      .values({
        id: person.userId,
        name: person.name,
        email: person.email,
        emailVerified: true,
      })
      .onConflictDoNothing();
  }

  await ownerDb
    .insert(organization)
    .values({
      id: lab.id,
      name: lab.name,
      slug: lab.slug,
      createdAt: now,
      status: "ACTIVE",
    })
    .onConflictDoNothing();
  await ownerDb
    .update(organization)
    .set(lab.profile)
    .where(eq(organization.id, lab.id));

  await ownerDb
    .insert(partyIdentifier)
    .values({
      organizationId: lab.id,
      ownerKind: "organization",
      ...lab.identifier,
      isPrimary: true,
      validationState: "valid",
    })
    .onConflictDoNothing();

  const [unit] = await ownerDb
    .select({ id: organizationUnit.id })
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.organizationId, lab.id),
        eq(organizationUnit.isDefault, true),
      ),
    )
    .limit(1);
  if (!unit) {
    await ownerDb.insert(organizationUnit).values({
      organizationId: lab.id,
      name: lab.unitName,
      slug: "matriz",
      status: "ACTIVE",
      isDefault: true,
      createdBy: lab.people.owner.userId,
    });
  }

  for (const person of people) {
    await ownerDb
      .insert(member)
      .values({
        id: `member-${lab.id}-${person.userId}`,
        organizationId: lab.id,
        userId: person.userId,
        role: person.role,
        createdAt: now,
      })
      .onConflictDoNothing();
  }
}

export async function defaultUnitId(lab: DemoLab): Promise<number> {
  const [unit] = await ownerDb
    .select({ id: organizationUnit.id })
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.organizationId, lab.id),
        eq(organizationUnit.isDefault, true),
      ),
    )
    .limit(1);
  if (!unit) throw new Error(`${lab.name} has no default unit`);
  return unit.id;
}
