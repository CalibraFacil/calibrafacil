import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  appQueueJob,
  billingDocument,
  billingDocumentItem,
  customer,
  financialAuditLog,
  integrationConnection,
  material,
  nfseDocument,
  nfseDocumentLine,
  nfseFiscalProfile,
  organizationIntegration,
  service,
  serviceFiscalCode,
} from "@calibra-facil/db/schema";
import {
  normalizeContaAzulConnectionConfig,
  normalizeOmieConnectionConfig,
} from "@calibra-facil/shared";
import { processNfseIssue } from "@calibra-facil/jobs-core";
import {
  NfseProviderError,
  verifyDpsSignature,
  type NfseCredential,
  type NfseEventOutcome,
  type NfseEventsOutcome,
  type NfseIssueOutcome,
  type NfseProvider,
} from "@calibra-facil/nfse";
import { validateAgainstXsd } from "@calibra-facil/nfse/testing";
import { eq } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedApprovedJob,
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import {
  LAB_CNPJ,
  NFSE_ENV,
  NFSE_FIXTURE_ACCESS_KEY,
  NFSE_RELEASE_ENV,
  OTHER_CNPJ,
  memoryNfseStore,
  nfseFixtureXml,
  nfseXmlFor,
  seedIssuedBillingDocument,
  seedNfseFiscalProfile,
  setOrganizationCnpj,
} from "../../../../test/integration/nfse-fixtures";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { workerEnvForSpecs } from "../../../../test/integration/worker-env";

type MemoryStore = {
  objects: Map<string, Uint8Array>;
  store: import("../nfse/storage").NfseObjectStore;
};

type FakeProvider = {
  issue: NfseIssueOutcome | Error | "authorize";
  event: NfseEventOutcome | Error;
  events: NfseEventsOutcome;
  noteOfDps: string | Error | null;
  calls: string[];
  dpsReceived: string[];
  eventsReceived: string[];
};

const fakes = vi.hoisted(() => {
  const holder: {
    store: MemoryStore | null;
    provider: FakeProvider | null;
  } = { store: null, provider: null };
  return holder;
});

function fakeProvider(): NfseProvider {
  const fake = fakes.provider;
  if (!fake) throw new Error("no provider");
  return {
    id: "fake",
    issue: async ({ dpsXml }) => {
      fake.calls.push("issue");
      fake.dpsReceived.push(dpsXml);
      if (fake.issue instanceof Error) throw fake.issue;
      if (fake.issue === "authorize") {
        return { kind: "authorized", nfseXml: nfseXmlFor(dpsXml) };
      }
      return fake.issue;
    },
    findByDpsId: async () => {
      fake.calls.push("findByDpsId");
      if (fake.noteOfDps instanceof Error) throw fake.noteOfDps;
      return fake.noteOfDps === null
        ? { kind: "not_found" }
        : { kind: "found", accessKey: NFSE_FIXTURE_ACCESS_KEY };
    },
    fetchByAccessKey: async () => {
      fake.calls.push("fetchByAccessKey");
      if (fake.noteOfDps instanceof Error) throw fake.noteOfDps;
      return fake.noteOfDps === null
        ? { kind: "not_found" }
        : { kind: "found", nfseXml: fake.noteOfDps };
    },
    fetchRemoteState: async () => {
      fake.calls.push("fetchRemoteState");
      return fake.events;
    },
    registerEvent: async ({ eventXml }) => {
      fake.calls.push("registerEvent");
      fake.eventsReceived.push(eventXml);
      if (fake.event instanceof Error) throw fake.event;
      return fake.event;
    },
  };
}

vi.mock("../nfse/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../nfse/storage")>()),
  nfseObjectStore: () => {
    if (!fakes.store) throw new Error("no store");
    return fakes.store.store;
  },
}));

vi.mock("../nfse/provider-factory", () => ({
  nfseProviderFor: (_credential: NfseCredential) => fakeProvider(),
}));

import { financeRouter } from "./index";
import { setCustomerTaxId } from "../../../../test/integration/seed";

async function call(
  target: BillingLab,
  path: string,
  init: {
    method?: string;
    body?: unknown;
    env?: Record<string, string>;
  } = {},
) {
  const res = await financeRouter.request(
    `/nfse${path}`,
    {
      method: init.method ?? "GET",
      headers: {
        ...(init.body === undefined
          ? {}
          : { "content-type": "application/json" }),
        "x-active-unit-id": String(target.unitId),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    },
    init.env ?? NFSE_ENV,
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function voidDocument(target: BillingLab, billingDocumentId: number) {
  const res = await financeRouter.request(
    `/documents/${billingDocumentId}/void`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-active-unit-id": String(target.unitId),
      },
      body: JSON.stringify({ reason: "Cobrança emitida por engano" }),
    },
    NFSE_ENV,
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function billingStatusOf(id: number) {
  const [row] = await db
    .select({ status: billingDocument.status })
    .from(billingDocument)
    .where(eq(billingDocument.id, id));
  return row?.status;
}

async function seedErp(
  lab: BillingLab,
  erp:
    | { provider: "omie"; billingMode: "receivable" | "service_order" }
    | { provider: "conta_azul"; exportMode: "receivable_event" | "sale" },
  status: "ACTIVE" | "DISABLED" = "ACTIVE",
) {
  const integrationId = `int-${lab.orgId}-${erp.provider}`;
  await withStatusRepair((tx) =>
    tx.insert(organizationIntegration).values({
      id: integrationId,
      organizationId: lab.orgId,
      type: "financial_erp",
      provider: erp.provider,
      name: erp.provider,
      status,
      createdBy: lab.userId,
      updatedBy: lab.userId,
    }),
  );
  await db.insert(integrationConnection).values({
    id: `conn-${integrationId}`,
    integrationId,
    organizationId: lab.orgId,
    credentialType: "bearer",
    config:
      erp.provider === "omie"
        ? normalizeOmieConnectionConfig({ billingMode: erp.billingMode })
        : normalizeContaAzulConnectionConfig({ exportMode: erp.exportMode }),
    encryptedSecret: "dummy-encrypted",
    secretIv: "dummy-iv",
    createdBy: lab.userId,
    updatedBy: lab.userId,
  });
  return integrationId;
}

async function blockersOf(lab: BillingLab, billingDocumentId: number) {
  const check = await call(
    lab,
    `/documents/issue-check?billingDocumentId=${billingDocumentId}`,
  );
  const codes: string[] = check.body.blockers.map(
    (blocker: { code: string }) => blocker.code,
  );
  return { codes, body: check.body };
}

const CALIBRATION = "170901";
const MAINTENANCE = "140101";

async function seedIssuingLab(
  orgId = "org-a",
  options: {
    profile?: Partial<typeof nfseFiscalProfile.$inferInsert>;
    withFallback?: boolean;
    withCodes?: boolean;
    role?: "admin" | "technician";
  } = {},
) {
  const lab = await seedBillingLab(orgId, options.role ?? "admin");
  await setOrganizationCnpj(lab.orgId, LAB_CNPJ);
  loginAs({ userId: lab.userId, organizationId: lab.orgId });
  await db
    .update(customer)
    .set({
      name: "Cliente Fixture SA",
      address: {
        postalCode: "13010-000",
        street: "Avenida Brasil",
        number: "200",
        locality: "Centro",
        city: "Campinas",
        subdivision: "BR-SP",
      },
    })
    .where(eq(customer.id, lab.customerId));
  await setCustomerTaxId(lab.orgId, lab.customerId, "45.997.418/0001-53");
  if (options.withCodes !== false) {
    await db.insert(serviceFiscalCode).values({
      organizationId: lab.orgId,
      serviceId: lab.serviceId,
      nationalTaxCode: CALIBRATION,
      issRetention: "not_retained",
      updatedBy: lab.userId,
    });
  }
  await seedNfseFiscalProfile(lab, {
    ...(options.withFallback === false
      ? {}
      : { fallbackServiceId: lab.serviceId }),
    nextDpsNumber: 5,
    ...options.profile,
  });
  return lab;
}

const PREPARE = { servicePlace: "provider", competenceDate: "2026-12-09" };

async function prepare(lab: BillingLab, billingDocumentId: number) {
  return call(lab, "/documents/prepare", {
    method: "POST",
    body: { billingDocumentId, ...PREPARE },
  });
}

async function recordOf(id: number) {
  const [row] = await db
    .select()
    .from(nfseDocument)
    .where(eq(nfseDocument.id, id));
  if (!row) throw new Error("record not found");
  return row;
}

async function queuedIssueJobs() {
  const rows = await db.select().from(appQueueJob);
  return rows.filter((row) => row.type === "NFSE_ISSUE");
}

beforeEach(async () => {
  await truncateAll();
  vi.stubEnv("BACKGROUND_JOBS_MODE", "queue");
  fakes.store = memoryNfseStore();
  fakes.provider = {
    issue: "authorize",
    event: { kind: "registered", eventXml: null },
    events: { kind: "known", state: "authorized" },
    noteOfDps: null,
    calls: [],
    dpsReceived: [],
    eventsReceived: [],
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("checking whether the NFS-e of a billing document can be issued", () => {
  it("REQ-NFSE-CHECK: a document ready to issue says so, with the environment and the number of notes", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const check = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${document.id}`,
    );
    expect(check.status).toBe(200);
    expect(check.body).toEqual({
      canIssue: true,
      environment: "restricted_production",
      noteCount: 1,
      blockers: [],
      ibsCbs: {
        requiredFrom: "2027-01-01",
        gapsAtLab: ["nbs", "operation", "classification"],
        gapsOnSite: ["nbs", "operation", "classification"],
        addsToTotal: false,
      },
      erpIssuingNotes: null,
    });
  });

  it("REQ-NFSE-CHECK: a line without fiscal codes is never invoiced, and the blocker carries its code, not a sentence (QA-042)", async () => {
    const lab = await seedIssuingLab("org-a", {
      withCodes: false,
      withFallback: false,
    });
    const document = await seedIssuedBillingDocument(lab);
    const check = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${document.id}`,
    );
    expect(check.body.canIssue).toBe(false);
    expect(check.body.blockers.map((b: { code: string }) => b.code)).toEqual([
      "lines_without_codes",
    ]);
    expect(check.body.blockers[0]).toEqual({ code: "lines_without_codes" });

    const prepared = await prepare(lab, document.id);
    expect(prepared.status).toBe(422);
    expect(prepared.body.code).toBe("nfse_cannot_issue");
    expect(await db.select().from(nfseDocument)).toHaveLength(0);
  });

  it("REQ-NFSE-CHECK: no settings, a provider outside the Simples, a customer without a valid tax id, a material line and a linked note each stop the issue", async () => {
    const lab = await seedIssuingLab("org-a", {
      profile: { simplesOption: "not_optant", simplesTaxRegime: null },
    });
    const document = await seedIssuedBillingDocument(lab, [
      { description: "Calibração", totalCents: 45_000 },
      { description: "Bateria", totalCents: 2_000 },
    ]);
    const [part] = await db
      .insert(material)
      .values({
        organizationId: lab.orgId,
        unitId: lab.unitId,
        name: "Bateria 9 V",
      })
      .returning({ id: material.id });
    const partLine = document.itemIds[1];
    if (!part || partLine === undefined) throw new Error("fixture");
    await db
      .update(billingDocumentItem)
      .set({ materialId: part.id })
      .where(eq(billingDocumentItem.id, partLine));
    await setCustomerTaxId(lab.orgId, lab.customerId, "11.111.111/1111-11");
    await call(lab, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });

    const check = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${document.id}`,
    );
    expect(check.body.canIssue).toBe(false);
    expect(
      check.body.blockers.map((b: { code: string }) => b.code).toSorted(),
    ).toEqual([
      "already_linked",
      "customer_tax_id_invalid",
      "material_lines",
      "provider_not_in_simples",
    ]);

    const bare = await seedBillingLab("org-bare", "admin");
    await setOrganizationCnpj(bare.orgId, OTHER_CNPJ);
    loginAs({ userId: bare.userId, organizationId: bare.orgId });
    const bareDocument = await seedIssuedBillingDocument(bare);
    const bareCheck = await call(
      bare,
      `/documents/issue-check?billingDocumentId=${bareDocument.id}`,
    );
    expect(bareCheck.body.canIssue).toBe(false);
    expect(bareCheck.body.environment).toBeNull();
  });

  it("REQ-NFSE-CHECK: a draft or void billing document carries no fiscal note", async () => {
    const lab = await seedIssuingLab();
    const draft = await seedIssuedBillingDocument(lab, undefined, "DRAFT");
    const check = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${draft.id}`,
    );
    expect(check.status).toBe(409);
    expect(check.body.code).toBe("nfse_billing_document_not_issued");
  });
});

describe("preparing the drafts", () => {
  it("REQ-NFSE-PREP: one draft holds the lines, shows the declaration and sends nothing", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab, [
      { description: "Calibração de balança", totalCents: 30_000 },
      { description: "Calibração de termômetro", totalCents: 15_000 },
    ]);
    const prepared = await prepare(lab, document.id);
    expect(prepared.status).toBe(201);
    expect(prepared.body.data).toHaveLength(1);
    const [draft] = prepared.body.data;
    expect(draft).toMatchObject({
      source: "issued",
      status: "DRAFT",
      environment: "restricted_production",
      accessKey: null,
      dpsNumber: null,
      nationalTaxCode: CALIBRATION,
      serviceAmountCents: 45_000,
      netAmountCents: 45_000,
      customerTaxId: "45997418000153",
      customerName: "Cliente Fixture SA",
    });
    expect(draft.lines).toHaveLength(2);
    expect(draft.draft).toMatchObject({
      environment: "restricted_production",
      competenceDate: "2026-12-09",
      servicePlace: "provider",
      provider: {
        cnpj: LAB_CNPJ,
        municipalityCode: "3550308",
        municipalityName: "São Paulo/SP",
        simplesOption: "me_epp",
      },
      customer: {
        taxId: "45.997.418/0001-53",
        address: {
          municipalityCode: "3509502",
          municipalityName: "Campinas/SP",
          cep: "13010-000",
        },
      },
      service: {
        placeMunicipalityCode: "3550308",
        nationalTaxCode: CALIBRATION,
      },
      amounts: { serviceCents: 45_000, unconditionalDiscountCents: 0 },
      iss: { retention: "not_retained", rateBps: null },
    });
    expect(draft.draft.service.description).toContain(
      "Calibração de balança; Calibração de termômetro",
    );

    expect(fakes.provider?.calls).toEqual([]);
    expect(await queuedIssueJobs()).toHaveLength(0);
    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(5);
  });

  it("REQ-NFSE-PREP: lines of different fiscal codes become one draft per code", async () => {
    const lab = await seedIssuingLab();
    const [other] = await db
      .insert(service)
      .values({
        organizationId: lab.orgId,
        unitId: lab.unitId,
        name: "Manutenção de balança",
        price: 20_000,
      })
      .returning({ id: service.id });
    if (!other) throw new Error("fixture");
    await db.insert(serviceFiscalCode).values({
      organizationId: lab.orgId,
      serviceId: other.id,
      nationalTaxCode: MAINTENANCE,
      issRetention: "not_retained",
      updatedBy: lab.userId,
    });
    const calibrationJobId = await seedApprovedJob(lab, "JOB-CAL");
    const maintenanceJobId = await seedApprovedJob(
      { ...lab, serviceId: other.id },
      "JOB-MAN",
    );
    const document = await seedIssuedBillingDocument(lab, [
      { description: "Calibração de balança", totalCents: 30_000 },
      { description: "Manutenção de balança", totalCents: 20_000 },
    ]);
    const [first, second] = document.itemIds;
    if (first === undefined || second === undefined) throw new Error("fixture");
    await db
      .update(billingDocumentItem)
      .set({ jobId: calibrationJobId })
      .where(eq(billingDocumentItem.id, first));
    await db
      .update(billingDocumentItem)
      .set({ jobId: maintenanceJobId })
      .where(eq(billingDocumentItem.id, second));

    const prepared = await prepare(lab, document.id);
    expect(prepared.status).toBe(201);
    expect(
      prepared.body.data.map(
        (row: { nationalTaxCode: string; serviceAmountCents: number }) => [
          row.nationalTaxCode,
          row.serviceAmountCents,
        ],
      ),
    ).toEqual([
      [CALIBRATION, 30_000],
      [MAINTENANCE, 20_000],
    ]);
  });

  it("REQ-NFSE-LINE: a second prepare finds every line held; the database refuses a second live line whatever the application does", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const first = await prepare(lab, document.id);
    expect(first.status).toBe(201);

    const second = await prepare(lab, document.id);
    expect(second.status).toBe(422);
    expect(second.body.details.blockers[0].code).toBe("nothing_to_invoice");
    expect(await db.select().from(nfseDocument)).toHaveLength(1);

    const itemId = document.itemIds[0];
    if (itemId === undefined) throw new Error("fixture");
    await expect(
      db.insert(nfseDocumentLine).values({
        organizationId: lab.orgId,
        nfseDocumentId: first.body.data[0].id,
        billingDocumentItemId: itemId,
        amountCents: 1,
      }),
    ).rejects.toThrow();

    const discarded = await call(lab, `/documents/${first.body.data[0].id}`, {
      method: "DELETE",
    });
    expect(discarded.status).toBe(204);
    expect((await prepare(lab, document.id)).status).toBe(201);
  });

  it("REQ-NFSE-PREP: the place of service at the customer needs the customer's municipality; retention needs the full address", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    await db
      .update(customer)
      .set({ address: { city: "Campinass", subdivision: "BR-SP" } })
      .where(eq(customer.id, lab.customerId));

    const atCustomer = await call(lab, "/documents/prepare", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        servicePlace: "customer",
        competenceDate: "2026-12-09",
      },
    });
    expect(atCustomer.status).toBe(422);
    expect(atCustomer.body.details.blockers[0].code).toBe(
      "place_municipality_unknown",
    );

    await db
      .update(serviceFiscalCode)
      .set({ issRetention: "retained_by_customer", issRateBps: 200 })
      .where(eq(serviceFiscalCode.serviceId, lab.serviceId));
    const retained = await prepare(lab, document.id);
    expect(retained.status).toBe(422);
    expect(
      retained.body.details.blockers.map((b: { code: string }) => b.code),
    ).toContain("customer_address_required_for_retention");

    await db
      .update(serviceFiscalCode)
      .set({ issRetention: "not_retained", issRateBps: null })
      .where(eq(serviceFiscalCode.serviceId, lab.serviceId));
    const future = await call(lab, "/documents/prepare", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        servicePlace: "provider",
        competenceDate: "2999-01-01",
      },
    });
    expect(future.status).toBe(422);
    expect(future.body.details.blockers[0].code).toBe("competence_after_issue");
  });
});

describe("a competence date from 2027-01-01", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("REQ-NFSE-IBSCBS-GUARD: a note whose competence is in 2027 is not prepared, and the reason sends the lab to the national issuer and the link", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-04T13:00:00.000Z"));
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);

    const refused = await call(lab, "/documents/prepare", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        servicePlace: "provider",
        competenceDate: "2027-01-01",
      },
    });
    expect(refused.status).toBe(422);
    expect(
      refused.body.details.blockers.map((b: { code: string }) => b.code),
    ).toEqual(["ibscbs_settings_incomplete"]);
    expect(refused.body.details.blockers[0].gaps.length).toBeGreaterThan(0);
    expect(await db.select().from(nfseDocument)).toEqual([]);

    const december = await call(lab, "/documents/prepare", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        servicePlace: "provider",
        competenceDate: "2026-12-31",
      },
    });
    expect(december.status).toBe(201);
  });

  it("REQ-NFSE-IBSCBS-GUARD: a draft whose competence reached 2027 is not signed, and no number is spent", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const prepared = await prepare(lab, document.id);
    const id: number = prepared.body.data[0].id;
    const record = await recordOf(id);
    if (!record.dpsDraft) throw new Error("expected a DPS draft");
    await db
      .update(nfseDocument)
      .set({ dpsDraft: { ...record.dpsDraft, competenceDate: "2027-01-02" } })
      .where(eq(nfseDocument.id, id));

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-04T13:00:00.000Z"));
    const confirmed = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirmed.status).toBe(422);
    expect(JSON.stringify(confirmed.body)).toContain("Vincular NFS-e");
    expect((await recordOf(id)).status).toBe("DRAFT");
    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(5);
    expect(await queuedIssueJobs()).toEqual([]);
  });
});

describe("IBS and CBS from competence 2027-01-01", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const IBSCBS_CODES = {
    nbsCode: "114044200",
    simplesActivityCode: "09",
    ibsCbsOperationAtLab: "050101",
    ibsCbsOperationOnSite: "050102",
    ibsCbsCst: "000",
    ibsCbsClassCode: "000001",
  } as const;

  async function readyLab(
    regime: "inside_simples" | "cbs_inside_ibs_regular" | "outside_simples",
  ) {
    const lab = await seedIssuingLab("org-a", {
      profile: { ibsCbsSimplesRegime: regime },
    });
    await db
      .update(serviceFiscalCode)
      .set(IBSCBS_CODES)
      .where(eq(serviceFiscalCode.serviceId, lab.serviceId));
    return lab;
  }

  function inJanuary() {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-04T13:00:00.000Z"));
  }

  it("REQ-NFSE-IBSCBS-1: the check says what is missing for each place, before anything is prepared", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    inJanuary();
    const check = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${document.id}`,
      { env: NFSE_RELEASE_ENV },
    );
    expect(check.body.ibsCbs).toEqual({
      requiredFrom: "2027-01-01",
      gapsAtLab: [
        "simples_regime",
        "simples_activity",
        "nbs",
        "operation",
        "classification",
      ],
      gapsOnSite: [
        "simples_regime",
        "simples_activity",
        "nbs",
        "operation",
        "classification",
      ],
      addsToTotal: false,
    });
    expect(check.body.blockers.map((b: { code: string }) => b.code)).toEqual([
      "ibscbs_simples_regime_missing",
      "simples_activity_missing",
    ]);

    await db
      .update(serviceFiscalCode)
      .set({ ...IBSCBS_CODES, ibsCbsOperationOnSite: null })
      .where(eq(serviceFiscalCode.serviceId, lab.serviceId));
    await db
      .update(nfseFiscalProfile)
      .set({ ibsCbsSimplesRegime: "inside_simples" });
    const partial = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${document.id}`,
      { env: NFSE_RELEASE_ENV },
    );
    expect(partial.body.canIssue).toBe(true);
    expect(partial.body.ibsCbs.gapsAtLab).toEqual([]);
    expect(partial.body.ibsCbs.gapsOnSite).toEqual(["operation"]);

    const onSite = await call(lab, "/documents/prepare", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        servicePlace: "customer",
        competenceDate: "2027-01-02",
      },
      env: NFSE_RELEASE_ENV,
    });
    expect(onSite.status).toBe(422);
    expect(
      onSite.body.details.blockers.map((b: { code: string }) => b.code),
    ).toEqual(["ibscbs_settings_incomplete"]);
    expect(onSite.body.details.blockers[0].gaps).toContain("operation");
  });

  for (const place of ["provider", "customer"] as const) {
    it(`REQ-NFSE-IBSCBS-2: a note done ${place === "provider" ? "at the lab" : "on site"} declares the group and the Simples fields, valid against the schema`, async () => {
      const lab = await readyLab("inside_simples");
      const document = await seedIssuedBillingDocument(lab);
      inJanuary();
      const prepared = await call(lab, "/documents/prepare", {
        method: "POST",
        body: {
          billingDocumentId: document.id,
          servicePlace: place,
          competenceDate: "2027-01-02",
        },
        env: NFSE_RELEASE_ENV,
      });
      expect(prepared.status).toBe(201);
      const operationCode = place === "provider" ? "050101" : "050102";
      expect(prepared.body.data[0].draft).toMatchObject({
        provider: { ibsCbsSimplesRegime: "inside_simples" },
        service: { simplesActivityCode: "09", nbsCode: "114044200" },
        ibsCbs: { operationCode, cst: "000", classCode: "000001" },
      });

      const id: number = prepared.body.data[0].id;
      const confirmed = await call(lab, `/documents/${id}/confirm`, {
        method: "POST",
        env: NFSE_RELEASE_ENV,
      });
      expect(confirmed.status).toBe(200);
      const dpsXml = (await recordOf(id)).dpsXml ?? "";
      const validation = await validateAgainstXsd(
        dpsXml,
        "DPS",
        "v1.02+nt009-release4",
      );
      expect(validation.errors).toEqual([]);
      expect(verifyDpsSignature(dpsXml)).toBe(true);
      expect(dpsXml).toContain("<regApIBSCBSSN>1</regApIBSCBSSN>");
      expect(dpsXml).toContain("<cAtvSN>09</cAtvSN>");
      expect(dpsXml).toContain(
        `<IBSCBS><cIndOp>${operationCode}</cIndOp><valores><trib><CST>000</CST><cClassTrib>000001</cClassTrib></trib></valores></IBSCBS>`,
      );
    });
  }

  it("REQ-NFSE-IBSCBS-3: with the Simples fields switched off, the group alone is sent, valid against today's official schema", async () => {
    const lab = await readyLab("inside_simples");
    const document = await seedIssuedBillingDocument(lab);
    inJanuary();
    const prepared = await call(lab, "/documents/prepare", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        servicePlace: "provider",
        competenceDate: "2027-01-02",
      },
    });
    const id: number = prepared.body.data[0].id;
    const confirmed = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirmed.status).toBe(200);
    const dpsXml = (await recordOf(id)).dpsXml ?? "";
    expect((await validateAgainstXsd(dpsXml, "DPS")).errors).toEqual([]);
    expect(dpsXml).toContain("<IBSCBS>");
    expect(dpsXml).not.toContain("regApIBSCBSSN");
  });

  it("REQ-NFSE-IBSCBS-4: when IBS and CBS are paid outside the Simples, the note is sent only after an explicit decision, and the billing is left alone", async () => {
    const lab = await readyLab("outside_simples");
    const document = await seedIssuedBillingDocument(lab);
    inJanuary();
    const check = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${document.id}`,
      { env: NFSE_RELEASE_ENV },
    );
    expect(check.body.ibsCbs.addsToTotal).toBe(true);
    const prepared = await call(lab, "/documents/prepare", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        servicePlace: "provider",
        competenceDate: "2027-01-02",
      },
      env: NFSE_RELEASE_ENV,
    });
    const id: number = prepared.body.data[0].id;

    const silent = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
      env: NFSE_RELEASE_ENV,
    });
    expect(silent.status).toBe(422);
    expect(silent.body.code).toBe("nfse_ibscbs_on_top_not_accepted");
    expect((await recordOf(id)).status).toBe("DRAFT");
    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(5);

    const accepted = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
      body: { acceptIbsCbsOnTop: true },
      env: NFSE_RELEASE_ENV,
    });
    expect(accepted.status).toBe(200);
    expect((await recordOf(id)).dpsXml).toContain(
      "<regApIBSCBSSN>3</regApIBSCBSSN>",
    );
    const [billed] = await db
      .select({ totalCents: billingDocument.totalCents })
      .from(billingDocument)
      .where(eq(billingDocument.id, document.id));
    expect(billed?.totalCents).toBe(document.total);
    const audit = await db
      .select({ changes: financialAuditLog.changes })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.action, "nfse.sent"));
    expect(audit[0]?.changes).toMatchObject({ ibsCbsOnTopAccepted: true });
  });

  it("REQ-NFSE-IBSCBS-5: a note with a 2026 competence keeps the old declaration, with no group", async () => {
    const lab = await readyLab("outside_simples");
    const document = await seedIssuedBillingDocument(lab);
    const prepared = await prepare(lab, document.id);
    expect(prepared.body.data[0].draft.ibsCbs).toBeNull();
    const id: number = prepared.body.data[0].id;
    const confirmed = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirmed.status).toBe(200);
    expect((await recordOf(id)).dpsXml).not.toContain("<IBSCBS>");
  });
});

describe("confirming a draft", () => {
  it("REQ-NFSE-CONFIRM: the declaration takes the next number, is signed with the wallet's certificate, stored and queued", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const prepared = await prepare(lab, document.id);
    const id: number = prepared.body.data[0].id;

    const confirmed = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data).toMatchObject({
      id,
      status: "SENT",
      dpsSeries: 1,
      dpsNumber: 5,
      draft: null,
    });

    const record = await recordOf(id);
    expect(record.dpsId).toBe(`DPS35503082${LAB_CNPJ}00001000000000000005`);
    expect(record.sentBy).toBe(lab.userId);
    const dpsXml = record.dpsXml ?? "";
    const validation = await validateAgainstXsd(dpsXml, "DPS");
    expect(validation.errors).toEqual([]);
    expect(verifyDpsSignature(dpsXml)).toBe(true);
    expect(dpsXml).toContain("<tpAmb>2</tpAmb>");
    expect(dpsXml).toContain("<nDPS>5</nDPS>");
    expect(dpsXml).toContain("<vServ>450.00</vServ>");
    expect(dpsXml).toContain(`<cTribNac>${CALIBRATION}</cTribNac>`);
    expect(dpsXml).toContain("<CNPJ>45997418000153</CNPJ>");

    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(6);
    const jobs = await queuedIssueJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.payload).toMatchObject({
      type: "NFSE_ISSUE",
      nfseDocumentId: id,
      organizationId: lab.orgId,
      userId: lab.userId,
    });
    expect(fakes.provider?.calls).toEqual([]);

    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_document"));
    expect(audit.map((entry) => entry.action)).toEqual([
      "nfse.prepared",
      "nfse.sent",
    ]);
  });

  it("REQ-NFSE-CONFIRM: confirming twice, also at the same time, signs one declaration and spends one number", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const prepared = await prepare(lab, document.id);
    const id: number = prepared.body.data[0].id;

    const results = await Promise.all([
      call(lab, `/documents/${id}/confirm`, { method: "POST" }),
      call(lab, `/documents/${id}/confirm`, { method: "POST" }),
    ]);
    expect(results.map((result) => result.status).toSorted()).toEqual([
      200, 409,
    ]);
    const refused = results.find((result) => result.status === 409);
    expect(refused?.body.code).toBe("nfse_not_draft");

    const again = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(again.status).toBe(409);

    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(6);
    expect(await queuedIssueJobs()).toHaveLength(1);
    expect((await recordOf(id)).dpsNumber).toBe(5);
  });

  it("REQ-NFSE-CONFIRM: two drafts confirmed at once take two different numbers", async () => {
    const lab = await seedIssuingLab();
    const one = await seedIssuedBillingDocument(lab);
    const two = await seedIssuedBillingDocument(lab);
    const first: number = (await prepare(lab, one.id)).body.data[0].id;
    const second: number = (await prepare(lab, two.id)).body.data[0].id;
    const results = await Promise.all([
      call(lab, `/documents/${first}/confirm`, { method: "POST" }),
      call(lab, `/documents/${second}/confirm`, { method: "POST" }),
    ]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    const numbers = [
      (await recordOf(first)).dpsNumber,
      (await recordOf(second)).dpsNumber,
    ].toSorted();
    expect(numbers).toEqual([5, 6]);
    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(7);
  });

  it("REQ-NFSE-PROD: a draft is sent only in the environment it was shown for, and production only after the unit was switched to it", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;

    await db.update(nfseFiscalProfile).set({
      environment: "production",
      productionEnabledAt: new Date(),
      productionEnabledBy: lab.userId,
    });
    const stale = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("nfse_draft_stale");
    expect((await recordOf(id)).status).toBe("DRAFT");
    await call(lab, `/documents/${id}`, { method: "DELETE" });

    await db
      .update(nfseFiscalProfile)
      .set({ productionEnabledAt: null, productionEnabledBy: null });
    const check = await call(
      lab,
      `/documents/issue-check?billingDocumentId=${document.id}`,
    );
    expect(check.body.blockers.map((b: { code: string }) => b.code)).toEqual([
      "production_not_enabled",
    ]);
    expect((await prepare(lab, document.id)).status).toBe(422);

    await db.update(nfseFiscalProfile).set({
      productionEnabledAt: new Date(),
      productionEnabledBy: lab.userId,
    });
    const production = await prepare(lab, document.id);
    expect(production.status).toBe(201);
    expect(production.body.data[0].environment).toBe("production");
    const sent = await call(
      lab,
      `/documents/${production.body.data[0].id}/confirm`,
      { method: "POST" },
    );
    expect(sent.status).toBe(200);
    expect((await recordOf(production.body.data[0].id)).dpsXml).toContain(
      "<tpAmb>1</tpAmb>",
    );
    expect(await queuedIssueJobs()).toHaveLength(1);
  });

  it("REQ-NFSE-CONFIRM: a technician may not prepare a note", async () => {
    const lab = await seedIssuingLab("org-a", { role: "technician" });
    const document = await seedIssuedBillingDocument(lab);
    const refused = await prepare(lab, document.id);
    expect(refused.status).toBe(403);
    expect(await db.select().from(nfseDocument)).toHaveLength(0);
  });
});

describe("from the queue to the settled record", () => {
  async function confirmedRecord() {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;
    const confirmed = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirmed.status).toBe(200);
    return { lab, document, id };
  }

  async function runQueuedJob() {
    const [job] = await queuedIssueJobs();
    if (!job) throw new Error("no queued job");
    const payload = job.payload;
    await processNfseIssue(
      workerEnvForSpecs(fakes.store),
      {
        type: "NFSE_ISSUE",
        nfseDocumentId: Number(payload.nfseDocumentId),
        organizationId: String(payload.organizationId),
        userId: String(payload.userId),
      },
      { attempt: 1, maxAttempts: 5 },
      { providerFor: () => fakeProvider() },
    );
  }

  it("REQ-NFSE-E2E: the job transmits the stored declaration; the note is authorised and its XML can be downloaded", async () => {
    const { lab, document, id } = await confirmedRecord();
    await runQueuedJob();

    expect(fakes.provider?.dpsReceived).toEqual([(await recordOf(id)).dpsXml]);
    const listed = await call(
      lab,
      `/documents?billingDocumentId=${document.id}`,
    );
    expect(listed.body.data[0]).toMatchObject({
      id,
      status: "AUTHORIZED",
      accessKey: NFSE_FIXTURE_ACCESS_KEY,
      nfseNumber: "12",
      hasXml: true,
      lastError: null,
    });
    expect(listed.body.data[0].verifiedAt).not.toBeNull();
    const file = await call(lab, `/documents/${id}/files/xml`);
    expect(file.status).toBe(200);

    const removed = await call(lab, `/documents/${id}`, { method: "DELETE" });
    expect(removed.status).toBe(204);
    expect((await prepare(lab, document.id)).status).toBe(201);
  });

  it("REQ-NFSE-E2E: a refusal shows the national system's message and the lines can be invoiced again", async () => {
    const { lab, document, id } = await confirmedRecord();
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.issue = {
      kind: "rejected",
      messages: [
        {
          code: "E0312",
          message: "O código do município do tomador não corresponde.",
        },
      ],
    };
    await runQueuedJob();

    const listed = await call(
      lab,
      `/documents?billingDocumentId=${document.id}`,
    );
    expect(listed.body.data[0]).toMatchObject({
      id,
      status: "REJECTED",
      rejections: [
        {
          code: "E0312",
          message: "O código do município do tomador não corresponde.",
        },
      ],
    });
    const next = await prepare(lab, document.id);
    expect(next.status).toBe(201);
    const sent = await call(lab, `/documents/${next.body.data[0].id}/confirm`, {
      method: "POST",
    });
    expect(sent.body.data.dpsNumber).toBe(6);
  });

  it("REQ-NFSE-E2E: a note still waiting says why, cannot be removed or prepared again, and can be sent again", async () => {
    const { lab, document, id } = await confirmedRecord();
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.issue = new NfseProviderError({
      failure: "credential",
      retryable: false,
      message: "O sistema nacional recusou o certificado: HTTP 403",
    });
    await runQueuedJob();

    const listed = await call(
      lab,
      `/documents?billingDocumentId=${document.id}`,
    );
    expect(listed.body.data[0]).toMatchObject({ id, status: "SENT" });
    expect(listed.body.data[0].lastError).toContain("recusou o certificado");

    const removed = await call(lab, `/documents/${id}`, { method: "DELETE" });
    expect(removed.status).toBe(409);
    expect((await prepare(lab, document.id)).status).toBe(422);

    const resent = await call(lab, `/documents/${id}/resend`, {
      method: "POST",
    });
    expect(resent.status).toBe(200);
    expect(await queuedIssueJobs()).toHaveLength(2);
    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(6);

    fakes.provider.issue = "authorize";
    await runQueuedJob();
    const settled = await call(lab, `/documents/${id}/resend`, {
      method: "POST",
    });
    expect(settled.status).toBe(409);
    expect(settled.body.code).toBe("nfse_not_sent");
  });
});

describe("what else stops a second note for the same service", () => {
  async function insertedNote(
    lab: BillingLab,
    billingDocumentId: number,
    values: Partial<typeof nfseDocument.$inferInsert>,
  ) {
    const [row] = await withStatusRepair((tx) =>
      tx
        .insert(nfseDocument)
        .values({
          organizationId: lab.orgId,
          unitId: lab.unitId,
          billingDocumentId,
          source: "issued",
          status: "AUTHORIZED",
          createdBy: lab.userId,
          ...values,
        })
        .returning({ id: nfseDocument.id }),
    );
    if (!row) throw new Error("fixture");
    return row.id;
  }

  it("REQ-NFSE-VOID-1: a billing document with a note in transit cannot be voided", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;
    await call(lab, `/documents/${id}/confirm`, { method: "POST" });

    const refused = await voidDocument(lab, document.id);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("billing_document_has_nfse");
    expect(refused.body.error).toContain("aguardando");
    expect(await billingStatusOf(document.id)).toBe("ISSUED");
    expect((await recordOf(id)).status).toBe("SENT");
  });

  it("REQ-NFSE-VOID-1: a billing document with an authorised production note, issued or linked, cannot be voided until the note is canceled", async () => {
    const lab = await seedIssuingLab();
    const issued = await seedIssuedBillingDocument(lab);
    await insertedNote(lab, issued.id, {
      environment: "production",
      nfseNumber: "77",
    });
    const refused = await voidDocument(lab, issued.id);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("billing_document_has_nfse");
    expect(refused.body.error).toContain("nº 77");
    expect(await billingStatusOf(issued.id)).toBe("ISSUED");

    const linked = await seedIssuedBillingDocument(lab);
    await call(lab, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: linked.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    const refusedLinked = await voidDocument(lab, linked.id);
    expect(refusedLinked.status).toBe(409);
    expect(refusedLinked.body.error).toContain("desvincule");
    expect(await billingStatusOf(linked.id)).toBe("ISSUED");

    await db
      .update(nfseDocument)
      .set({ status: "CANCELED" })
      .where(eq(nfseDocument.billingDocumentId, issued.id));
    expect((await voidDocument(lab, issued.id)).status).toBe(200);
    expect(await billingStatusOf(issued.id)).toBe("VOID");
  });

  it("REQ-NFSE-VOID-1: voiding discards a draft, with an audit row, and a test note does not hold the document", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;
    const other = await seedIssuedBillingDocument(lab);
    await insertedNote(lab, other.id, {
      environment: "restricted_production",
    });

    expect((await voidDocument(lab, document.id)).status).toBe(200);
    expect(await billingStatusOf(document.id)).toBe("VOID");
    expect(
      await db.select().from(nfseDocument).where(eq(nfseDocument.id, id)),
    ).toHaveLength(0);
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_document"));
    expect(audit.map((entry) => entry.action)).toContain(
      "nfse.draft_discarded",
    );
    const confirm = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirm.status).toBe(404);

    expect((await voidDocument(lab, other.id)).status).toBe(200);
  });

  it("REQ-NFSE-VOID-2: a draft is not confirmed once its billing document stopped being issued", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;
    await withStatusRepair((tx) =>
      tx
        .update(billingDocument)
        .set({ status: "VOID" })
        .where(eq(billingDocument.id, document.id)),
    );
    const refused = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("nfse_billing_document_not_issued");
    expect((await recordOf(id)).status).toBe("DRAFT");
    expect(await queuedIssueJobs()).toHaveLength(0);
  });

  it("REQ-NFSE-LINK-5: a draft is not confirmed when an outside note was linked meanwhile", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;
    await insertedNote(lab, document.id, {
      source: "linked",
      accessKey: NFSE_FIXTURE_ACCESS_KEY,
    });

    const refused = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("nfse_already_linked");
    expect((await recordOf(id)).status).toBe("DRAFT");
    expect(await queuedIssueJobs()).toHaveLength(0);
    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(5);
  });

  it("REQ-NFSE-ERP: an ERP that issues the notes (Omie by service order, Conta Azul by sale) stops the issue here; one that only carries receivables does not", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const receivables = await seedErp(lab, {
      provider: "omie",
      billingMode: "receivable",
    });
    expect((await blockersOf(lab, document.id)).codes).toEqual([]);

    await db
      .update(integrationConnection)
      .set({
        config: normalizeOmieConnectionConfig({ billingMode: "service_order" }),
      })
      .where(eq(integrationConnection.integrationId, receivables));
    const omie = await blockersOf(lab, document.id);
    expect(omie.codes).toEqual(["erp_issues_notes"]);
    expect(omie.body.blockers[0]).toEqual({
      code: "erp_issues_notes",
      erpName: "Omie",
      scope: "all_units",
      unitName: null,
    });
    expect(omie.body.erpIssuingNotes).toMatchObject({
      provider: "omie",
      erpName: "Omie",
      scope: "all_units",
      unitId: null,
    });
    const refused = await prepare(lab, document.id);
    expect(refused.status).toBe(422);
    expect(await db.select().from(nfseDocument)).toHaveLength(0);

    await db.delete(integrationConnection);
    await db.delete(organizationIntegration);
    await seedErp(lab, { provider: "conta_azul", exportMode: "sale" });
    const contaAzul = await blockersOf(lab, document.id);
    expect(contaAzul.codes).toEqual(["erp_issues_notes"]);
    expect(contaAzul.body.blockers[0]).toMatchObject({
      code: "erp_issues_notes",
      erpName: "Conta Azul",
    });

    await db.update(integrationConnection).set({
      config: normalizeContaAzulConnectionConfig({
        exportMode: "receivable_event",
      }),
    });
    expect((await blockersOf(lab, document.id)).codes).toEqual([]);
  });

  it("REQ-NFSE-ERP: a disabled integration does not stop the issue, and one turned on after the draft stops the confirmation", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const integrationId = await seedErp(
      lab,
      { provider: "omie", billingMode: "service_order" },
      "DISABLED",
    );
    expect((await blockersOf(lab, document.id)).codes).toEqual([]);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;

    await withStatusRepair((tx) =>
      tx
        .update(organizationIntegration)
        .set({ status: "ACTIVE" })
        .where(eq(organizationIntegration.id, integrationId)),
    );
    const refused = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe("nfse_cannot_issue");
    expect(refused.body.error).toContain("Omie");
    expect((await recordOf(id)).status).toBe("DRAFT");
    expect(await queuedIssueJobs()).toHaveLength(0);
  });

  it("REQ-NFSE-DPSID: a declaration id already used in this laboratory is found before signing: a 409 that says what to change, no number spent", async () => {
    const lab = await seedIssuingLab();
    const earlier = await seedIssuedBillingDocument(lab);
    await insertedNote(lab, earlier.id, {
      environment: "restricted_production",
      dpsSeries: 1,
      dpsNumber: 5,
      dpsId: `DPS35503082${LAB_CNPJ}00001000000000000005`,
    });
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;

    const refused = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("nfse_dps_number_taken");
    expect(refused.body.error).toContain("série 1");
    expect(refused.body.error).toContain("número 5");
    const record = await recordOf(id);
    expect(record.status).toBe("DRAFT");
    expect(record.dpsXml).toBeNull();
    const [profile] = await db.select().from(nfseFiscalProfile);
    expect(profile?.nextDpsNumber).toBe(5);
    expect(await queuedIssueJobs()).toHaveLength(0);

    await db.update(nfseFiscalProfile).set({ nextDpsNumber: 6 });
    const sent = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(sent.status).toBe(200);
    expect(sent.body.data.dpsNumber).toBe(6);
  });

  it("REQ-NFSE-RET: retention by a customer in another municipality is stopped before a declaration is numbered (rule E0031)", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    await db
      .update(serviceFiscalCode)
      .set({ issRetention: "retained_by_customer", issRateBps: 200 })
      .where(eq(serviceFiscalCode.serviceId, lab.serviceId));

    const refused = await prepare(lab, document.id);
    expect(refused.status).toBe(422);
    const blocker = refused.body.details.blockers.find(
      (entry: { code: string }) => entry.code === "retention_outside_incidence",
    );
    expect(blocker).toEqual({ code: "retention_outside_incidence" });
    expect(await db.select().from(nfseDocument)).toHaveLength(0);

    await db
      .update(customer)
      .set({
        address: {
          postalCode: "01310-100",
          street: "Avenida Paulista",
          number: "1000",
          locality: "Bela Vista",
          city: "São Paulo",
          subdivision: "BR-SP",
        },
      })
      .where(eq(customer.id, lab.customerId));
    const sameCity = await prepare(lab, document.id);
    expect(sameCity.status).toBe(201);
    expect(sameCity.body.data[0].draft.iss).toEqual({
      retention: "retained_by_customer",
      rateBps: 200,
    });
  });

  it("REQ-NFSE-PLAN: a negative line stops the issue, and so does a set of notes that does not add up to the document", async () => {
    const lab = await seedIssuingLab();
    const credit = await seedIssuedBillingDocument(lab, [
      { description: "Calibração de balança", totalCents: 45_000 },
      { description: "Abatimento", totalCents: -5_000 },
    ]);
    const negative = await blockersOf(lab, credit.id);
    expect(negative.codes).toContain("negative_lines");
    expect(negative.body.blockers[0]).toEqual({ code: "negative_lines" });
    expect((await prepare(lab, credit.id)).status).toBe(422);

    const document = await seedIssuedBillingDocument(lab);
    await db
      .update(billingDocument)
      .set({ totalCents: 44_000 })
      .where(eq(billingDocument.id, document.id));
    expect((await blockersOf(lab, document.id)).codes).toEqual([
      "total_mismatch",
    ]);
    expect((await prepare(lab, document.id)).status).toBe(422);
    expect(await db.select().from(nfseDocument)).toHaveLength(0);
  });
});

describe("closing a record held by another issuer's note", () => {
  const REASON = {
    reason:
      "A série 1 era usada também pelo emissor nacional; mudamos para a 2.",
  };

  async function heldRecord(options: { run?: boolean } = {}) {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const id: number = (await prepare(lab, document.id)).body.data[0].id;
    const confirmed = await call(lab, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirmed.status).toBe(200);
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.issue = {
      kind: "duplicate",
      messages: [{ code: "E0014", message: "DPS já existente" }],
    };
    fakes.provider.noteOfDps = nfseFixtureXml();
    if (options.run !== false) {
      const [job] = await queuedIssueJobs();
      if (!job) throw new Error("no queued job");
      await processNfseIssue(
        workerEnvForSpecs(fakes.store),
        {
          type: "NFSE_ISSUE",
          nfseDocumentId: id,
          organizationId: lab.orgId,
          userId: lab.userId,
        },
        { attempt: 1, maxAttempts: 5 },
        { providerFor: () => fakeProvider() },
      );
    }
    fakes.provider.calls = [];
    return { lab, document, id };
  }

  async function close(lab: BillingLab, id: number, body: unknown = REASON) {
    return call(lab, `/documents/${id}/close-held`, { method: "POST", body });
  }

  async function lineOf(id: number) {
    const [line] = await db
      .select()
      .from(nfseDocumentLine)
      .where(eq(nfseDocumentLine.nfseDocumentId, id));
    if (!line) throw new Error("line not found");
    return line;
  }

  it("REQ-NFSE-HELD-2: the worker marks the record with the foreign note's key, and the record says so", async () => {
    const { lab, document, id } = await heldRecord();
    const record = await recordOf(id);
    expect(record.status).toBe("SENT");
    expect(record.heldNoteAccessKey).toBe(NFSE_FIXTURE_ACCESS_KEY);
    const listed = await call(
      lab,
      `/documents?billingDocumentId=${document.id}`,
    );
    expect(listed.body.data[0]).toMatchObject({
      id,
      status: "SENT",
      heldNoteAccessKey: NFSE_FIXTURE_ACCESS_KEY,
    });
    expect(listed.body.data[0].lastError).toContain("NÃO foi emitida");
  });

  it("REQ-NFSE-HELD-3: closing asks the national system again, ends the record with the reason, frees the lines and leaves the trail", async () => {
    const { lab, document, id } = await heldRecord();
    expect((await prepare(lab, document.id)).status).toBe(422);

    const closed = await close(lab, id);
    expect(closed.status).toBe(200);
    expect(fakes.provider?.calls).toEqual(["findByDpsId", "fetchByAccessKey"]);
    expect(closed.body.data).toMatchObject({
      id,
      status: "REJECTED",
      accessKey: null,
      lastError: null,
      heldNoteAccessKey: null,
    });
    expect(closed.body.data.rejections).toHaveLength(1);
    expect(closed.body.data.rejections[0].message).toContain(
      NFSE_FIXTURE_ACCESS_KEY,
    );
    expect(closed.body.data.rejections[0].message).toContain(REASON.reason);
    expect((await lineOf(id)).releasedAt).not.toBeNull();

    const [entry] = await db
      .select()
      .from(financialAuditLog)
      .where(eq(financialAuditLog.action, "nfse.held_closed"));
    expect(entry?.performedBy).toBe(lab.userId);
    expect(entry?.entityId).toBe(String(id));
    expect(entry?.changes).toMatchObject({
      reason: REASON.reason,
      foundAccessKey: NFSE_FIXTURE_ACCESS_KEY,
      dpsId: `DPS35503082${LAB_CNPJ}00001000000000000005`,
    });

    const again = await close(lab, id);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("nfse_not_held");
    expect((await prepare(lab, document.id)).status).toBe(201);
  });

  it("REQ-NFSE-HELD-4: the reason is mandatory, and only the owner or an administrator may close", async () => {
    const { lab, id } = await heldRecord();
    const missing = await close(lab, id, {});
    expect(missing.status).toBe(400);
    const short = await close(lab, id, { reason: "curto" });
    expect(short.status).toBe(400);
    expect(fakes.provider?.calls).toEqual([]);

    const technician = await seedBillingLab("org-tech", "technician");
    loginAs({ userId: technician.userId, organizationId: technician.orgId });
    const refused = await close(technician, id);
    expect(refused.status).toBe(403);
    expect((await recordOf(id)).status).toBe("SENT");
    expect((await lineOf(id)).releasedAt).toBeNull();
  });

  it("REQ-NFSE-HELD-5: a record that is waiting for another reason cannot be closed", async () => {
    const { lab, id } = await heldRecord({ run: false });
    const refused = await close(lab, id);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("nfse_not_held");
    expect(fakes.provider?.calls).toEqual([]);
    expect((await recordOf(id)).status).toBe("SENT");
  });

  it("REQ-NFSE-HELD-6: nothing is closed when the note found is this declaration's own, when no note is found any more, or when the national system does not answer", async () => {
    const { lab, id } = await heldRecord();
    if (!fakes.provider) throw new Error("no provider");

    fakes.provider.noteOfDps = nfseXmlFor((await recordOf(id)).dpsXml ?? "");
    const ours = await close(lab, id);
    expect(ours.status).toBe(409);
    expect(ours.body.code).toBe("nfse_held_note_is_ours");
    expect(ours.body.error).toContain("Enviar de novo");

    fakes.provider.noteOfDps = null;
    const gone = await close(lab, id);
    expect(gone.status).toBe(409);
    expect(gone.body.code).toBe("nfse_held_note_gone");

    fakes.provider.noteOfDps = new NfseProviderError({
      failure: "unavailable",
      retryable: true,
      status: 503,
      message: "O sistema nacional está indisponível: HTTP 503",
    });
    const down = await close(lab, id);
    expect(down.status).toBe(503);
    expect(down.body.code).toBe("nfse_provider_unavailable");

    fakes.provider.noteOfDps = "<NFSe>not a note</NFSe>";
    const unreadable = await close(lab, id);
    expect(unreadable.status).toBe(502);

    const record = await recordOf(id);
    expect(record.status).toBe("SENT");
    expect(record.heldNoteAccessKey).toBe(NFSE_FIXTURE_ACCESS_KEY);
    expect((await lineOf(id)).releasedAt).toBeNull();
    const audit = await db
      .select()
      .from(financialAuditLog)
      .where(eq(financialAuditLog.action, "nfse.held_closed"));
    expect(audit).toHaveLength(0);
  });

  it("REQ-NFSE-LAB: another laboratory cannot close the record", async () => {
    const { id } = await heldRecord();
    const other = await seedIssuingLab("org-b");
    const refused = await close(other, id);
    expect(refused.status).toBe(404);
    expect((await recordOf(id)).status).toBe("SENT");
  });
});

describe("cancelling an authorised note", () => {
  async function authorisedNote() {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const linked = await call(lab, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        xmlBase64: Buffer.from(nfseFixtureXml(), "utf8").toString("base64"),
      },
    });
    expect(linked.status).toBe(201);
    const id: number = linked.body.data.id;
    const itemId = document.itemIds[0];
    if (itemId === undefined) throw new Error("fixture");
    await db.insert(nfseDocumentLine).values({
      organizationId: lab.orgId,
      nfseDocumentId: id,
      billingDocumentItemId: itemId,
      amountCents: 45_000,
    });
    return { lab, document, id };
  }

  const REASON = {
    reason: "issuance_error",
    text: "Valor do serviço informado errado na nota.",
  };

  it("REQ-NFSE-CANCEL: registers the signed event, cancels the record with its reason and releases the lines", async () => {
    const { lab, id } = await authorisedNote();
    const canceled = await call(lab, `/documents/${id}/cancel`, {
      method: "POST",
      body: REASON,
    });
    expect(canceled.status).toBe(200);
    expect(canceled.body.data).toMatchObject({
      id,
      status: "CANCELED",
      cancelReason: REASON.text,
    });
    expect(canceled.body.data.canceledAt).not.toBeNull();

    const eventXml = fakes.provider?.eventsReceived[0] ?? "";
    const validation = await validateAgainstXsd(eventXml, "pedRegEvento");
    expect(validation.errors).toEqual([]);
    expect(eventXml).toContain(`<chNFSe>${NFSE_FIXTURE_ACCESS_KEY}</chNFSe>`);
    expect(eventXml).toContain("<cMotivo>1</cMotivo>");
    expect(eventXml).toContain(`<CNPJAutor>${LAB_CNPJ}</CNPJAutor>`);
    expect(
      [...(fakes.store?.objects.keys() ?? [])].some((key) =>
        key.includes("evento-cancelamento"),
      ),
    ).toBe(true);

    const record = await recordOf(id);
    expect(record.cancelReasonCode).toBe("issuance_error");
    expect(record.canceledBy).toBe(lab.userId);
    const [line] = await db
      .select()
      .from(nfseDocumentLine)
      .where(eq(nfseDocumentLine.nfseDocumentId, id));
    expect(line?.releasedAt).not.toBeNull();
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_document"));
    expect(audit.map((entry) => entry.action)).toContain("nfse.canceled");

    expect(record.pdfObjectKey).toBeNull();
    const jobs = await db.select().from(appQueueJob);
    expect(
      jobs
        .filter((job) => job.type === "NFSE_DANFSE")
        .map((job) => job.payload),
    ).toContainEqual(
      expect.objectContaining({ type: "NFSE_DANFSE", nfseDocumentId: id }),
    );

    const again = await call(lab, `/documents/${id}/cancel`, {
      method: "POST",
      body: REASON,
    });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("nfse_not_cancelable");
  });

  it("REQ-NFSE-CANCEL: a refusal (the municipality's window is over) shows the system's message and changes nothing", async () => {
    const { lab, id } = await authorisedNote();
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.event = {
      kind: "rejected",
      messages: [
        {
          code: "E0822",
          message: "O prazo para o cancelamento da NFS-e expirou.",
        },
      ],
    };
    const refused = await call(lab, `/documents/${id}/cancel`, {
      method: "POST",
      body: REASON,
    });
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe("nfse_cancel_refused");
    expect(refused.body.error).toContain(
      "E0822: O prazo para o cancelamento da NFS-e expirou.",
    );
    expect((await recordOf(id)).status).toBe("AUTHORIZED");
  });

  it("REQ-NFSE-CANCEL: a request refused because an earlier one already canceled the note ends as canceled", async () => {
    const { lab, id } = await authorisedNote();
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.event = {
      kind: "rejected",
      messages: [{ code: "E0840", message: "Evento já registrado." }],
    };
    fakes.provider.events = { kind: "known", state: "canceled" };
    const canceled = await call(lab, `/documents/${id}/cancel`, {
      method: "POST",
      body: REASON,
    });
    expect(canceled.status).toBe(200);
    expect(canceled.body.data.status).toBe("CANCELED");
  });

  it("REQ-NFSE-CANCEL: the reason needs 15 to 255 characters; a lost answer is an error and changes nothing", async () => {
    const { lab, id } = await authorisedNote();
    const short = await call(lab, `/documents/${id}/cancel`, {
      method: "POST",
      body: { reason: "other", text: "curto" },
    });
    expect(short.status).toBe(400);
    expect(fakes.provider?.calls).toEqual([]);

    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.event = new NfseProviderError({
      failure: "transport",
      retryable: true,
      message: "socket hang up",
    });
    const lost = await call(lab, `/documents/${id}/cancel`, {
      method: "POST",
      body: REASON,
    });
    expect(lost.status).toBe(503);
    expect(lost.body.code).toBe("nfse_provider_unavailable");
    expect((await recordOf(id)).status).toBe("AUTHORIZED");
  });

  it("REQ-NFSE-CANCEL: a note linked by its key alone must be checked in the national system first", async () => {
    const lab = await seedIssuingLab();
    const document = await seedIssuedBillingDocument(lab);
    const linked = await call(lab, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    const refused = await call(
      lab,
      `/documents/${linked.body.data.id}/cancel`,
      { method: "POST", body: REASON },
    );
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("nfse_not_cancelable");
    expect(refused.body.error).toContain("Confira");
  });

  it("REQ-NFSE-DANFSE: the DANFSe can be asked for when the record has the note's XML, and only then", async () => {
    const { lab, id } = await authorisedNote();
    const before = (await db.select().from(appQueueJob)).length;
    const asked = await call(lab, `/documents/${id}/danfse`, {
      method: "POST",
    });
    expect(asked.status).toBe(200);
    expect(asked.body.data).toMatchObject({ id, hasXml: true, hasPdf: false });
    const jobs = await db.select().from(appQueueJob);
    expect(jobs).toHaveLength(before + 1);
    expect(jobs.at(-1)?.payload).toMatchObject({
      type: "NFSE_DANFSE",
      nfseDocumentId: id,
      organizationId: lab.orgId,
    });

    const other = await seedIssuedBillingDocument(lab);
    await db.delete(nfseDocumentLine);
    await db.delete(nfseDocument);
    const byKey = await call(lab, "/documents/link", {
      method: "POST",
      body: { billingDocumentId: other.id, accessKey: NFSE_FIXTURE_ACCESS_KEY },
    });
    const refused = await call(lab, `/documents/${byKey.body.data.id}/danfse`, {
      method: "POST",
    });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("nfse_danfse_unavailable");
  });

  it("REQ-NFSE-LAB: another laboratory can neither confirm nor cancel the record", async () => {
    const { id } = await authorisedNote();
    const other = await seedIssuingLab("org-b");
    const cancel = await call(other, `/documents/${id}/cancel`, {
      method: "POST",
      body: REASON,
    });
    expect(cancel.status).toBe(404);
    const confirm = await call(other, `/documents/${id}/confirm`, {
      method: "POST",
    });
    expect(confirm.status).toBe(404);
    expect(fakes.provider?.calls).toEqual([]);
  });
});
