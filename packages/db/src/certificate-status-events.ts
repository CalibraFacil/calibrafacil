import { issuedCertificateStatusEvent } from "./schema.js";

export type CertificateStatusEventInput = {
  organizationId: string;
  certificateId: number;
  jobId: number;
  source: "api" | "worker";
  actorUserId: string | null;
  occurredAt?: Date;
} & (
  | { event: "ISSUED" }
  | {
      event: "SUPERSEDED";
      supersededByJobId: number;
      reason?: string | null;
    }
  | { event: "WITHDRAWN" | "REINSTATED"; reason: string }
);

export type CertificateStatusEventTransaction = {
  insert(table: typeof issuedCertificateStatusEvent): {
    values(
      row: typeof issuedCertificateStatusEvent.$inferInsert,
    ): PromiseLike<unknown>;
  };
};

export async function appendCertificateStatusEvent(
  tx: CertificateStatusEventTransaction,
  input: CertificateStatusEventInput,
): Promise<void> {
  if (input.organizationId.length === 0) {
    throw new Error(
      `Certificate ${input.certificateId}: a status event needs its organizationId (the rows are tenant rows)`,
    );
  }
  const reason = "reason" in input ? (input.reason?.trim() ?? null) : null;
  if (
    (input.event === "WITHDRAWN" || input.event === "REINSTATED") &&
    !reason
  ) {
    throw new Error(
      `Certificate ${input.certificateId}: a ${input.event} event needs a written reason`,
    );
  }
  await tx.insert(issuedCertificateStatusEvent).values({
    organizationId: input.organizationId,
    certificateId: input.certificateId,
    jobId: input.jobId,
    event: input.event,
    supersededByJobId:
      input.event === "SUPERSEDED" ? input.supersededByJobId : null,
    reason,
    actorUserId: input.actorUserId,
    source: input.source,
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
  });
}
