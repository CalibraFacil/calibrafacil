import { db } from "@calibra-facil/db";
import { publicCodeRedeemThrottle } from "@calibra-facil/db/schema";
import { and, eq, sql } from "drizzle-orm";

const CODE_REDEEM_WINDOW_MS = 15 * 60_000;
export const CODE_REDEEM_MAX_FAILURES = 10;

export function currentRedeemWindowStart(nowMs: number): Date {
  return new Date(
    Math.floor(nowMs / CODE_REDEEM_WINDOW_MS) * CODE_REDEEM_WINDOW_MS,
  );
}

function toHex(bytes: Uint8Array) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashThrottleIp(ip: string | null): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ip ?? "unknown"),
  );
  return toHex(new Uint8Array(digest));
}

export async function getFailedRedeemAttempts(
  ipHash: string,
  windowStartsAt: Date,
): Promise<number> {
  const [row] = await db
    .select({ failedAttempts: publicCodeRedeemThrottle.failedAttempts })
    .from(publicCodeRedeemThrottle)
    .where(
      and(
        eq(publicCodeRedeemThrottle.ipHash, ipHash),
        eq(publicCodeRedeemThrottle.windowStartsAt, windowStartsAt),
      ),
    )
    .limit(1);
  return row?.failedAttempts ?? 0;
}

export async function recordFailedRedeemAttempt(
  ipHash: string,
  windowStartsAt: Date,
): Promise<void> {
  await db
    .insert(publicCodeRedeemThrottle)
    .values({ ipHash, windowStartsAt, failedAttempts: 1 })
    .onConflictDoUpdate({
      target: [
        publicCodeRedeemThrottle.ipHash,
        publicCodeRedeemThrottle.windowStartsAt,
      ],
      set: {
        failedAttempts: sql`${publicCodeRedeemThrottle.failedAttempts} + 1`,
        updatedAt: new Date(),
      },
    });
}
