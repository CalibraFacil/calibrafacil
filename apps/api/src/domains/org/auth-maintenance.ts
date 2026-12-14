import { lt } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { session, verification } from "@calibra-facil/db/schema";

export async function cleanupExpiredAuthRecords(now = new Date()) {
  const expiredSessions = await db
    .delete(session)
    .where(lt(session.expiresAt, now))
    .returning();

  const expiredVerifications = await db
    .delete(verification)
    .where(lt(verification.expiresAt, now))
    .returning();

  return {
    deletedSessions: expiredSessions.length,
    deletedVerifications: expiredVerifications.length,
  };
}
