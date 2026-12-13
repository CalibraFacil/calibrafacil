/**
 * nfse-import.int.spec.ts — the read-only import of an NFS-e from the national
 * system, against the real database as `calibra_app`. The provider is a fake
 * (no request leaves the process); the certificate is a real PKCS#12 sealed in
 * the wallet and opened by the route; the object store is in memory.
 *
 *   REQ-NFSE-IMPORT-1  the note of the key fills in and verifies the record
 *   REQ-NFSE-IMPORT-2  where it is looked up (environment order)
 *   REQ-NFSE-IMPORT-3  a canceled or substituted note changes the status
 *   REQ-NFSE-IMPORT-4  what the import refuses, changing nothing
 *   REQ-NFSE-IMPORT-5  provider failures are told apart
 *   REQ-NFSE-LAB       another laboratory's records are out of reach
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  financialAuditLog,
  nfseDocument,
  nfseDocumentLine,
} from "@calibra-facil/db/schema";
import {
  NfseProviderError,
  type NfseCredential,
  type NfseEventsOutcome,
  type NfseFetchOutcome,
  type NfseProvider,
} from "@calibra-facil/nfse";
import type { NfseEnvironment } from "@calibra-facil/schemas";
import { eq } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import {
  LAB_CNPJ,
  NFSE_ENV,
  NFSE_FIXTURE_ACCESS_KEY,
  PERSON_CPF,
  memoryNfseStore,
  nfseFixtureXml,
  seedIssuedBillingDocument,
  seedNfseFiscalProfile,
  seedWalletCertificate,
  setOrganizationCnpj,
} from "../../../../test/integration/nfse-fixtures";

type MemoryStore = {
  objects: Map<string, Uint8Array>;
  store: import("../nfse/storage").NfseObjectStore;
};

type FakeProvider = {
  /** What `fetchByAccessKey` answers, per environment. */
  notes: Partial<Record<NfseEnvironment, NfseFetchOutcome | Error>>;
  events: NfseEventsOutcome | Error;
  calls: Array<{ method: string; environment: NfseEnvironment }>;
  credentials: NfseCredential[];
};

const fakes = vi.hoisted(() => {
  const holder: {
    store: MemoryStore | null;
    provider: FakeProvider | null;
  } = { store: null, provider: null };
  return holder;
});

vi.mock("../nfse/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../nfse/storage")>()),
  nfseObjectStore: () => {
    if (!fakes.store) throw new Error("no store");
    return fakes.store.store;
  },
}));

vi.mock("../nfse/provider-factory", () => ({
  nfseProviderFor: (credential: NfseCredential): NfseProvider => {
    const fake = fakes.provider;
    if (!fake) throw new Error("no provider");
    fake.credentials.push(credential);
    // The import only consults: any call that changes a fiscal document fails.
    const readOnly = async (): Promise<never> => {
      throw new Error("the import must not write to the national system");
    };
    return {
      id: "fake",
      issue: readOnly,
      findByDpsId: readOnly,
      registerEvent: readOnly,
      fetchByAccessKey: async ({ environment }) => {
        fake.calls.push({ method: "fetchByAccessKey", environment });
        const answer = fake.notes[environment] ?? { kind: "not_found" };
        if (answer instanceof Error) throw answer;
        return answer;
      },
      fetchRemoteState: async ({ environment }) => {
        fake.calls.push({ method: "fetchRemoteState", environment });
        if (fake.events instanceof Error) throw fake.events;
        return fake.events;
      },
    };
  },
}));

import { financeRouter } from "./index";

async function call(
  target: BillingLab,
  path: string,
  init: { method?: string; body?: unknown } = {},
) {
  const res = await financeRouter.request(
    `/nfse${path}`,
    {
      method: init.method ?? "GET",
      headers: {
        "content-type": "application/json",
        "x-active-unit-id": String(target.unitId),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    },
    NFSE_ENV,
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function seedLab(orgId = "org-a") {
  const seeded = await seedBillingLab(orgId, "admin");
  await setOrganizationCnpj(seeded.orgId, LAB_CNPJ);
  loginAs({ userId: seeded.userId, organizationId: seeded.orgId });
  return seeded;
}

/** A laboratory with its fiscal settings and one note linked by key alone. */
async function seedLinkedNote() {
  const lab = await seedLab();
  await seedNfseFiscalProfile(lab);
  const document = await seedIssuedBillingDocument(lab);
  const linked = await call(lab, "/documents/link", {
    method: "POST",
    body: {
      billingDocumentId: document.id,
      accessKey: NFSE_FIXTURE_ACCESS_KEY,
    },
  });
  expect(linked.status).toBe(201);
  const id: number = linked.body.data.id;
  return { lab, document, id };
}

const found = (): NfseFetchOutcome => ({
  kind: "found",
  nfseXml: nfseFixtureXml(),
});

async function recordOf(id: number) {
  const [row] = await db
    .select()
    .from(nfseDocument)
    .where(eq(nfseDocument.id, id));
  if (!row) throw new Error("record not found");
  return row;
}

beforeEach(async () => {
  await truncateAll();
  // Like production: a job a request owes is a queue row, not work run here.
  vi.stubEnv("BACKGROUND_JOBS_MODE", "queue");
  fakes.store = memoryNfseStore();
  fakes.provider = {
    notes: {},
    events: { kind: "known", state: "authorized" },
    calls: [],
    credentials: [],
  };
});

describe("importing an NFS-e from the national system", () => {
  it("REQ-NFSE-IMPORT-1: the note of the key fills in the record, stores the XML and marks it verified", async () => {
    const { lab, id } = await seedLinkedNote();
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.notes.production = found();

    const imported = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(imported.status).toBe(200);
    expect(imported.body.result).toMatchObject({
      environment: "production",
      remoteState: "authorized",
    });
    expect(imported.body.result.updatedFields).toEqual(
      expect.arrayContaining([
        "environment",
        "serviceAmountCents",
        "nationalTaxCode",
        "issuedAt",
      ]),
    );
    expect(imported.body.data).toMatchObject({
      id,
      status: "AUTHORIZED",
      environment: "production",
      accessKey: NFSE_FIXTURE_ACCESS_KEY,
      serviceAmountCents: 45_000,
      hasXml: true,
    });
    expect(imported.body.data.verifiedAt).not.toBeNull();
    expect(imported.body.data.consultUrl).toContain(NFSE_FIXTURE_ACCESS_KEY);

    // The stored file is the XML the national system returned, byte for byte.
    const row = await recordOf(id);
    const stored = fakes.store?.objects.get(row.xmlObjectKey ?? "");
    expect(Buffer.from(stored ?? []).toString("utf8")).toBe(nfseFixtureXml());
    expect(row.xmlSha256).toMatch(/^[0-9a-f]{64}$/);

    // The certificate the provider got is the wallet's, opened for this call.
    expect(fakes.provider.credentials).toHaveLength(1);
    expect(fakes.provider.credentials[0]?.certificatePem).toContain(
      "BEGIN CERTIFICATE",
    );

    const audit = await db
      .select({
        action: financialAuditLog.action,
        changes: financialAuditLog.changes,
      })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_document"));
    expect(audit.map((entry) => entry.action)).toEqual([
      "nfse.linked",
      "nfse.imported",
    ]);
    expect(audit[1]?.changes).toMatchObject({
      environment: "production",
      statusFrom: "AUTHORIZED",
      statusTo: "AUTHORIZED",
    });

    // A second import of the same note changes no field.
    const again = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(again.status).toBe(200);
    expect(again.body.result.updatedFields).toEqual([]);
  });

  it("REQ-NFSE-IMPORT-2: a record without an environment is looked up in production, then in produção restrita; one that names it, only there", async () => {
    const { lab, id } = await seedLinkedNote();
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.notes.restricted_production = found();

    const imported = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(imported.status).toBe(200);
    expect(imported.body.result.environment).toBe("restricted_production");
    // A test note is not on the public consultation page.
    expect(imported.body.data.consultUrl).toBeNull();
    expect(fakes.provider.calls).toEqual([
      { method: "fetchByAccessKey", environment: "production" },
      { method: "fetchByAccessKey", environment: "restricted_production" },
      { method: "fetchRemoteState", environment: "restricted_production" },
    ]);

    fakes.provider.calls = [];
    await call(lab, `/documents/${id}/import`, { method: "POST" });
    expect(fakes.provider.calls.map((entry) => entry.environment)).toEqual([
      "restricted_production",
      "restricted_production",
    ]);
  });

  it.each([
    ["canceled", "CANCELED"],
    ["substituted", "SUBSTITUTED"],
  ] as const)(
    "REQ-NFSE-IMPORT-3: a note the national system says is %s becomes %s and releases its billing lines",
    async (state, status) => {
      const { lab, document, id } = await seedLinkedNote();
      if (!fakes.provider) throw new Error("no provider");
      const itemId = document.itemIds[0];
      if (itemId === undefined) throw new Error("no billing line");
      await db.insert(nfseDocumentLine).values({
        organizationId: lab.orgId,
        nfseDocumentId: id,
        billingDocumentItemId: itemId,
        amountCents: 45_000,
      });
      fakes.provider.notes.production = found();
      fakes.provider.events = { kind: "known", state };

      const imported = await call(lab, `/documents/${id}/import`, {
        method: "POST",
      });
      expect(imported.status).toBe(200);
      expect(imported.body.result.remoteState).toBe(state);
      expect(imported.body.data.status).toBe(status);

      const [line] = await db
        .select({ releasedAt: nfseDocumentLine.releasedAt })
        .from(nfseDocumentLine)
        .where(eq(nfseDocumentLine.nfseDocumentId, id));
      expect(line?.releasedAt).not.toBeNull();

      // Importing a final record again is a no-op on the status.
      const again = await call(lab, `/documents/${id}/import`, {
        method: "POST",
      });
      expect(again.status).toBe(200);
      expect(again.body.data.status).toBe(status);
    },
  );

  it("REQ-NFSE-IMPORT-3: events that cannot be read leave the status as it is and the note is still verified", async () => {
    const { lab, id } = await seedLinkedNote();
    if (!fakes.provider) throw new Error("no provider");
    fakes.provider.notes.production = found();
    fakes.provider.events = new NfseProviderError({
      failure: "unexpected_response",
      message: "events",
      retryable: false,
    });

    const imported = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(imported.status).toBe(200);
    expect(imported.body.result.remoteState).toBeNull();
    expect(imported.body.data.status).toBe("AUTHORIZED");
    expect(imported.body.data.verifiedAt).not.toBeNull();
  });

  it("REQ-NFSE-IMPORT-4: a key the national system does not have is a 404 and the record is untouched", async () => {
    const { lab, id } = await seedLinkedNote();
    const imported = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(imported.status).toBe(404);
    expect(imported.body.code).toBe("nfse_not_found_remote");
    const row = await recordOf(id);
    expect(row.verifiedAt).toBeNull();
    expect(row.xmlObjectKey).toBeNull();
    expect(fakes.store?.objects.size).toBe(0);
  });

  it("REQ-NFSE-IMPORT-4: an answer that is another note is refused", async () => {
    const { lab, id } = await seedLinkedNote();
    if (!fakes.provider) throw new Error("no provider");
    const otherKey = `${NFSE_FIXTURE_ACCESS_KEY.slice(0, 40)}9${NFSE_FIXTURE_ACCESS_KEY.slice(41)}`;
    fakes.provider.notes.production = {
      kind: "found",
      nfseXml: nfseFixtureXml().replaceAll(NFSE_FIXTURE_ACCESS_KEY, otherKey),
    };
    const imported = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(imported.status).toBe(422);
    expect(imported.body.code).toBe("nfse_remote_mismatch");
    expect((await recordOf(id)).verifiedAt).toBeNull();
  });

  it("REQ-NFSE-IMPORT-4: without fiscal settings, or with an e-CPF in them, nothing is asked of the national system", async () => {
    const lab = await seedLab();
    const document = await seedIssuedBillingDocument(lab);
    const linked = await call(lab, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    const id: number = linked.body.data.id;

    const noSettings = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(noSettings.status).toBe(409);
    expect(noSettings.body.code).toBe("nfse_settings_incomplete");

    const person = await seedWalletCertificate({
      ...lab,
      holderId: PERSON_CPF,
    });
    await seedNfseFiscalProfile(lab, { signingCertificateId: person.id });
    const withPerson = await call(lab, `/documents/${id}/import`, {
      method: "POST",
    });
    expect([409, 422]).toContain(withPerson.status);
    expect(["nfse_settings_incomplete", "nfse_certificate_refused"]).toContain(
      withPerson.body.code,
    );
    expect(fakes.provider?.calls).toEqual([]);
  });

  it("REQ-NFSE-IMPORT-4: a record without an access key cannot be imported", async () => {
    const lab = await seedLab();
    await seedNfseFiscalProfile(lab);
    const document = await seedIssuedBillingDocument(lab);
    const [draft] = await db
      .insert(nfseDocument)
      .values({
        organizationId: lab.orgId,
        unitId: lab.unitId,
        billingDocumentId: document.id,
        source: "issued",
        status: "DRAFT",
        createdBy: lab.userId,
      })
      .returning({ id: nfseDocument.id });
    const imported = await call(lab, `/documents/${draft?.id}/import`, {
      method: "POST",
    });
    expect(imported.status).toBe(409);
    expect(imported.body.code).toBe("nfse_not_verifiable");
  });

  it.each([
    ["credential", 422, "nfse_credential_refused"],
    ["transport", 503, "nfse_provider_unavailable"],
    ["unavailable", 503, "nfse_provider_unavailable"],
    ["unexpected_response", 502, "nfse_provider_unavailable"],
  ] as const)(
    "REQ-NFSE-IMPORT-5: a %s failure of the provider is a %i %s",
    async (failure, status, code) => {
      const { lab, id } = await seedLinkedNote();
      if (!fakes.provider) throw new Error("no provider");
      fakes.provider.notes.production = new NfseProviderError({
        failure,
        message: failure,
        retryable: failure !== "credential",
        messages: [{ code: "E9999", message: "Mensagem do sistema nacional" }],
      });
      const imported = await call(lab, `/documents/${id}/import`, {
        method: "POST",
      });
      expect(imported.status).toBe(status);
      expect(imported.body.code).toBe(code);
      if (failure !== "transport") {
        expect(imported.body.error ?? imported.body.message).toContain(
          "E9999: Mensagem do sistema nacional",
        );
      }
      expect((await recordOf(id)).verifiedAt).toBeNull();
    },
  );

  it("REQ-NFSE-LAB: another laboratory's record is not found", async () => {
    const { id } = await seedLinkedNote();
    const other = await seedLab("org-b");
    await seedNfseFiscalProfile(other);
    const imported = await call(other, `/documents/${id}/import`, {
      method: "POST",
    });
    expect(imported.status).toBe(404);
    expect(imported.body.code).toBe("nfse_document_not_found");
    expect(fakes.provider?.calls).toEqual([]);
  });
});
