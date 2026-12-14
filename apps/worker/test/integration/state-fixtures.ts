import { db } from "@calibra-facil/db";
import { sql } from "drizzle-orm";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function withStatusRepair<T>(
  run: (tx: Transaction) => T,
): Promise<Awaited<T>> {
  const results: Awaited<T>[] = [];
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local calibra.allow_status_repair = 'on'`);
    results.push(await run(tx));
  });
  for (const result of results) return result;
  throw new Error("withStatusRepair: the transaction produced no result");
}
