import { db } from "@calibra-facil/db";
import { emailSuppression } from "@calibra-facil/db/schema";
import type {
  EmailSuppressionScope,
  EmailSuppressionReason,
  EmailSuppressionSource,
} from "@calibra-facil/db/schema";
import { and, eq, inArray } from "drizzle-orm";

export type { EmailSuppressionScope };

export interface SuppressEmailInput {
  email: string;
  scope: EmailSuppressionScope;
  reason: EmailSuppressionReason;
  source: EmailSuppressionSource;
  note?: string | null;
}

export function normalizeSuppressionEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function suppressionScopesToCheck(
  scope: EmailSuppressionScope,
): EmailSuppressionScope[] {
  return scope === "all" ? ["all"] : [scope, "all"];
}

export async function suppressEmail(
  input: SuppressEmailInput,
  executor: Pick<typeof db, "insert"> = db,
): Promise<void> {
  const email = normalizeSuppressionEmail(input.email);
  const note = input.note ?? null;
  const now = new Date();

  await executor
    .insert(emailSuppression)
    .values({
      email,
      scope: input.scope,
      reason: input.reason,
      source: input.source,
      note,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [emailSuppression.email, emailSuppression.scope],
      set: {
        reason: input.reason,
        source: input.source,
        note,
        updatedAt: now,
      },
    });
}

export async function isEmailSuppressed(
  email: string,
  scope: EmailSuppressionScope,
): Promise<boolean> {
  const normalized = normalizeSuppressionEmail(email);
  const rows = await db
    .select({ id: emailSuppression.id })
    .from(emailSuppression)
    .where(
      and(
        eq(emailSuppression.email, normalized),
        inArray(emailSuppression.scope, suppressionScopesToCheck(scope)),
      ),
    )
    .limit(1);

  return rows.length > 0;
}
