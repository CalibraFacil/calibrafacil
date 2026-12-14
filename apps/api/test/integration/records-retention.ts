import { db } from "@calibra-facil/db";
import { organization } from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";

export async function hardDeleteOrganizationAsPurge(
  organizationId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('calibra.allow_org_purge', 'on', true)`,
    );
    await tx.delete(organization).where(eq(organization.id, organizationId));
  });
}
