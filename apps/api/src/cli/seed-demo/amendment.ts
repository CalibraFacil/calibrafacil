import { systemDb as ownerDb } from "@calibra-facil/db";
import { calibrationJob } from "@calibra-facil/db/schema";
import { and, eq, isNotNull } from "drizzle-orm";

import { createWorkerRuntimeEnv } from "../../lib/runtime-env";
import { DEMO_ACTORS, LAB_ID, recordOf, numberField } from "./api";
import type { SeedContext } from "./context";
import { renderCertificate, type SeedJob } from "./jobs";

const REASON =
  "A pedido do cliente, o certificado é reemitido em inglês para a auditoria de um comprador no exterior; os resultados permanecem os mesmos.";

async function savedRecord(jobId: number) {
  const [row] = await ownerDb
    .select({
      status: calibrationJob.status,
      data: calibrationJob.data,
      performedAt: calibrationJob.performedAt,
    })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, jobId))
    .limit(1);
  if (!row) throw new Error(`Job ${jobId} vanished`);
  return row;
}

export async function seedAmendment(
  ctx: SeedContext,
  jobs: readonly SeedJob[],
): Promise<void> {
  const [existing] = await ownerDb
    .select({ id: calibrationJob.id })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.organizationId, LAB_ID),
        isNotNull(calibrationJob.supersedesId),
      ),
    )
    .limit(1);

  let amendedId = existing?.id;
  if (amendedId === undefined) {
    const original = jobs
      .filter((job) => job.planned.final === "APPROVED")
      .slice()
      .toSorted(
        (a, b) =>
          (b.planned.decidedAt?.getTime() ?? 0) -
          (a.planned.decidedAt?.getTime() ?? 0),
      )[3];
    if (!original) throw new Error("No issued certificate to amend");
    const opened = recordOf(
      await ctx.api.call("owner", "POST", `/api/jobs/${original.jobId}/amend`, {
        reason: REASON,
        certificateLanguage: "en",
      }),
      "amendment",
    );
    amendedId = numberField(opened.amendedJob, "id");
  }

  let record = await savedRecord(amendedId);
  const body = {
    data: record.data ?? {},
    performedAt: record.performedAt?.toISOString(),
    backdateReason:
      "Retificação do idioma do certificado; a calibração não foi repetida.",
  };
  if (record.status === "DRAFT") {
    await ctx.api.call("technician", "POST", `/api/jobs/${amendedId}/execute`, {
      data: body.data,
    });
    record = await savedRecord(amendedId);
  }
  if (record.status === "IN_PROGRESS") {
    await ctx.api.call(
      "technician",
      "POST",
      `/api/jobs/${amendedId}/submit`,
      body,
    );
    record = await savedRecord(amendedId);
  }
  if (record.status === "REVIEW") {
    await ctx.api.call("reviewer", "POST", `/api/jobs/${amendedId}/approve`, {
      reason:
        "Retificação conferida: só o idioma mudou; resultados idênticos ao certificado original.",
    });
  }
  await renderCertificate(
    ctx.api,
    createWorkerRuntimeEnv(),
    amendedId,
    DEMO_ACTORS.reviewer.userId,
  );
  ctx.log(`  amendment: job #${amendedId} reissued the certificate`);
}
