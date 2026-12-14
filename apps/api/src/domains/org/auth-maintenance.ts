import { lt } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  portalSession,
  portalVerification,
  session,
  verification,
} from "@calibra-facil/db/schema";

export async function cleanupExpiredAuthRecords(now = new Date()) {
  const expiredSessions = await db
    .delete(session)
    .where(lt(session.expiresAt, now))
    .returning({ id: session.id });
  const expiredPortalSessions = await db
    .delete(portalSession)
    .where(lt(portalSession.expiresAt, now))
    .returning({ id: portalSession.id });

  const expiredVerifications = await db
    .delete(verification)
    .where(lt(verification.expiresAt, now))
    .returning({ id: verification.id });
  const expiredPortalVerifications = await db
    .delete(portalVerification)
    .where(lt(portalVerification.expiresAt, now))
    .returning({ id: portalVerification.id });

  return {
    deletedSessions: expiredSessions.length + expiredPortalSessions.length,
    deletedVerifications:
      expiredVerifications.length + expiredPortalVerifications.length,
  };
}
