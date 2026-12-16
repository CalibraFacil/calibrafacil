import { and, eq } from "drizzle-orm";

import { db } from "../src/db";
import {
  member,
  organization,
  organizationUnit,
  partyIdentifier,
  user,
} from "../src/schema";

const LAB_ID = "demo-lab";

const DEMO_USERS = [
  {
    id: "demo-admin",
    name: "Ana Administradora",
    email: "admin@laboratorio.test",
    role: "owner",
  },
  {
    id: "demo-reviewer",
    name: "Rui Revisor",
    email: "revisor@laboratorio.test",
    role: "admin",
  },
  {
    id: "demo-technician",
    name: "Tina Técnica",
    email: "tecnico@laboratorio.test",
    role: "technician",
  },
] as const;

function assertLocalDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set (see packages/db/.env.example)");
  }

  const { hostname } = new URL(databaseUrl);
  const isLocal = ["localhost", "127.0.0.1", "::1", "postgres"].includes(
    hostname,
  );
  if (!isLocal && !process.argv.includes("--allow-remote")) {
    throw new Error(
      `Refusing to seed demo data into ${hostname}. This seed is for local development only (pass --allow-remote to override).`,
    );
  }
}

async function ensureUser(values: { id: string; name: string; email: string }) {
  await db
    .insert(user)
    .values({
      id: values.id,
      name: values.name,
      email: values.email,
      emailVerified: true,
    })
    .onConflictDoNothing();
}

async function seed() {
  assertLocalDatabase();
  const now = new Date();

  for (const demoUser of DEMO_USERS) {
    await ensureUser(demoUser);
  }

  await db
    .insert(organization)
    .values({
      id: LAB_ID,
      name: "Laboratório Modelo",
      slug: "laboratorio-demonstracao",
      createdAt: now,
      status: "ACTIVE",
    })
    .onConflictDoNothing();

  await db
    .insert(partyIdentifier)
    .values({
      organizationId: LAB_ID,
      ownerKind: "organization",
      scheme: "BR_CNPJ",
      value: "11222333000181",
      display: "11.222.333/0001-81",
      issuingCountry: "BR",
      isPrimary: true,
      validationState: "valid",
    })
    .onConflictDoNothing();

  const existingUnit = await db.query.organizationUnit.findFirst({
    where: and(
      eq(organizationUnit.organizationId, LAB_ID),
      eq(organizationUnit.isDefault, true),
    ),
  });
  if (!existingUnit) {
    await db.insert(organizationUnit).values({
      organizationId: LAB_ID,
      name: "Matriz",
      slug: "matriz",
      status: "ACTIVE",
      isDefault: true,
      createdBy: DEMO_USERS[0].id,
    });
  }

  for (const demoUser of DEMO_USERS) {
    await db
      .insert(member)
      .values({
        id: `member-${LAB_ID}-${demoUser.id}`,
        organizationId: LAB_ID,
        userId: demoUser.id,
        role: demoUser.role,
        createdAt: now,
      })
      .onConflictDoNothing();
  }

  console.log("Demo laboratory ready:");
  for (const demoUser of DEMO_USERS) {
    console.log(`  ${demoUser.email.padEnd(28)} ${demoUser.role}`);
  }
}

seed()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("Dev seed failed:", error);
    process.exit(1);
  });
