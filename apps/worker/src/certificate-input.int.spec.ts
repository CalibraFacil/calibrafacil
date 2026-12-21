import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "pg";
import { and, eq, sql } from "drizzle-orm";
import {
  canonicalJson,
  certificateContentRulesFor,
  certificateInputSha256,
  isCertificateInput,
} from "@calibra-facil/certificate-data";
import {
  freezeCertificateInput,
  prefetchCertificateImages,
} from "@calibra-facil/jobs-core/certificate-input";
import { appendJobEvent } from "@calibra-facil/db/job-events";
import {
  authorizedSignatory,
  calibrationJob,
  certificateInput,
  customer,
  organization,
  organizationUnit,
  partyIdentifier,
  serviceOrderCertificateLink,
  user,
} from "@calibra-facil/db/schema";
import {
  buildOrganizationLogoUrl,
  organizationLogoKey,
} from "@calibra-facil/shared/storage-keys";
import type { Env } from "@calibra-facil/jobs-core";
import { createHash } from "node:crypto";
import { db, truncateAll } from "../test/integration/db";
import { makeTestEnv } from "../test/integration/env";
import { seedOrg, setLabAccreditation } from "../test/integration/seed";
import { setJobStatus } from "../test/integration/job-fixtures";
import { seedIssuableJob } from "../test/integration/seed-certificate";
import { seedServiceOrder } from "../test/integration/seed-service-order";
import {
  buildCertificateLayoutData,
  buildCheckedCertificateLayoutData,
} from "@calibra-facil/jobs-core/certificate/layout-data";
import { utcTimestampTypes } from "@calibra-facil/jobs-core";
import { fetchCertificateJobData } from "@calibra-facil/jobs-core/certificate/fetch-job-data";
import { isRecord } from "@calibra-facil/shared/record";
import { CERTIFICATE_LAYOUT_VERSION } from "@calibra-facil/certificate-data";
import { resolveAccreditationScheme } from "@calibra-facil/shared/accreditation";

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn(async () => undefined),
}));

import { processBackgroundJob } from "@calibra-facil/jobs-core";
import { withStatusRepair } from "../test/integration/state-fixtures";

const GOTENBERG_URL = "http://gotenberg.test";
const FAKE_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
const USER_ID = "user-org-1";
const LOGO_KEY = organizationLogoKey({
  org: { id: "org-1", slug: "org-1" },
  timestamp: 1_760_000_000_000,
  uniqueId: "logo-1",
}).key;
const LOGO_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

function dataUrl(bytes: Uint8Array) {
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

async function readTestImage(key: string): Promise<Uint8Array | null> {
  if (key === LOGO_KEY) return LOGO_BYTES;
  return null;
}

function stubGotenberg(rendered: string[]) {
  const realFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : String(input);
    if (!url.startsWith(GOTENBERG_URL)) return realFetch(input, init);
    const body = init?.body;
    if (body instanceof FormData) {
      for (const entry of body.getAll("files")) {
        if (entry instanceof File && entry.name === "index.html") {
          rendered.push(await entry.text());
        }
      }
    }
    return new Response(FAKE_PDF_BYTES, { status: 200 });
  });
}

function makeEnv(): Env {
  return { ...makeTestEnv(), GOTENBERG_URL };
}

function toRows(result: unknown): unknown[] {
  if (result && typeof result === "object" && "rows" in result) {
    const inner = Reflect.get(result, "rows");
    return Array.isArray(inner) ? inner : [];
  }
  return Array.isArray(result) ? result : [];
}

function field(row: unknown, key: string): unknown {
  return row && typeof row === "object" && key in row
    ? Reflect.get(row, key)
    : undefined;
}

async function jobStatus(jobId: number) {
  const result = await db.execute(
    sql`SELECT status FROM calibration_job WHERE id = ${jobId}`,
  );
  return String(field(toRows(result)[0], "status"));
}

async function snapshots(jobId: number) {
  const result = await db.execute(
    sql`SELECT id, render_metadata, input_data_snapshot
        FROM issued_certificate_snapshot WHERE job_id = ${jobId} ORDER BY id`,
  );
  return toRows(result).map((row) => ({
    id: Number(field(row, "id")),
    renderMetadata: field(row, "render_metadata"),
    inputDataSnapshot: field(row, "input_data_snapshot"),
  }));
}

async function seedApprovedJob(
  options: {
    freeze?: boolean;
    status?: Parameters<typeof seedIssuableJob>[0]["status"];
  } = {},
) {
  const freeze = options.freeze ?? true;
  const org = await seedOrg({ orgId: "org-1", userId: USER_ID });
  const job = await seedIssuableJob({
    organizationId: org.orgId,
    unitId: org.unitId,
    userId: org.userId,
    customerName: "Cliente Aprovado SA",
  });
  await db
    .update(organization)
    .set({
      name: "Laboratório Aprovado",
      city: "Curitiba",
      subdivision: "BR-PR",
      technicalManagerTitle: "Gerente Técnica Original",
    })
    .where(eq(organization.id, org.orgId));
  await seedLabCnpj(org.orgId);
  await setLabAccreditation(org.orgId, {
    number: "0123",
    bodyCode: "cgcre",
    bodyName: "Cgcre",
    active: true,
    validFrom: new Date("2025-01-01T00:00:00.000Z"),
    validUntil: new Date("2026-02-01T00:00:00.000Z"),
  });
  await db.execute(
    sql`UPDATE calibration_job
        SET method_snapshot = jsonb_set(method_snapshot, '{accreditedScope}', 'true'),
            -- Q42: the seal rests on the scope verdict frozen at approval
            scope_compliance_status = 'PASS',
            scope_compliance_findings = '[]'::jsonb
        WHERE id = ${job.jobId}`,
  );
  await db
    .update(user)
    .set({ name: "Ana Aprovadora" })
    .where(eq(user.id, USER_ID));
  await withStatusRepair((tx) =>
    tx.insert(authorizedSignatory).values({
      organizationId: org.orgId,
      userId: USER_ID,
      assetTypeId: null,
      title: "Signatária Autorizada Original",
      authorizedBy: USER_ID,
    }),
  );
  if (freeze) await freezeJob(job.jobId, org.orgId);
  if (options.status) await setJobStatus(job.jobId, options.status);
  return { org, job };
}

async function seedLabCnpj(organizationId: string) {
  await db.insert(partyIdentifier).values({
    organizationId,
    ownerKind: "organization",
    scheme: "BR_CNPJ",
    value: "12345678000199",
    display: "12.345.678/0001-99",
    issuingCountry: "BR",
    isPrimary: true,
    validationState: "checksum_warning",
  });
}

async function freezeJob(jobId: number, organizationId: string) {
  const [row] = await db
    .select()
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.id, jobId),
        eq(calibrationJob.organizationId, organizationId),
      ),
    );
  if (!row) throw new Error("job not seeded");
  const images = await prefetchCertificateImages(
    db,
    { organizationId },
    readTestImage,
  );
  const frozen = await db.transaction((tx) =>
    freezeCertificateInput(tx, row, images, {}, () => null),
  );
  await recordApproval(jobId, organizationId, frozen.sha256);
  return frozen;
}

async function recordApproval(
  jobId: number,
  organizationId: string,
  certificateInputSha256: string | null,
) {
  await appendJobEvent(db, {
    action: "approve",
    organizationId,
    jobId,
    actor: { kind: "user", userId: USER_ID },
    changes: {
      status: { old: "REVIEW", new: "GENERATING_PDF" },
      ...(certificateInputSha256 ? { certificateInputSha256 } : {}),
    },
    ipAddress: null,
    reason: null,
  });
}

async function changeEverythingAfterApproval(
  organizationId: string,
  customerId: number,
) {
  await db
    .update(organization)
    .set({
      name: "Laboratório Renomeado",
      technicalManagerTitle: "Gerente Técnica Nova",
      city: "Florianópolis",
    })
    .where(eq(organization.id, organizationId));
  await setLabAccreditation(organizationId, { active: false });
  await db
    .update(user)
    .set({ name: "Bruno Substituto" })
    .where(eq(user.id, USER_ID));
  await db
    .update(authorizedSignatory)
    .set({ title: "Título Novo do Signatário" })
    .where(eq(authorizedSignatory.organizationId, organizationId));
  await db
    .update(customer)
    .set({ name: "Cliente Renomeado Ltda" })
    .where(
      and(
        eq(customer.id, customerId),
        eq(customer.labOrganizationId, organizationId),
      ),
    );
}

beforeEach(async () => {
  await truncateAll();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("REQ-CIN-2: the worker renders from the frozen certificate input", () => {
  it("REQ-CIN-2 [HIGH RISK] renders what was approved even though the lab, signatory and customer changed after the approval", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    const { org, job } = await seedApprovedJob();
    await changeEverythingAfterApproval(org.orgId, job.customerId);

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });

    expect(await jobStatus(job.jobId)).toBe("APPROVED");
    expect(rendered).toHaveLength(1);
    const html = rendered[0] ?? "";
    expect(html).toContain("Laboratório Aprovado");
    expect(html).toContain("Cliente Aprovado SA");
    expect(html).toContain("Ana Aprovadora");
    expect(html).toContain("Signatária Autorizada Original");
    expect(html).not.toContain("Gerente Técnica Original");
    expect(html).not.toContain("Laboratório Renomeado");
    expect(html).not.toContain("Cliente Renomeado Ltda");
    expect(html).not.toContain("Bruno Substituto");
    expect(html).not.toContain("Gerente Técnica Nova");
    expect(html).not.toContain("Título Novo do Signatário");

    const [issued] = await snapshots(job.jobId);
    const data = issued?.inputDataSnapshot;
    expect(field(field(data, "lab"), "name")).toBe("Laboratório Aprovado");
    expect(field(field(data, "customer"), "name")).toBe("Cliente Aprovado SA");
    expect(field(field(data, "signatory"), "name")).toBe("Ana Aprovadora");
    expect(field(data, "accredited")).toBe(true);
  });

  async function renderWithScopeVerdict(status: string) {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    const { org, job } = await seedApprovedJob({ freeze: false });
    await db.execute(
      sql`UPDATE calibration_job
          SET scope_compliance_status = ${status}, scope_compliance_findings = '[]'::jsonb
          WHERE id = ${job.jobId}`,
    );
    await freezeJob(job.jobId, org.orgId);
    await setLabAccreditation(org.orgId, {
      active: true,
      validUntil: new Date("2099-12-31T00:00:00.000Z"),
    });

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });
    const [issued] = await snapshots(job.jobId);
    return {
      html: rendered[0] ?? "",
      accredited: field(issued?.inputDataSnapshot, "accredited"),
    };
  }

  it("REQ-SEAL-R01 [HIGH RISK] a frozen scope-withheld seal renders WITHOUT the seal although the live lab fields are eligible", async () => {
    const withheld = await renderWithScopeVerdict("OUT_OF_SCOPE");

    expect(withheld.accredited).toBe(false);
    expect(withheld.html).not.toContain(`class="masthead__seal"`);
  });

  it("REQ-SEAL-R02 the same fixture with a PASS verdict renders WITH the seal (so R01 proves the frozen decision, not a missing seal)", async () => {
    const sealed = await renderWithScopeVerdict("PASS");

    expect(sealed.accredited).toBe(true);
    expect(sealed.html).toContain(`class="masthead__seal"`);
  });

  it("REQ-CIN-2 [HIGH RISK] records that the frozen path was used, with the hash of the input", async () => {
    stubGotenberg([]);
    const { job } = await seedApprovedJob();
    const [frozen] = await db
      .select()
      .from(certificateInput)
      .where(eq(certificateInput.jobId, job.jobId));

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });

    const [issued] = await snapshots(job.jobId);
    const marker = field(issued?.renderMetadata, "certificateInput");
    expect(field(marker, "source")).toBe("frozen");
    expect(field(marker, "sha256")).toBe(frozen?.sha256);
    expect(field(marker, "layoutDataSha256")).toBe(
      createHash("sha256")
        .update(canonicalJson(issued?.inputDataSnapshot))
        .digest("hex"),
    );
  });

  it("REQ-CIN-2 a job approved before the frozen input existed keeps rendering through the live path, labelled legacy", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { job } = await seedApprovedJob({ freeze: false });

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });

    expect(await jobStatus(job.jobId)).toBe("APPROVED");
    expect(rendered[0]).toContain("Laboratório Aprovado");
    const [issued] = await snapshots(job.jobId);
    expect(
      field(field(issued?.renderMetadata, "certificateInput"), "source"),
    ).toBe("legacy_live");
    expect(
      warn.mock.calls.some((call) => String(call[0]).includes("LEGACY render")),
    ).toBe(true);
  });

  it("REQ-CIN-2 a legacy job reads the lab live: this is what the frozen input exists to prevent", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { org, job } = await seedApprovedJob({ freeze: false });
    await changeEverythingAfterApproval(org.orgId, job.customerId);

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });

    expect(rendered[0]).toContain("Laboratório Renomeado");
    expect(rendered[0]).not.toContain("Laboratório Aprovado");
  });

  it("REQ-CIN-2 [HIGH RISK] a frozen input that no longer matches its hash is refused: nothing is issued from it", async () => {
    stubGotenberg([]);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { job } = await seedApprovedJob();
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx.execute(
        sql`UPDATE certificate_input
            SET input = jsonb_set(input, '{job,lab,name}', '"Adulterado"')
            WHERE job_id = ${job.jobId}`,
      );
    });

    await expect(
      processBackgroundJob(makeEnv(), {
        type: "CERTIFICATE",
        jobId: job.jobId,
        userId: USER_ID,
      }),
    ).rejects.toThrow(/sha256 mismatch/);

    expect(await jobStatus(job.jobId)).toBe("RENDER_FAILED");
    expect(await snapshots(job.jobId)).toHaveLength(0);
  });
});

describe("REQ-CIN-2: a post-0120 approval is never rendered through the live path", () => {
  it("REQ-CIN-2 [HIGH RISK] an approval that recorded a frozen input whose row is missing fails permanently, with its reason", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { job } = await seedApprovedJob();
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx.execute(
        sql`DELETE FROM certificate_input WHERE job_id = ${job.jobId}`,
      );
    });

    await expect(
      processBackgroundJob(makeEnv(), {
        type: "CERTIFICATE",
        jobId: job.jobId,
        userId: USER_ID,
      }),
    ).rejects.toThrow(/certificate_input missing for a post-0120 approval/);

    expect(rendered).toHaveLength(0);
    expect(await jobStatus(job.jobId)).toBe("RENDER_FAILED");
    expect(await snapshots(job.jobId)).toHaveLength(0);
  });

  it("REQ-CIN-2 [HIGH RISK] a frozen input replaced by another self-consistent document is refused: its hash is not the one the approval recorded", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { job } = await seedApprovedJob();
    const [row] = await db
      .select()
      .from(certificateInput)
      .where(eq(certificateInput.jobId, job.jobId));
    const original = row?.input;
    if (!isCertificateInput(original)) throw new Error("no frozen input");
    const replaced = {
      ...original,
      job: {
        ...original.job,
        lab: { ...original.job.lab, name: "Laboratório Substituído" },
      },
    };
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx
        .update(certificateInput)
        .set({ input: replaced, sha256: certificateInputSha256(replaced) })
        .where(eq(certificateInput.jobId, job.jobId));
    });

    await expect(
      processBackgroundJob(makeEnv(), {
        type: "CERTIFICATE",
        jobId: job.jobId,
        userId: USER_ID,
      }),
    ).rejects.toThrow(/differs from the one the approval recorded/);

    expect(rendered).toHaveLength(0);
    expect(await snapshots(job.jobId)).toHaveLength(0);
  });

  it("REQ-CIN-2 an approval made before 0120 (its audit row records no hash) still renders through the legacy path", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { org, job } = await seedApprovedJob({ freeze: false });
    await recordApproval(job.jobId, org.orgId, null);

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });

    expect(await jobStatus(job.jobId)).toBe("APPROVED");
    const [issued] = await snapshots(job.jobId);
    expect(
      field(field(issued?.renderMetadata, "certificateInput"), "source"),
    ).toBe("legacy_live");
  });

  it("REQ-CIN-2 [HIGH RISK] the SUPERSEDED watermark re-render is also rendered from the frozen input, hash checked, whatever changed since", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    const { org, job } = await seedApprovedJob({ status: "SUPERSEDED" });
    const [frozen] = await db
      .select()
      .from(certificateInput)
      .where(eq(certificateInput.jobId, job.jobId));
    await changeEverythingAfterApproval(org.orgId, job.customerId);

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });

    expect(await jobStatus(job.jobId)).toBe("SUPERSEDED");
    const actions = (
      toRows(
        await db.execute(
          sql`SELECT action FROM job_audit_log WHERE job_id = ${job.jobId}`,
        ),
      ) ?? []
    ).map((row) => String(field(row, "action")));
    expect(actions).toContain("certificate_watermarked");

    expect(rendered).toHaveLength(1);
    const html = rendered[0] ?? "";
    expect(html).toContain("Laboratório Aprovado");
    expect(html).toContain("Cliente Aprovado SA");
    expect(html).toContain("Ana Aprovadora");
    expect(html).not.toContain("Laboratório Renomeado");
    expect(html).not.toContain("Cliente Renomeado Ltda");
    expect(html).not.toContain("Bruno Substituto");

    const [issued] = await snapshots(job.jobId);
    const marker = field(issued?.renderMetadata, "certificateInput");
    expect(field(marker, "source")).toBe("frozen");
    expect(field(marker, "sha256")).toBe(frozen?.sha256);
  });

  it("REQ-CIN-2 [HIGH RISK] the SUPERSEDED watermark re-render refuses a frozen input that fails its hash check", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { job } = await seedApprovedJob({ status: "SUPERSEDED" });
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx.execute(
        sql`UPDATE certificate_input
            SET input = jsonb_set(input, '{job,lab,name}', '"Adulterado"')
            WHERE job_id = ${job.jobId}`,
      );
    });

    await expect(
      processBackgroundJob(makeEnv(), {
        type: "CERTIFICATE",
        jobId: job.jobId,
        userId: USER_ID,
      }),
    ).rejects.toThrow(/sha256 mismatch/);

    expect(rendered).toHaveLength(0);
    expect(await snapshots(job.jobId)).toHaveLength(0);
    expect(await jobStatus(job.jobId)).toBe("SUPERSEDED");
  });
});

describe("REQ-CIN-4: re-rendering the same frozen input is reproducible", () => {
  it("REQ-CIN-4 [HIGH RISK] a re-render after the lab changed hands the template byte-identical data, and the frozen input and its hash are untouched", async () => {
    stubGotenberg([]);
    const { org, job } = await seedApprovedJob();
    const [frozenBefore] = await db
      .select()
      .from(certificateInput)
      .where(eq(certificateInput.jobId, job.jobId));
    const stored = frozenBefore?.input;
    if (!isCertificateInput(stored)) throw new Error("not a certificate input");
    expect(frozenBefore?.sha256).toBe(certificateInputSha256(stored));

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });
    const [first] = await snapshots(job.jobId);

    await changeEverythingAfterApproval(org.orgId, job.customerId);
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx.execute(
        sql`DELETE FROM issued_certificate_status_event WHERE job_id = ${job.jobId}`,
      );
      await tx.execute(
        sql`DELETE FROM issued_certificate_snapshot WHERE job_id = ${job.jobId}`,
      );
      await tx.execute(
        sql`UPDATE calibration_job SET status = 'GENERATING_PDF', certificate_url = NULL
            WHERE id = ${job.jobId}`,
      );
    });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2031-06-01T12:00:00.000Z"));
    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });
    vi.useRealTimers();
    const [second] = await snapshots(job.jobId);

    expect(second?.id).not.toBe(first?.id);
    expect(second?.inputDataSnapshot).toEqual(first?.inputDataSnapshot);
    expect(canonicalJson(second?.inputDataSnapshot)).toBe(
      canonicalJson(first?.inputDataSnapshot),
    );
    expect(
      field(
        field(second?.renderMetadata, "certificateInput"),
        "layoutDataSha256",
      ),
    ).toBe(
      field(
        field(first?.renderMetadata, "certificateInput"),
        "layoutDataSha256",
      ),
    );
    const [frozenAfter] = await db
      .select()
      .from(certificateInput)
      .where(eq(certificateInput.jobId, job.jobId));
    expect(frozenAfter?.sha256).toBe(frozenBefore?.sha256);
    expect(frozenAfter?.input).toEqual(frozenBefore?.input);
  });
});

describe("roadmap 2 C1/C2: an issued certificate re-renders from what it froze and what its calculation recorded, under the current rules", () => {
  async function downgradeToPreC1C2Input(jobId: number) {
    const [row] = await db
      .select()
      .from(certificateInput)
      .where(eq(certificateInput.jobId, jobId));
    const original = row?.input;
    if (!isCertificateInput(original)) throw new Error("no frozen input");
    const {
      signatory: _signatory,
      calibratingBody: _calibratingBody,
      traceability: _traceability,
      ...oldJob
    } = original.job;
    const legacyInput = {
      ...original,
      layout: { ...original.layout, version: "1.0.0" },
      job: oldJob,
    };
    const sha256 = certificateInputSha256(legacyInput);
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx
        .update(certificateInput)
        .set({ input: legacyInput, sha256, layoutVersion: "1.0.0" })
        .where(eq(certificateInput.jobId, jobId));
      await tx.execute(
        sql`UPDATE job_audit_log
            SET changes = jsonb_set(changes, '{certificateInputSha256}', to_jsonb(${sha256}::text))
            WHERE job_id = ${jobId} AND action = 'approve'`,
      );
    });
  }

  const FREE_TEXT_SENTENCE = "rastreáveis ao Sistema Internacional";
  const OLD_COVERAGE =
    "que para uma distribuição t com os graus de liberdade efetivos indicados corresponde a uma probabilidade de abrangência de aproximadamente 95 %.";
  const FIXED_COVERAGE =
    "pelo fator de abrangência k = 2,00, de tal forma que a probabilidade de abrangência corresponda a aproximadamente 95 %.";

  async function seedFreeTextStandards(jobId: number) {
    await db.execute(
      sql`UPDATE calibration_job
          SET standards_snapshot = ${JSON.stringify([
            {
              id: 11,
              name: "Massa padrão 1 kg",
              certificateNumber: "RBC-777",
              calibratedBy: "Laboratório RBC",
              calibrationDate: "2025-12-01",
              nextCalibrationDate: "2027-12-01",
              uncertainty: 0.001,
              uncertaintyUnit: "g",
              coverageFactor: 2,
            },
          ])}::jsonb
          WHERE id = ${jobId}`,
    );
  }

  async function markAlreadyIssued(jobId: number, organizationId: string) {
    await appendJobEvent(db, {
      action: "certificate_generated",
      organizationId,
      jobId,
      actor: { kind: "user", userId: USER_ID },
      changes: {
        status: { old: "GENERATING_PDF", new: "APPROVED" },
        certificateUrl: { old: null, new: "https://storage.invalid/old.pdf" },
        signatureMetadata: { signed: false },
      },
      ipAddress: null,
      reason: "Certificado emitido",
    });
  }

  async function seedPreC1C2Job(path: "frozen" | "legacy_live") {
    const { org, job } = await seedApprovedJob({ freeze: false });
    await seedFreeTextStandards(job.jobId);
    if (path === "frozen") {
      await freezeJob(job.jobId, org.orgId);
      await downgradeToPreC1C2Input(job.jobId);
    } else {
      await recordApproval(job.jobId, org.orgId, null);
    }
    return { org, job };
  }

  async function renderOnce(jobId: number) {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId,
      userId: USER_ID,
    });
    expect(await jobStatus(jobId)).toBe("APPROVED");
    const result = await db.execute(
      sql`SELECT layout_version FROM issued_certificate_snapshot WHERE job_id = ${jobId}`,
    );
    return {
      html: rendered[0] ?? "",
      layoutVersion: field(toRows(result)[0], "layout_version"),
    };
  }

  it("REQ-C2-2 [HIGH RISK] the FIRST issuance of a 1.0.0 input with a free-text provider never asserts SI traceability, borrows no profile title, and records layout 1.1.0", async () => {
    const { job } = await seedPreC1C2Job("frozen");

    const { html, layoutVersion } = await renderOnce(job.jobId);

    expect(html).not.toContain(FREE_TEXT_SENTENCE);
    expect(html).not.toContain("Gerente Técnica Original");
    expect(html).not.toContain(OLD_COVERAGE);
    expect(html).toContain(FIXED_COVERAGE);
    expect(html).not.toContain("Laboratório calibrador");
    expect(layoutVersion).toBe("1.1.0");
  });

  it("REQ-C2-2 [HIGH RISK] a RE-render of an already-issued 1.0.0 certificate keeps the words of its frozen layout and states the coverage its calculation recorded, as its frozen input builds it today", async () => {
    const { org, job } = await seedPreC1C2Job("frozen");
    await markAlreadyIssued(job.jobId, org.orgId);
    const [row] = await db
      .select()
      .from(certificateInput)
      .where(eq(certificateInput.jobId, job.jobId));
    const frozen = row?.input;
    if (!isCertificateInput(frozen)) throw new Error("no frozen input");

    const { html, layoutVersion } = await renderOnce(job.jobId);

    expect(html).toContain(FREE_TEXT_SENTENCE);
    expect(html).toContain("calibrados por Laboratório RBC.");
    expect(html).toContain("Gerente Técnica Original");
    expect(html).not.toContain(OLD_COVERAGE);
    expect(html).toContain(FIXED_COVERAGE);
    expect(html).not.toContain("Laboratório calibrador");
    expect(layoutVersion).toBe("1.0.0");

    const expected = buildCertificateLayoutData(frozen.job, {
      contentRules: "legacy",
      accredited: frozen.seal.accredited,
      verificationUrl: frozen.verificationUrl,
      qrCodeDataUrl: null,
    });
    const [issued] = await snapshots(job.jobId);
    const { qrCodeDataUrl: _qr, ...stored } = isRecord(
      issued?.inputDataSnapshot,
    )
      ? issued.inputDataSnapshot
      : {};
    expect(expected.ok).toBe(true);
    const { qrCodeDataUrl: _expectedQr, ...expectedData } = expected.ok
      ? expected.data
      : { qrCodeDataUrl: null };
    expect(canonicalJson(stored)).toBe(canonicalJson(expectedData));
  });

  it("REQ-C2-2 [HIGH RISK] the FIRST issuance through the legacy live read (no frozen input) never asserts SI traceability either", async () => {
    const { job } = await seedPreC1C2Job("legacy_live");

    const { html, layoutVersion } = await renderOnce(job.jobId);

    expect(html).not.toContain(FREE_TEXT_SENTENCE);
    expect(html).not.toContain("Gerente Técnica Original");
    expect(html).not.toContain(OLD_COVERAGE);
    expect(layoutVersion).toBe("1.1.0");
  });

  it("REQ-C2-2 [HIGH RISK] a RE-render through the legacy live read of an already-issued certificate keeps the words of layout 1.0.0 and states the coverage its calculation recorded", async () => {
    const { org, job } = await seedPreC1C2Job("legacy_live");
    await markAlreadyIssued(job.jobId, org.orgId);

    const { html, layoutVersion } = await renderOnce(job.jobId);

    expect(html).toContain(FREE_TEXT_SENTENCE);
    expect(html).toContain("Gerente Técnica Original");
    expect(html).not.toContain(OLD_COVERAGE);
    expect(html).toContain(FIXED_COVERAGE);
    expect(layoutVersion).toBe("1.0.0");
  });

  it("an input frozen now renders under the current rules: the record's title, the calibrating body, the frozen-result coverage sentence; layout 1.3.0", async () => {
    const rendered: string[] = [];
    stubGotenberg(rendered);
    const { job } = await seedApprovedJob();

    await processBackgroundJob(makeEnv(), {
      type: "CERTIFICATE",
      jobId: job.jobId,
      userId: USER_ID,
    });

    const html = rendered[0] ?? "";
    expect(html).toContain("Signatária Autorizada Original");
    expect(html).toContain("Laboratório calibrador");
    expect(html).toContain(FIXED_COVERAGE);
    expect(html).not.toContain(
      "graus de liberdade efetivos indicados corresponde",
    );
    expect(html).not.toContain("metrologicamente rastreáveis");
    const result = await db.execute(
      sql`SELECT layout_version FROM issued_certificate_snapshot WHERE job_id = ${job.jobId}`,
    );
    expect(field(toRows(result)[0], "layout_version")).toBe(
      CERTIFICATE_LAYOUT_VERSION,
    );
  });
});

describe("REQ-CIN-1: parity of the frozen document with the legacy live assembly", () => {
  it("REQ-CIN-1 [HIGH RISK] on a seeded job the legacy live read and the frozen document hand the template identical render data", async () => {
    const org = await seedOrg({ orgId: "org-1", userId: USER_ID });
    const original = await seedIssuableJob({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      jobNumber: "CAL-2026-0001",
      status: "SUPERSEDED",
    });
    const job = await seedIssuableJob({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      jobNumber: "CAL-2026-0002",
    });
    await db
      .update(organization)
      .set({
        name: "Laboratório Aprovado",
        street: "Rua A",
        number: "10",
        locality: "Centro",
        city: "Curitiba",
        subdivision: "BR-PR",
        postalCode: "80000-000",
        phone: "4130000000",
        email: "lab@um.test",
        website: "https://lab.um.test",
        technicalManagerName: "Maria Responsável",
        technicalManagerTitle: "Gerente Técnica",
        logo: buildOrganizationLogoUrl(LOGO_KEY, "https://api.example.com"),
      })
      .where(eq(organization.id, org.orgId));
    await seedLabCnpj(org.orgId);
    await setLabAccreditation(org.orgId, {
      number: "0123",
      bodyCode: "cgcre",
      bodyName: "Cgcre",
      active: true,
      validFrom: new Date("2025-01-01T00:00:00.000Z"),
      validUntil: new Date("2099-12-31T00:00:00.000Z"),
    });
    await db.execute(
      sql`UPDATE calibration_job
          SET method_snapshot = jsonb_set(method_snapshot, '{accreditedScope}', 'true'),
              scope_compliance_status = 'PASS',
              scope_compliance_findings = '[]'::jsonb,
              supersedes_id = ${original.jobId},
              amendment_number = 1,
              amendment_reason = 'erro de digitação',
              method_deviations = 'Desvio documentado',
              environmental_snapshot = ${JSON.stringify({
                temperature: "21.5",
                humidity: "48",
                pressure: "1013",
                recordedAt: "2026-01-01T00:00:00.000Z",
                recordedBy: USER_ID,
                limits: null,
                withinLimits: true,
                outOfLimitsJustification: null,
              })}::jsonb
          WHERE id = ${job.jobId}`,
    );
    const serviceOrderSeed = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-1",
      customerName: "Cliente da OS",
      assetName: "Instrumento da OS",
    });
    await db.insert(serviceOrderCertificateLink).values({
      organizationId: org.orgId,
      serviceOrderId: serviceOrderSeed.serviceOrderId,
      certificateJobId: job.jobId,
      linkedByUserId: USER_ID,
    });

    const client = new Client({
      connectionString: process.env.DATABASE_URL,
      types: utcTimestampTypes,
    });
    await client.connect();
    const legacy = await fetchCertificateJobData(client, job.jobId, {
      resolveLogoDataUrl: async (logo) =>
        logo && logo.includes("/logo/") ? dataUrl(LOGO_BYTES) : logo,
    }).finally(() => client.end());
    if (!legacy) throw new Error("legacy read found no job");

    const { input } = await freezeJob(job.jobId, org.orgId);

    const {
      signatory,
      calibratingBody,
      traceability,
      statedCoverage,
      ...assembled
    } = input.job;
    expect(statedCoverage?.tables).toEqual([
      {
        tableKey: "pontos",
        phase: null,
        rows: [
          { coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" },
          { coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" },
        ],
      },
    ]);
    const {
      accreditationBodyCode,
      accreditations,
      accreditationValidFrom,
      accreditationValidUntil,
      ...frozenLab
    } = assembled.lab;
    expect(accreditationBodyCode).toBe("cgcre");
    expect(accreditations).toMatchObject([
      { bodyCode: "cgcre", number: "0123" },
    ]);
    expect(accreditationValidFrom).toBe("2025-01-01");
    expect(accreditationValidUntil).toBe("2099-12-31");
    expect(legacy.lab).not.toHaveProperty("accreditationBodyCode");
    expect(resolveAccreditationScheme(assembled.lab)).toEqual(
      resolveAccreditationScheme(legacy.lab),
    );
    const legacyJson = JSON.parse(JSON.stringify(legacy));
    const {
      accreditationValidFrom: legacyValidFrom,
      accreditationValidUntil: legacyValidUntil,
      ...legacyLab
    } = legacyJson.lab;
    expect(legacyValidFrom).toBe("2025-01-01T00:00:00.000Z");
    expect(legacyValidUntil).toBe("2099-12-31T00:00:00.000Z");
    expect({ ...assembled, lab: frozenLab }).toEqual({
      ...legacyJson,
      lab: legacyLab,
    });
    expect(signatory).toBeNull();
    expect(calibratingBody).toMatchObject({ source: "organization" });
    expect(traceability).toMatchObject({ verified: false });
    expect(input.job.serviceOrder?.intakeCondition).toBe("Riscos na carcaça");
    expect(input.job.originalJobId).toBe("CAL-2026-0001");
    expect(input.job.lab.logo).toBe(dataUrl(LOGO_BYTES));
    expect(input.job).not.toHaveProperty("approverSignatureUrl");

    const fromLegacy = buildCheckedCertificateLayoutData(legacy, () => null, {
      qrCodeDataUrl: null,
    });
    const fromFrozen = buildCertificateLayoutData(input.job, {
      qrCodeDataUrl: null,
      accredited: input.seal.accredited,
      verificationUrl: input.verificationUrl,
    });
    expect(fromLegacy.ok).toBe(true);
    if (!fromFrozen.ok) throw new Error("the frozen layout must build");
    expect(fromFrozen.data.lab).toMatchObject({
      accreditationBodyCode: "cgcre",
      accreditationBody: "Cgcre",
    });
    expect(fromLegacy.ok && fromLegacy.data.lab).not.toHaveProperty(
      "accreditationBodyCode",
    );
    expect({ ...fromFrozen, data: withoutBody(fromFrozen.data) }).toEqual(
      fromLegacy,
    );

    expect(input.layout.version).toBe(CERTIFICATE_LAYOUT_VERSION);
    expect(certificateContentRulesFor(input.layout.version)).toBe("current");
    const fromFrozenCurrent = buildCertificateLayoutData(input.job, {
      qrCodeDataUrl: null,
      accredited: input.seal.accredited,
      verificationUrl: input.verificationUrl,
      contentRules: "current",
    });
    if (!fromFrozenCurrent.ok || !fromLegacy.ok) {
      throw new Error("both layouts must build");
    }
    const { calibratingBody: printedBody, ...currentData } = withoutBody(
      fromFrozenCurrent.data,
    );
    expect(printedBody).toMatchObject({
      legalName: "Laboratório Aprovado",
      cnpj: "12.345.678/0001-99",
    });
    expect(currentData).toEqual({
      ...fromLegacy.data,
      lab: { ...fromLegacy.data.lab, cnpj: "12.345.678/0001-99" },
      uncertaintyStatement: currentData.uncertaintyStatement,
      traceabilityStatementText: null,
      signatory: { ...fromLegacy.data.signatory, role: null },
    });
    expect(currentData.uncertaintyStatement).toBe(
      fromLegacy.data.uncertaintyStatement,
    );
    expect(canonicalJson(withoutBody(fromFrozen.data))).toBe(
      canonicalJson(fromLegacy.data),
    );
    expect(fromFrozen.data.accredited).toBe(true);
    expect(isRecord(input.job.lab)).toBe(true);
  });
});

describe("the country and identifiers frozen at approval", () => {
  async function seedFrenchLab() {
    const org = await seedOrg({ orgId: "org-1", userId: USER_ID });
    const job = await seedIssuableJob({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      customerName: "Musterwerk GmbH",
    });
    await db
      .update(organization)
      .set({
        name: "Laboratoire Paris",
        country: "FR",
        countryConfirmed: true,
        street: "rue de la Paix",
        number: "12",
        city: "Paris",
        subdivision: null,
        postalCode: "75002",
        technicalManagerTitle: "Responsable technique",
      })
      .where(eq(organization.id, org.orgId));
    await db
      .update(organizationUnit)
      .set({
        legalName: "Laboratoire Paris SAS — Lyon",
        street: "quai Perrache",
        number: "8",
        city: "Lyon",
        postalCode: "69002",
      })
      .where(eq(organizationUnit.id, org.unitId));
    await db
      .update(customer)
      .set({
        country: "DE",
        address: {
          country: "DE",
          street: "Musterstraße",
          number: "5",
          city: "Berlin",
          postalCode: "10115",
        },
      })
      .where(eq(customer.id, job.customerId));
    const [otherCustomer] = await db
      .insert(customer)
      .values({
        labOrganizationId: org.orgId,
        name: "Autre Client",
      })
      .returning({ id: customer.id });
    if (!otherCustomer) throw new Error("other customer not seeded");
    await db
      .delete(partyIdentifier)
      .where(eq(partyIdentifier.customerId, job.customerId));
    const identifier = {
      organizationId: org.orgId,
      validationState: "valid",
    } satisfies Partial<typeof partyIdentifier.$inferInsert>;
    await db.insert(partyIdentifier).values([
      {
        ...identifier,
        ownerKind: "organization",
        scheme: "EU_VAT",
        value: "FR44732829320",
        display: "FR44732829320",
        issuingCountry: "FR",
      },
      {
        ...identifier,
        ownerKind: "organization",
        scheme: "FR_SIREN",
        value: "732829320",
        display: "732 829 320",
        issuingCountry: "FR",
        isPrimary: true,
      },
      {
        ...identifier,
        ownerKind: "unit",
        unitId: org.unitId,
        scheme: "FR_SIRET",
        value: "73282932000074",
        display: "732 829 320 00074",
        issuingCountry: "FR",
        isPrimary: true,
      },
      {
        ...identifier,
        ownerKind: "customer",
        customerId: job.customerId,
        scheme: "EU_VAT",
        value: "DE136695976",
        display: "DE136695976",
        issuingCountry: "DE",
        isPrimary: true,
      },
      {
        ...identifier,
        ownerKind: "customer",
        customerId: otherCustomer.id,
        scheme: "EU_VAT",
        value: "FR40303265045",
        display: "FR40303265045",
        issuingCountry: "FR",
        isPrimary: true,
      },
    ]);
    await db.execute(
      sql`UPDATE calibration_job
          SET scope_compliance_status = 'PASS',
              scope_compliance_findings = '[]'::jsonb
          WHERE id = ${job.jobId}`,
    );
    await db
      .update(user)
      .set({ name: "Ana Aprovadora" })
      .where(eq(user.id, USER_ID));
    return { org, job };
  }

  it("freezes the lab's, the unit's and the customer's own identifiers and addresses", async () => {
    const { org, job } = await seedFrenchLab();

    const { input } = await freezeJob(job.jobId, org.orgId);

    expect(input.job.lab).toMatchObject({
      country: "FR",
      address: {
        country: "FR",
        street: "rue de la Paix",
        number: "12",
        city: "Paris",
        postalCode: "75002",
      },
      identifiers: [
        { scheme: "FR_SIREN", label: "SIREN", display: "732 829 320" },
        {
          scheme: "EU_VAT",
          label: "TVA intracommunautaire",
          display: "FR44732829320",
        },
      ],
    });
    expect(input.job.calibratingBody).toMatchObject({
      source: "unit",
      unitId: org.unitId,
      legalName: "Laboratoire Paris SAS — Lyon",
      cnpj: null,
      country: "FR",
      address: { city: "Lyon", postalCode: "69002" },
      identifiers: [
        { scheme: "FR_SIRET", label: "SIRET", display: "732 829 320 00074" },
      ],
    });
    expect(input.job.customer).toMatchObject({
      country: "DE",
      identifiers: [
        { scheme: "EU_VAT", label: "USt-IdNr.", display: "DE136695976" },
      ],
    });
    expect(canonicalJson(input)).not.toContain("FR40303265045");

    const layout = buildCertificateLayoutData(input.job, {
      qrCodeDataUrl: null,
      accredited: input.seal.accredited,
      verificationUrl: input.verificationUrl,
      contentRules: certificateContentRulesFor(input.layout.version),
    });
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    expect(layout.data.lab).toMatchObject({
      cnpj: null,
      identifiers: [],
      addressText: "8 quai Perrache — 69002 Lyon",
    });
    expect(layout.data.calibratingBody).toMatchObject({
      cnpj: null,
      identifiers: [],
    });
    expect(layout.data.customer).toEqual({
      name: "Musterwerk GmbH",
      taxId: null,
      addressText: "Musterstraße 5 — 10115 Berlin",
    });
  });

  it("the legacy live read carries the same lab and customer identity as the frozen one", async () => {
    const { org, job } = await seedFrenchLab();
    const client = new Client({
      connectionString: process.env.DATABASE_URL,
      types: utcTimestampTypes,
    });
    await client.connect();
    const legacy = await fetchCertificateJobData(client, job.jobId, {
      resolveLogoDataUrl: async (logo) => logo,
    }).finally(() => client.end());
    if (!legacy) throw new Error("legacy read found no job");

    const { input } = await freezeJob(job.jobId, org.orgId);

    for (const key of ["country", "address", "identifiers"] satisfies Array<
      keyof typeof legacy.lab
    >) {
      expect(JSON.parse(JSON.stringify(legacy.lab[key]))).toEqual(
        input.job.lab[key],
      );
    }
    expect(legacy.customer.country).toBe(input.job.customer.country);
    expect(legacy.customer.identifiers).toEqual(input.job.customer.identifiers);
  });
});

function withoutBody<T extends { lab: object }>(data: T): T {
  const lab: Record<string, unknown> = { ...data.lab };
  delete lab.accreditationBodyCode;
  delete lab.accreditationBody;
  return { ...data, lab };
}
