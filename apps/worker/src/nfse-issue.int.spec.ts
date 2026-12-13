import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  billingDocument,
  billingDocumentItem,
  financialAuditLog,
  nfseDocument,
  nfseDocumentLine,
  nfseFiscalProfile,
  organizationSigningCertificate,
} from "@calibra-facil/db/schema";
import {
  processNfseDanfse,
  processNfseIssue,
  type Env,
} from "@calibra-facil/jobs-core";
import {
  NfseProviderError,
  buildSignedDps,
  openNfseCredential,
  type NfseCredential,
  type NfseIssueOutcome,
  type NfseProvider,
} from "@calibra-facil/nfse";
import { makeIcpFixtureCertificate } from "@calibra-facil/nfse/testing";
import {
  generateMasterKey,
  parsePkcs12,
  sealSigningCredential,
  signingKeyringFromEnv,
} from "@calibra-facil/signing";
import { makeFixtureCa } from "@calibra-facil/signing/testing";
import { db, truncateAll } from "../test/integration/db";
import { createFakeBucket, makeTestEnv } from "../test/integration/env";
import { seedCustomer, seedOrg } from "../test/integration/seed";
import { withStatusRepair } from "../test/integration/state-fixtures";

/**
 * Real-DB integration tier for the NFSE_ISSUE handler: the records, the
 * status guard, the per-line unique index and the wallet credential are real;
 * the handler runs as `calibra_app`. The issuing service is a small simulator
 * of the one behaviour the guarantee rests on: it keeps at most one note per
 * DPS identity and answers a repeated DPS with E0014.
 *
 *   REQ-NFSE-ISSUE-1  an accepted DPS becomes an authorised note
 *   REQ-NFSE-IDEM-1   a redelivery after the note was settled sends nothing
 *   REQ-NFSE-IDEM-2   a transmission whose answer was lost is retried with the
 *                     same DPS and ends in ONE note
 *   REQ-NFSE-IDEM-3   two workers with the same message produce one note
 *   REQ-NFSE-IDEM-4   only a refusal by rule frees the billing lines
 *   REQ-NFSE-ERR      each failure of the service is mapped to what happens next
 *   REQ-NFSE-LAB      a message cannot reach another laboratory's record
 *   REQ-NFSE-DANFSE   the DANFSe is drawn from the stored XML, and never
 *                     decides whether a note is authorised
 */

const SIGNING_KEY = generateMasterKey();
const P12_PASSWORD = "nfse-worker-fixture";
const LAB_CNPJ = "11222333000181";
const ACCESS_KEY = "3550308221122233300018100000000000122612000015A7K3";
/** The DPS identity the fixture note names: series 1, number 5. */
const DPS_ID = "DPS355030821122233300018100001000000000000005";

const NOTE_XML = readFileSync(
  new URL(
    "../../../packages/nfse/fixtures/nfse-authorized.xml",
    import.meta.url,
  ),
  "utf8",
);

const ca = makeFixtureCa();
const signer = makeIcpFixtureCertificate(ca, {
  password: P12_PASSWORD,
  cnpj: LAB_CNPJ,
});
const credential = openNfseCredential(signer.p12, P12_PASSWORD);

function signedDps() {
  return buildSignedDps(
    {
      environment: "restricted_production",
      issuedAt: new Date("2026-12-10T17:32:00.000Z"),
      series: 1,
      number: 5,
      competenceDate: "2026-12-09",
      provider: {
        cnpj: LAB_CNPJ,
        municipalityCode: "3550308",
        municipalRegistration: "123456",
        simplesOption: "me_epp",
        simplesTaxRegime: "all_inside_simples",
        specialTaxRegime: "none",
        phone: null,
        email: null,
      },
      customer: {
        taxId: "45997418000153",
        name: "Cliente Fixture SA",
        address: null,
        email: null,
      },
      service: {
        placeMunicipalityCode: "3550308",
        nationalTaxCode: "170901",
        municipalTaxCode: null,
        nbsCode: null,
        description: "Calibração de balança",
      },
      amounts: { serviceCents: 45_000, unconditionalDiscountCents: 0 },
      iss: { retention: "not_retained", rateBps: null },
      approximateTaxBps: null,
    },
    credential,
  );
}

type Behaviour =
  /** Accepts the DPS and answers the note. */
  | "accept"
  /** Accepts the DPS, creates the note, and the answer is lost on the way. */
  | "accept_then_drop"
  /** Accepts the DPS and answers something this client cannot read. */
  | "accept_then_garble"
  | "reject"
  | "unavailable"
  | "timeout_before_arrival"
  | "unreadable"
  | "refuse_certificate";

/** The national system, reduced to: one note per DPS identity. */
function simulator(script: Behaviour[]) {
  const notes = new Map<string, string>();
  const received: string[] = [];
  const calls: string[] = [];
  const credentials: NfseCredential[] = [];

  const dpsIdOf = (dpsXml: string) =>
    /<infDPS[^>]* Id="([^"]+)"/.exec(dpsXml)?.[1] ?? "";

  const provider: NfseProvider = {
    id: "simulator",
    async issue({ dpsXml }): Promise<NfseIssueOutcome> {
      calls.push("issue");
      received.push(dpsXml);
      const id = dpsIdOf(dpsXml);
      // Rule E0014: the identity already produced a note.
      if (notes.has(id)) {
        return {
          kind: "duplicate",
          messages: [{ code: "E0014", message: "DPS já existente" }],
        };
      }
      const behaviour = script.shift() ?? "accept";
      switch (behaviour) {
        case "accept":
          notes.set(id, NOTE_XML);
          return { kind: "authorized", nfseXml: NOTE_XML };
        case "accept_then_drop":
          notes.set(id, NOTE_XML);
          throw new NfseProviderError({
            failure: "transport",
            retryable: true,
            message: "socket hang up",
          });
        case "accept_then_garble":
          notes.set(id, NOTE_XML);
          throw new NfseProviderError({
            failure: "unexpected_response",
            retryable: false,
            message: "Resposta inesperada: HTTP 200",
          });
        case "reject":
          return {
            kind: "rejected",
            messages: [
              {
                code: "E0188",
                message: "CNPJ do tomador informado na DPS é inválido.",
              },
            ],
          };
        case "unavailable":
          throw new NfseProviderError({
            failure: "unavailable",
            retryable: true,
            status: 503,
            message: "O sistema nacional está indisponível: HTTP 503",
          });
        case "timeout_before_arrival":
          throw new NfseProviderError({
            failure: "transport",
            retryable: true,
            message: "No answer in 30000 ms",
          });
        case "unreadable":
          throw new NfseProviderError({
            failure: "unexpected_response",
            retryable: false,
            message: "Resposta inesperada: HTTP 400",
          });
        case "refuse_certificate":
          throw new NfseProviderError({
            failure: "credential",
            retryable: false,
            status: 403,
            message: "O sistema nacional recusou o certificado: HTTP 403",
          });
      }
    },
    async findByDpsId({ dpsId }) {
      calls.push("findByDpsId");
      return notes.has(dpsId)
        ? { kind: "found", accessKey: ACCESS_KEY }
        : { kind: "not_found" };
    },
    async fetchByAccessKey() {
      calls.push("fetchByAccessKey");
      const [xml] = [...notes.values()];
      return xml ? { kind: "found", nfseXml: xml } : { kind: "not_found" };
    },
    async fetchRemoteState() {
      return { kind: "known", state: "authorized" };
    },
    async registerEvent() {
      throw new Error("the issue job registers no event");
    },
  };

  return {
    notes,
    received,
    calls,
    credentials,
    deps: {
      providerFor(opened: NfseCredential) {
        credentials.push(opened);
        return provider;
      },
    },
  };
}

type Seeded = {
  orgId: string;
  userId: string;
  unitId: number;
  recordId: number;
  itemId: number;
  dpsXml: string;
  env: Env;
};

async function seedSentRecord(
  options: {
    orgId?: string;
    withCertificate?: boolean;
    certificateActive?: boolean;
  } = {},
): Promise<Seeded> {
  const org = await seedOrg({ orgId: options.orgId ?? "org-N" });
  const customerId = await seedCustomer({
    labOrganizationId: org.orgId,
    name: "Cliente Fixture SA",
    taxId: "45997418000153",
  });
  const env = makeTestEnv({
    SIGNING_MASTER_KEY: SIGNING_KEY,
    CERTIFICATES_BUCKET: createFakeBucket(),
  });

  let certificateId: number | null = null;
  if (options.withCertificate !== false) {
    const info = parsePkcs12(signer.p12, P12_PASSWORD);
    const keyring = signingKeyringFromEnv({ SIGNING_MASTER_KEY: SIGNING_KEY });
    if (!keyring) throw new Error("no keyring");
    const sealed = sealSigningCredential(
      { p12: signer.p12, password: P12_PASSWORD },
      {
        organizationId: org.orgId,
        unitId: org.unitId,
        serialNumber: info.serialNumber,
      },
      keyring,
    );
    const [certificate] = await db
      .insert(organizationSigningCertificate)
      .values({
        organizationId: org.orgId,
        unitId: org.unitId,
        name: "e-CNPJ do laboratório",
        serialNumber: info.serialNumber,
        issuerCn: info.issuerCn,
        subjectCn: info.subjectCn,
        subjectCpfCnpj: info.subjectCpfCnpj,
        validFrom: info.validFrom,
        validUntil: info.validUntil,
        encryptedP12: sealed.encryptedP12,
        encryptedPassword: sealed.encryptedPassword,
        passwordIv: sealed.passwordIv,
        kekId: sealed.kekId,
        custodyFormatVersion: sealed.formatVersion,
        isActive: options.certificateActive ?? true,
        isDefault: false,
        createdBy: org.userId,
      })
      .returning({ id: organizationSigningCertificate.id });
    certificateId = certificate?.id ?? null;
  }

  await db.insert(nfseFiscalProfile).values({
    organizationId: org.orgId,
    unitId: org.unitId,
    municipalRegistration: "123456",
    municipalityCode: "3550308",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    specialTaxRegime: "none",
    signingCertificateId: certificateId,
    environment: "restricted_production",
    dpsSeries: 1,
    nextDpsNumber: 6,
    createdBy: org.userId,
    updatedBy: org.userId,
  });

  const [document] = await withStatusRepair((tx) =>
    tx
      .insert(billingDocument)
      .values({
        organizationId: org.orgId,
        unitId: org.unitId,
        customerId,
        status: "ISSUED",
        documentNumber: `FAT-${org.orgId}`,
        issueDate: new Date("2026-12-09T00:00:00.000Z"),
        dueDate: new Date("2026-12-31T00:00:00.000Z"),
        currency: "BRL",
        subtotalCents: 45_000,
        discountCents: 0,
        totalCents: 45_000,
        createdBy: org.userId,
        updatedBy: org.userId,
      })
      .returning({ id: billingDocument.id }),
  );
  if (!document) throw new Error("billing document insert failed");
  const [item] = await db
    .insert(billingDocumentItem)
    .values({
      organizationId: org.orgId,
      documentId: document.id,
      description: "Calibração de balança",
      quantity: 1,
      unitPriceCents: 45_000,
      totalCents: 45_000,
      sortOrder: 0,
    })
    .returning({ id: billingDocumentItem.id });
  if (!item) throw new Error("billing item insert failed");

  const dps = signedDps();
  expect(dps.dpsId).toBe(DPS_ID);
  const [record] = await withStatusRepair((tx) =>
    tx
      .insert(nfseDocument)
      .values({
        organizationId: org.orgId,
        unitId: org.unitId,
        billingDocumentId: document.id,
        source: "issued",
        status: "SENT",
        environment: "restricted_production",
        dpsSeries: 1,
        dpsNumber: 5,
        dpsId: dps.dpsId,
        dpsXml: dps.xml,
        serviceAmountCents: 45_000,
        netAmountCents: 45_000,
        sentBy: org.userId,
        sentAt: new Date("2026-12-10T17:32:00.000Z"),
        createdBy: org.userId,
      })
      .returning({ id: nfseDocument.id }),
  );
  if (!record) throw new Error("nfse record insert failed");
  await db.insert(nfseDocumentLine).values({
    organizationId: org.orgId,
    nfseDocumentId: record.id,
    billingDocumentItemId: item.id,
    amountCents: 45_000,
  });

  return {
    ...org,
    recordId: record.id,
    itemId: item.id,
    dpsXml: dps.xml,
    env,
  };
}

function messageOf(seeded: Seeded) {
  return {
    type: "NFSE_ISSUE" as const,
    nfseDocumentId: seeded.recordId,
    organizationId: seeded.orgId,
    userId: seeded.userId,
  };
}

async function recordOf(id: number) {
  const [row] = await db
    .select()
    .from(nfseDocument)
    .where(eq(nfseDocument.id, id));
  if (!row) throw new Error("record not found");
  return row;
}

async function lineOf(recordId: number) {
  const [row] = await db
    .select()
    .from(nfseDocumentLine)
    .where(eq(nfseDocumentLine.nfseDocumentId, recordId));
  if (!row) throw new Error("line not found");
  return row;
}

async function auditActions() {
  const rows = await db
    .select({ action: financialAuditLog.action })
    .from(financialAuditLog)
    .where(eq(financialAuditLog.entityType, "nfse_document"));
  return rows.map((row) => row.action);
}

const FIRST_OF_FIVE = { attempt: 1, maxAttempts: 5 };

const GOTENBERG_URL = "http://gotenberg.test";
const FAKE_PDF = new Uint8Array([37, 80, 68, 70, 45, 49]);

/** Gotenberg, stubbed: records the HTML of each page it was asked to print. */
function stubGotenberg(options: { down?: boolean } = {}) {
  const pages: string[] = [];
  const realFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : String(input);
    if (!url.startsWith(GOTENBERG_URL)) return realFetch(input, init);
    if (options.down) return new Response("unavailable", { status: 503 });
    const form = init?.body;
    if (form instanceof FormData) {
      for (const value of form.values()) {
        if (typeof value !== "string") pages.push(await value.text());
      }
    }
    return new Response(FAKE_PDF, { status: 200 });
  });
  return pages;
}

beforeEach(async () => {
  await truncateAll();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("transmitting a confirmed NFS-e declaration", () => {
  it("REQ-NFSE-ISSUE-1: an accepted DPS becomes an authorised note, stored and verified", async () => {
    const seeded = await seedSentRecord();
    const national = simulator(["accept"]);

    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      FIRST_OF_FIVE,
      national.deps,
    );

    const record = await recordOf(seeded.recordId);
    expect(record).toMatchObject({
      status: "AUTHORIZED",
      accessKey: ACCESS_KEY,
      nfseNumber: "12",
      sendAttempts: 1,
      lastError: null,
      serviceAmountCents: 45_000,
    });
    expect(record.verifiedAt).not.toBeNull();
    expect(record.issuedAt).not.toBeNull();
    expect(record.xmlSha256).toMatch(/^[0-9a-f]{64}$/);

    // What was transmitted is the stored document, byte for byte, over the
    // wallet's certificate.
    expect(national.received).toEqual([seeded.dpsXml]);
    expect(national.credentials[0]?.certificatePem).toBe(
      credential.certificatePem,
    );

    // The fiscal XML is in the documents bucket under the note's key.
    const stored = await seeded.env.CERTIFICATES_BUCKET.get(
      record.xmlObjectKey ?? "",
    );
    const storedBytes = new Uint8Array(
      (await stored?.arrayBuffer()) ?? new ArrayBuffer(0),
    );
    expect(Buffer.from(storedBytes).toString("utf8")).toBe(NOTE_XML);

    // The note stands for its billing line.
    expect((await lineOf(seeded.recordId)).releasedAt).toBeNull();
    expect(await auditActions()).toEqual(["nfse.authorized"]);
  });

  it("REQ-NFSE-IDEM-1: a redelivery after the note was settled sends nothing", async () => {
    const seeded = await seedSentRecord();
    const national = simulator(["accept"]);
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      FIRST_OF_FIVE,
      national.deps,
    );
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      { attempt: 2, maxAttempts: 5 },
      national.deps,
    );
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      undefined,
      national.deps,
    );

    expect(national.calls).toEqual(["issue"]);
    expect(national.notes.size).toBe(1);
    expect((await recordOf(seeded.recordId)).sendAttempts).toBe(1);
    expect(await auditActions()).toEqual(["nfse.authorized"]);
  });

  it("REQ-NFSE-IDEM-2: an answer lost on the way is retried with the SAME DPS and ends in one note", async () => {
    const seeded = await seedSentRecord();
    const national = simulator(["accept_then_drop"]);

    // First delivery: the national system created the note, the answer never
    // arrived. Nothing is known here, so the queue is asked to try again.
    await expect(
      processNfseIssue(
        seeded.env,
        messageOf(seeded),
        FIRST_OF_FIVE,
        national.deps,
      ),
    ).rejects.toBeInstanceOf(NfseProviderError);
    let record = await recordOf(seeded.recordId);
    expect(record.status).toBe("SENT");
    expect(record.lastError).toContain("socket hang up");
    expect((await lineOf(seeded.recordId)).releasedAt).toBeNull();

    // Second delivery: the same bytes; the system answers E0014 and the note
    // is found by the DPS identity.
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      { attempt: 2, maxAttempts: 5 },
      national.deps,
    );
    record = await recordOf(seeded.recordId);
    expect(record).toMatchObject({
      status: "AUTHORIZED",
      accessKey: ACCESS_KEY,
      sendAttempts: 2,
      lastError: null,
    });
    expect(national.received).toEqual([seeded.dpsXml, seeded.dpsXml]);
    expect(national.calls).toEqual([
      "issue",
      "issue",
      "findByDpsId",
      "fetchByAccessKey",
    ]);
    // One declaration identity, one note.
    expect([...national.notes.keys()]).toEqual([DPS_ID]);
    expect(
      await db
        .select({ id: nfseDocument.id })
        .from(nfseDocument)
        .where(eq(nfseDocument.accessKey, ACCESS_KEY)),
    ).toHaveLength(1);
  });

  it("REQ-NFSE-IDEM-2: an answer that arrived unreadable is resolved by the DPS identity, not by sending again", async () => {
    const seeded = await seedSentRecord();
    const national = simulator(["accept_then_garble"]);
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      FIRST_OF_FIVE,
      national.deps,
    );
    expect((await recordOf(seeded.recordId)).status).toBe("AUTHORIZED");
    expect(national.calls).toEqual([
      "issue",
      "findByDpsId",
      "fetchByAccessKey",
    ]);
    expect(national.notes.size).toBe(1);
  });

  it("REQ-NFSE-IDEM-3: two workers holding the same message produce one note and one audit entry", async () => {
    const seeded = await seedSentRecord();
    const national = simulator(["accept"]);
    await Promise.all([
      processNfseIssue(
        seeded.env,
        messageOf(seeded),
        FIRST_OF_FIVE,
        national.deps,
      ),
      processNfseIssue(
        seeded.env,
        messageOf(seeded),
        FIRST_OF_FIVE,
        national.deps,
      ),
    ]);
    expect(national.notes.size).toBe(1);
    expect((await recordOf(seeded.recordId)).status).toBe("AUTHORIZED");
    expect(await auditActions()).toEqual(["nfse.authorized"]);
  });

  it("REQ-NFSE-IDEM-4: a refusal by rule ends the record, shows the system's message and frees the billing line", async () => {
    const seeded = await seedSentRecord();
    const national = simulator(["reject"]);
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      FIRST_OF_FIVE,
      national.deps,
    );

    const record = await recordOf(seeded.recordId);
    expect(record.status).toBe("REJECTED");
    expect(record.rejections).toEqual([
      {
        code: "E0188",
        message: "CNPJ do tomador informado na DPS é inválido.",
      },
    ]);
    expect(record.accessKey).toBeNull();
    expect((await lineOf(seeded.recordId)).releasedAt).not.toBeNull();
    expect(await auditActions()).toEqual(["nfse.rejected"]);
    expect(national.notes.size).toBe(0);

    // The line can now be covered by a new declaration.
    const [next] = await withStatusRepair((tx) =>
      tx
        .insert(nfseDocument)
        .values({
          organizationId: seeded.orgId,
          unitId: seeded.unitId,
          billingDocumentId: record.billingDocumentId,
          source: "issued",
          status: "DRAFT",
          createdBy: seeded.userId,
        })
        .returning({ id: nfseDocument.id }),
    );
    if (!next) throw new Error("no record");
    await db.insert(nfseDocumentLine).values({
      organizationId: seeded.orgId,
      nfseDocumentId: next.id,
      billingDocumentItemId: seeded.itemId,
      amountCents: 45_000,
    });

    // A late redelivery of the refused declaration does nothing.
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      undefined,
      national.deps,
    );
    expect(national.calls).toEqual(["issue"]);
  });

  it.each([
    ["unavailable", true],
    ["timeout_before_arrival", true],
    ["unreadable", false],
    ["refuse_certificate", false],
  ] as const)(
    "REQ-NFSE-ERR: a %s failure leaves the record waiting with its line held (retried by the queue: %s)",
    async (behaviour, retried) => {
      const seeded = await seedSentRecord();
      const national = simulator([behaviour]);
      const run = processNfseIssue(
        seeded.env,
        messageOf(seeded),
        FIRST_OF_FIVE,
        national.deps,
      );
      if (retried) await expect(run).rejects.toBeInstanceOf(NfseProviderError);
      else await run;

      const record = await recordOf(seeded.recordId);
      expect(record.status).toBe("SENT");
      expect(record.lastError).not.toBeNull();
      expect(record.accessKey).toBeNull();
      // Nothing but a refusal by rule frees the line: a second declaration
      // for it cannot be prepared while this one is unresolved.
      expect((await lineOf(seeded.recordId)).releasedAt).toBeNull();
      await expect(
        db.insert(nfseDocumentLine).values({
          organizationId: seeded.orgId,
          nfseDocumentId: seeded.recordId,
          billingDocumentItemId: seeded.itemId,
          amountCents: 45_000,
        }),
      ).rejects.toThrow();
      expect(await auditActions()).toEqual([]);
    },
  );

  it("REQ-NFSE-ERR: on the queue's last delivery a transient failure stops quietly and says how to send again", async () => {
    const seeded = await seedSentRecord();
    const national = simulator(["unavailable", "accept"]);
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      { attempt: 5, maxAttempts: 5 },
      national.deps,
    );
    let record = await recordOf(seeded.recordId);
    expect(record.status).toBe("SENT");
    expect(record.lastError).toContain("Reenviar");

    // The person presses "Reenviar": the same declaration goes out again.
    await processNfseIssue(
      seeded.env,
      messageOf(seeded),
      FIRST_OF_FIVE,
      national.deps,
    );
    record = await recordOf(seeded.recordId);
    expect(record.status).toBe("AUTHORIZED");
    expect(national.received).toEqual([seeded.dpsXml, seeded.dpsXml]);
    expect(national.notes.size).toBe(1);
  });

  it("REQ-NFSE-ERR: without a usable certificate nothing is transmitted and the record says why", async () => {
    const missing = await seedSentRecord({ withCertificate: false });
    const national = simulator([]);
    await processNfseIssue(
      missing.env,
      messageOf(missing),
      FIRST_OF_FIVE,
      national.deps,
    );
    expect((await recordOf(missing.recordId)).lastError).toContain(
      "certificado",
    );

    await truncateAll();
    const inactive = await seedSentRecord({ certificateActive: false });
    await processNfseIssue(
      inactive.env,
      messageOf(inactive),
      FIRST_OF_FIVE,
      national.deps,
    );
    expect((await recordOf(inactive.recordId)).lastError).toContain(
      "desativado",
    );

    // The custody key is missing on this server.
    await truncateAll();
    const noKey = await seedSentRecord();
    await processNfseIssue(
      { ...noKey.env, SIGNING_MASTER_KEY: undefined },
      messageOf(noKey),
      FIRST_OF_FIVE,
      national.deps,
    );
    expect((await recordOf(noKey.recordId)).lastError).toContain(
      "SIGNING_MASTER_KEY",
    );
    expect(national.calls).toEqual([]);
  });

  it("REQ-NFSE-LAB: a message naming another laboratory does not reach the record", async () => {
    const seeded = await seedSentRecord();
    const other = await seedOrg({ orgId: "org-other" });
    const national = simulator(["accept"]);
    await processNfseIssue(
      seeded.env,
      { ...messageOf(seeded), organizationId: other.orgId },
      FIRST_OF_FIVE,
      national.deps,
    );
    expect(national.calls).toEqual([]);
    expect((await recordOf(seeded.recordId)).status).toBe("SENT");
  });

  it("REQ-NFSE-DANFSE: the DANFSe is drawn right after the authorisation and kept beside the XML", async () => {
    const seeded = await seedSentRecord();
    const env = { ...seeded.env, GOTENBERG_URL };
    const pages = stubGotenberg();
    const national = simulator(["accept"]);
    await processNfseIssue(
      env,
      messageOf(seeded),
      FIRST_OF_FIVE,
      national.deps,
    );

    const record = await recordOf(seeded.recordId);
    expect(record.status).toBe("AUTHORIZED");
    expect(record.pdfObjectKey).toContain(`danfse-${ACCESS_KEY}.pdf`);
    const stored = await env.CERTIFICATES_BUCKET.get(record.pdfObjectKey ?? "");
    expect(
      new Uint8Array((await stored?.arrayBuffer()) ?? new ArrayBuffer(0)),
    ).toEqual(FAKE_PDF);
    // The page printed is the note's: its key, its test mark, no watermark.
    expect(pages).toHaveLength(1);
    expect(pages[0]).toContain(ACCESS_KEY);
    expect(pages[0]).toContain("NFS-e SEM VALIDADE JURÍDICA");
    expect(pages[0]).not.toContain("CANCELADA");
  });

  it("REQ-NFSE-DANFSE: a renderer that is down does not undo an authorisation; the DANFSe is drawn later, with the watermark of a canceled note", async () => {
    const seeded = await seedSentRecord();
    const env = { ...seeded.env, GOTENBERG_URL };
    stubGotenberg({ down: true });
    const national = simulator(["accept"]);
    await processNfseIssue(
      env,
      messageOf(seeded),
      FIRST_OF_FIVE,
      national.deps,
    );
    let record = await recordOf(seeded.recordId);
    expect(record.status).toBe("AUTHORIZED");
    expect(record.xmlObjectKey).not.toBeNull();
    expect(record.pdfObjectKey).toBeNull();

    // The renderer is back; meanwhile the note was canceled.
    vi.restoreAllMocks();
    const pages = stubGotenberg();
    await db
      .update(nfseDocument)
      .set({ status: "CANCELED", canceledAt: new Date() })
      .where(eq(nfseDocument.id, seeded.recordId));
    await processNfseDanfse(env, {
      type: "NFSE_DANFSE",
      nfseDocumentId: seeded.recordId,
      organizationId: seeded.orgId,
      userId: seeded.userId,
    });
    record = await recordOf(seeded.recordId);
    expect(record.pdfObjectKey).toContain(`danfse-${ACCESS_KEY}.pdf`);
    expect(pages[0]).toContain("<span>CANCELADA</span>");

    // A record without an authorised XML has no DANFSe to draw.
    const draft = await seedSentRecord({ orgId: "org-draft" });
    await processNfseDanfse(env, {
      type: "NFSE_DANFSE",
      nfseDocumentId: draft.recordId,
      organizationId: draft.orgId,
      userId: draft.userId,
    });
    expect((await recordOf(draft.recordId)).pdfObjectKey).toBeNull();
    expect(pages).toHaveLength(1);
  });
});
