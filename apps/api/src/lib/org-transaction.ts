import { db } from "@calibra-facil/db";
import {
  forOrg,
  setTransactionOrganization,
  type OrgDb,
} from "@calibra-facil/db/for-org";

export type OrgRawTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

export function orgTransactionWithExecutor<R>(
  organizationId: string,
  run: (o: OrgDb, tx: OrgRawTransaction) => Promise<R>,
): Promise<R> {
  return db.transaction(async (tx) => {
    await setTransactionOrganization(tx, organizationId);
    return run(forOrg(tx, organizationId), tx);
  });
}
