import { z } from "zod";

export const auditFactSchema = z.discriminatedUnion("key", [
  z.object({ key: z.literal("customer_deleted") }),
  z.object({ key: z.literal("job_approval_reverted"), jobCode: z.string() }),
  z.object({
    key: z.literal("standard_recall_sent"),
    certificateCount: z.number().int(),
  }),
  z.object({ key: z.literal("user_deleted") }),
  z.object({ key: z.literal("member_removed") }),
]);
export type AuditFact = z.infer<typeof auditFactSchema>;

export function readAuditFact(changes: unknown): AuditFact | null {
  if (typeof changes !== "object" || changes === null) return null;
  if (!("fact" in changes)) return null;
  const parsed = auditFactSchema.safeParse(changes.fact);
  return parsed.success ? parsed.data : null;
}
