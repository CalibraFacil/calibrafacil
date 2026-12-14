import { systemDb as ownerDb } from "@calibra-facil/db";
import { sql } from "drizzle-orm";

export type HistoryRewriteTx = Parameters<
  Parameters<typeof ownerDb.transaction>[0]
>[0];

export async function withHistoryRewrite<T>(
  run: (tx: HistoryRewriteTx) => Promise<T>,
): Promise<T> {
  return ownerDb.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
    );
    return run(tx);
  });
}
