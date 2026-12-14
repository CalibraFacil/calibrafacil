import { db, systemDb } from "@calibra-facil/db";
import {
  forOrg,
  forOrgs,
  type OrgDb,
  type OrgSetDb,
} from "@calibra-facil/db/for-org";

export function orgDb(organizationId: string): OrgDb {
  return forOrg(db, organizationId);
}

export function orgSetDb(organizationIds: readonly string[]): OrgSetDb {
  return forOrgs(systemDb, organizationIds);
}
