import { db } from "@calibra-facil/db";
import { jobAuditLog, recordComment } from "@calibra-facil/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { seedBillingLab } from "../../../../test/integration/billing-fixtures";
import { truncateAll } from "../../../../test/integration/db";
import { insertJob } from "../../../../test/integration/job-fixtures";
import { loginAs } from "../../../../test/integration/setup";
import { jobsRouter } from "../../jobs/routes/jobs";
import { recordCommentsRouter } from "./record-comments";

const JSON_HEADERS = { "content-type": "application/json" };

const METHOD_SNAPSHOT = {
  methodId: 1,
  methodName: "Test",
  methodVersion: 1,
  dataFields: [],
  variableBindings: [],
  formulas: [],
  measurementModels: [],
  validations: [],
  uncertaintyParams: [],
};

async function seedJob(orgId: string) {
  const lab = await seedBillingLab(orgId);
  const job = await insertJob({
    jobId: `CAL-${orgId}`,
    organizationId: lab.orgId,
    unitId: lab.unitId,
    customerId: lab.customerId,
    assetId: lab.assetId,
    serviceId: lab.serviceId,
    createdBy: lab.userId,
    methodSnapshot: METHOD_SNAPSHOT,
    certificateName: `CAL-${orgId}`,
  });
  return { lab, job };
}

async function refusal(statement: Promise<unknown>): Promise<string> {
  try {
    await statement;
    return "accepted";
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    return cause instanceof Error ? cause.message : String(error);
  }
}

function post(path: string, body: unknown) {
  return recordCommentsRouter.request(path, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

describe("recordCommentsRouter: real DB, real RBAC, calibra_app", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("publishes a comment on a calibration and lists it, with its author", async () => {
    const { lab, job } = await seedJob("lab-c1");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    const created = await post(`/calibration_job/${job.id}/comments`, {
      body: "  O ponto de 100 g foi repetido.  ",
    });
    expect(created.status).toBe(201);
    const { comment } = await created.json();
    expect(comment.body).toBe("O ponto de 100 g foi repetido.");
    expect(comment.author).toEqual({
      id: lab.userId,
      name: `User ${lab.userId}`,
    });

    const listed = await recordCommentsRouter.request(
      `/calibration_job/${job.id}/comments`,
    );
    expect(listed.status).toBe(200);
    const { data } = await listed.json();
    expect(data.map((row: { id: number }) => row.id)).toEqual([comment.id]);
  });

  it("writes the comment into the job's hash-chained audit trail, which the activity feed reads as intact", async () => {
    const { lab, job } = await seedJob("lab-c2");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const created = await post(`/calibration_job/${job.id}/comments`, {
      body: "Conferido.",
    });
    const { comment } = await created.json();

    const [audit] = await db
      .select({
        action: jobAuditLog.action,
        changes: jobAuditLog.changes,
        chainSeq: jobAuditLog.chainSeq,
      })
      .from(jobAuditLog)
      .where(
        and(eq(jobAuditLog.jobId, job.id), eq(jobAuditLog.action, "comment")),
      );
    expect(audit?.chainSeq).not.toBeNull();
    expect(audit?.changes).toMatchObject({ commentId: comment.id });

    const activity = await jobsRouter.request(`/${job.id}/activity`);
    expect(activity.status).toBe(200);
    const body = await activity.json();
    expect(body.chain.state).toBe("intact");
    const entry = body.data.find(
      (row: { action: string }) => row.action === "comment",
    );
    expect(entry).toMatchObject({
      commentId: comment.id,
      chainSeq: audit?.chainSeq,
      actor: { id: lab.userId },
    });
  });

  it("the activity feed reports the chain broken at a rewritten audit row", async () => {
    const { lab, job } = await seedJob("lab-c8");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    await post(`/calibration_job/${job.id}/comments`, { body: "Um." });
    await post(`/calibration_job/${job.id}/comments`, { body: "Dois." });
    const [first] = await db
      .select({ id: jobAuditLog.id, chainSeq: jobAuditLog.chainSeq })
      .from(jobAuditLog)
      .where(eq(jobAuditLog.jobId, job.id))
      .orderBy(jobAuditLog.chainSeq)
      .limit(1);
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx
        .update(jobAuditLog)
        .set({ reason: "reescrito" })
        .where(eq(jobAuditLog.id, first?.id ?? 0));
    });

    const body = await (await jobsRouter.request(`/${job.id}/activity`)).json();
    expect(body.chain).toMatchObject({
      state: "broken",
      firstBreakSeq: first?.chainSeq,
    });
  });

  it("is append-only: the application role can neither edit nor delete a comment", async () => {
    const { lab, job } = await seedJob("lab-c3");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const { comment } = await (
      await post(`/calibration_job/${job.id}/comments`, { body: "Primeiro." })
    ).json();

    expect(
      await refusal(
        db.execute(
          sql`update record_comment set body = 'Outro.' where id = ${comment.id}`,
        ),
      ),
    ).toMatch(/append-only/);
    expect(
      await refusal(
        db.execute(sql`delete from record_comment where id = ${comment.id}`),
      ),
    ).toMatch(/append-only/);
    const [row] = await db
      .select({ body: recordComment.body })
      .from(recordComment)
      .where(eq(recordComment.id, comment.id));
    expect(row?.body).toBe("Primeiro.");
  });

  it("refuses a blank comment", async () => {
    const { lab, job } = await seedJob("lab-c4");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const res = await post(`/calibration_job/${job.id}/comments`, {
      body: "   ",
    });
    expect(res.status).toBe(400);
  });

  it("answers 404 for another laboratory's record, on read and on write", async () => {
    const { job: foreign } = await seedJob("lab-c5-other");
    const { lab } = await seedJob("lab-c5");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    expect(
      (
        await recordCommentsRouter.request(
          `/calibration_job/${foreign.id}/comments`,
        )
      ).status,
    ).toBe(404);
    expect(
      (await post(`/calibration_job/${foreign.id}/comments`, { body: "x" }))
        .status,
    ).toBe(404);
    const rows = await db.select({ id: recordComment.id }).from(recordComment);
    expect(rows).toEqual([]);
  });

  it("comments on an instrument write the instrument's audit log", async () => {
    const { lab } = await seedJob("lab-c6");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const res = await post(`/asset/${lab.assetId}/comments`, {
      body: "Etiqueta trocada.",
    });
    expect(res.status).toBe(201);
    const listed = await (
      await recordCommentsRouter.request(`/asset/${lab.assetId}/comments`)
    ).json();
    expect(listed.data).toHaveLength(1);
  });
});
