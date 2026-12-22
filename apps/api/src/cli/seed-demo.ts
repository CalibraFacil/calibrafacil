import { systemDb as ownerDb } from "@calibra-facil/db";
import { assetType, organization } from "@calibra-facil/db/schema";
import { seedAssetTypes } from "@calibra-facil/db/seed-asset-types";
import { eq, sql } from "drizzle-orm";

import { loadVerifiedMethodEngine } from "../lib/method-engine";
import { createSeedApi, LAB_ID } from "./seed-demo/api";
import { ageFoundations, seedAssetCalibrationDates } from "./seed-demo/aging";
import { seedAmendment } from "./seed-demo/amendment";
import { seedAssets } from "./seed-demo/assets";
import { seedCompetences } from "./seed-demo/competences";
import type { SeedContext, SeedRefs } from "./seed-demo/context";
import { seedCustomers } from "./seed-demo/customers";
import { renderServiceOrderDocuments } from "./seed-demo/documents";
import { seedInvoices } from "./seed-demo/invoices";
import { seedGermanLab } from "./seed-demo/german-lab";
import { seedJobs } from "./seed-demo/jobs";
import { deliverOpenWorkNotifications } from "./seed-demo/inbox";
import {
  BRAZIL_LAB,
  defaultUnitId,
  DEMO_LABS,
  ensureLab,
  GERMAN_LAB,
} from "./seed-demo/labs";
import { seedLegalMetrologyOrder } from "./seed-demo/marks";
import { seedMethods } from "./seed-demo/methods";
import {
  isMethodTemplateLanguage,
  type MethodTemplateLanguage,
} from "@calibra-facil/method-templates";
import { settleOutboxes } from "./seed-demo/outboxes";
import { createRng, DEMO_RNG_SEED } from "./seed-demo/prng";
import { seedQuality } from "./seed-demo/quality";
import { seedRequests } from "./seed-demo/requests";
import { seedServiceOrders } from "./seed-demo/service-orders";
import { seedServices } from "./seed-demo/services";
import { seedStandards } from "./seed-demo/standards";
import { SHARED_PORTAL_USER } from "./seed-demo/customers";

const SEED_VERSION = 2;

function assertLocalDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");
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

function muteExpectedWarnings(): { unsignedCertificates: () => number } {
  let unsigned = 0;
  const { warn, error, log } = console;
  console.warn = (...args: unknown[]) => {
    const [first] = args;
    if (
      typeof first === "string" &&
      first.includes("No signing certificate configured")
    ) {
      unsigned += 1;
      return;
    }
    warn(...args);
  };
  console.error = (...args: unknown[]) => {
    const [first] = args;
    if (typeof first === "string" && first.includes("EMAIL MISCONFIGURED")) {
      return;
    }
    error(...args);
  };
  console.log = (...args: unknown[]) => {
    const [first] = args;
    if (
      typeof first === "string" &&
      (first.includes('"event":"http_request"') ||
        /^\[JOB \d+\] Rendering from the frozen/.test(first))
    ) {
      return;
    }
    log(...args);
  };
  return { unsignedCertificates: () => unsigned };
}

function isSeeded(metadata: string | null): boolean {
  if (!metadata) return false;
  try {
    const parsed: unknown = JSON.parse(metadata);
    if (typeof parsed !== "object" || parsed === null) return false;
    const seed: unknown = Reflect.get(parsed, "demoSeed");
    return (
      typeof seed === "object" &&
      seed !== null &&
      Reflect.get(seed, "version") === SEED_VERSION
    );
  } catch {
    return false;
  }
}

function printSignIns(): void {
  console.log("\nSign in (passwordless: the link arrives in the inbox):");
  for (const lab of DEMO_LABS) {
    console.log(`  ${lab.name}`);
    for (const person of Object.values(lab.people)) {
      console.log(`    ${person.email.padEnd(32)} ${person.role}`);
    }
  }
  console.log("  Client portal");
  console.log(
    `    ${SHARED_PORTAL_USER.email.padEnd(32)} ${SHARED_PORTAL_USER.customerCodes.length} customers`,
  );
}

function methodLanguage(): MethodTemplateLanguage {
  const flag = process.argv.indexOf("--method-language");
  if (flag === -1) return "pt-BR";
  const value = process.argv[flag + 1];
  if (!isMethodTemplateLanguage(value)) {
    throw new Error(`--method-language takes a UI language, not ${value}`);
  }
  return value;
}

async function main() {
  const startedAt = Date.now();
  assertLocalDatabase();
  const now = new Date();

  await seedAssetTypes();
  for (const lab of DEMO_LABS) await ensureLab(lab, now);
  if (process.argv.includes("--lab-only")) {
    console.log("Demo laboratories created, without sample work.");
    printSignIns();
    return;
  }

  const [lab] = await ownerDb
    .select({ metadata: organization.metadata })
    .from(organization)
    .where(eq(organization.id, LAB_ID))
    .limit(1);
  if (isSeeded(lab?.metadata ?? null)) {
    console.log("Demo data is already in place: nothing to do.");
    printSignIns();
    return;
  }

  process.env.BACKGROUND_JOBS_MODE = "queue";
  for (const key of ["SMTP_HOST", "RESEND_API_KEY"]) delete process.env[key];
  const warnings = muteExpectedWarnings();

  const methodEngine = await loadVerifiedMethodEngine();
  const api = await createSeedApi(methodEngine, BRAZIL_LAB);
  const germanApi = await createSeedApi(methodEngine, GERMAN_LAB);
  const ctx: SeedContext = {
    api,
    rng: createRng(DEMO_RNG_SEED),
    now,
    log: (message) => console.log(message),
  };

  try {
    console.log(`Seeding ${BRAZIL_LAB.name}`);
    const types = await ownerDb
      .select({ id: assetType.id, slug: assetType.slug })
      .from(assetType);
    const refs: SeedRefs = {
      unitId: await defaultUnitId(BRAZIL_LAB),
      assetTypeIds: new Map(types.map((row) => [row.slug, row.id])),
    };

    console.log("Methods, services and reference standards");
    const methodIds = await seedMethods(ctx, refs, methodLanguage());
    const serviceIds = await seedServices(ctx, refs, methodIds);
    const standardIds = await seedStandards(ctx);

    console.log("Customers, instruments and people");
    const customerIds = await seedCustomers(ctx);
    const assets = await seedAssets(ctx, refs, customerIds);
    await seedCompetences(ctx, refs);

    console.log("Calibrations and certificates");
    const jobs = await seedJobs(ctx, assets, serviceIds, standardIds, {
      concurrency: 5,
      certificates: 16,
    });
    await seedAmendment(ctx, jobs);
    const unsigned = warnings.unsignedCertificates();
    if (unsigned > 0) {
      ctx.log(
        `  certificates: ${unsigned} issued unsigned (the demo laboratory has no signing certificate)`,
      );
    }

    console.log("Quality records");
    await seedQuality(ctx, jobs);

    console.log("Service orders, marks, requests and visits");
    await seedServiceOrders(ctx, assets, customerIds);
    await seedLegalMetrologyOrder(ctx, refs, customerIds);
    await seedRequests(ctx, assets, customerIds, serviceIds);

    console.log("Invoices");
    await seedInvoices(ctx, jobs, customerIds);

    console.log("Finishing touches");
    await seedAssetCalibrationDates(ctx, assets);
    await ageFoundations(ctx);

    await ownerDb.execute(
      sql`select calibra_audit_chain_backfill('job_audit_log', ${LAB_ID}, true)`,
    );

    console.log(`Seeding ${GERMAN_LAB.name}`);
    await seedGermanLab({ ...ctx, api: germanApi, rng: ctx.rng.fork("de") });
    await renderServiceOrderDocuments(ctx);
    await deliverOpenWorkNotifications(ctx, jobs);
    await settleOutboxes(ctx);

    await ownerDb
      .update(organization)
      .set({
        metadata: JSON.stringify({
          demoSeed: {
            version: SEED_VERSION,
            completedAt: new Date().toISOString(),
          },
        }),
      })
      .where(eq(organization.id, LAB_ID));
  } finally {
    await api.close();
    await germanApi.close();
  }
  console.log(
    `\nDemo laboratories ready in ${Math.round((Date.now() - startedAt) / 1000)}s.`,
  );
  printSignIns();
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("Demo seed failed:", error);
    process.exit(1);
  });
