import { createHmac, timingSafeEqual } from "node:crypto";
import { isRecord } from "@calibra-facil/shared/record";

const SVIX_PREFIX = "whsec_";
const DEFAULT_TOLERANCE_SECONDS = 5 * 60;

export interface ResendSignatureInput {
  secret: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  body: string;
  now?: Date;
  toleranceSeconds?: number;
}

function svixSecretKey(secret: string): Buffer | null {
  const raw = secret.startsWith(SVIX_PREFIX)
    ? secret.slice(SVIX_PREFIX.length)
    : secret;
  if (!raw) return null;
  const bytes = Buffer.from(raw, "base64");
  return bytes.length > 0 ? bytes : null;
}

function timestampWithinTolerance(
  svixTimestamp: string,
  now: Date,
  toleranceSeconds: number,
): boolean {
  const ts = Number(svixTimestamp);
  if (!Number.isFinite(ts)) return false;
  const nowSeconds = Math.floor(now.getTime() / 1000);
  return Math.abs(nowSeconds - ts) <= toleranceSeconds;
}

export function verifyResendSignature(input: ResendSignatureInput): boolean {
  const { secret, svixId, svixTimestamp, svixSignature, body } = input;
  if (!secret || !svixId || !svixTimestamp || !svixSignature) return false;

  const tolerance = input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (
    !timestampWithinTolerance(svixTimestamp, input.now ?? new Date(), tolerance)
  ) {
    return false;
  }

  const key = svixSecretKey(secret);
  if (!key) return false;

  const expected = createHmac("sha256", key)
    .update(`${svixId}.${svixTimestamp}.${body}`)
    .digest();

  for (const entry of svixSignature.split(" ")) {
    const separatorIndex = entry.indexOf(",");
    if (separatorIndex === -1) continue;
    const version = entry.slice(0, separatorIndex);
    const candidate = entry.slice(separatorIndex + 1);
    if (version !== "v1" || !candidate) continue;

    const candidateBytes = Buffer.from(candidate, "base64");
    if (
      candidateBytes.length === expected.length &&
      timingSafeEqual(candidateBytes, expected)
    ) {
      return true;
    }
  }

  return false;
}

export interface ResendEvent {
  type: string;
  data: Record<string, unknown>;
}

export function parseResendEvent(payload: unknown): ResendEvent | null {
  if (!isRecord(payload)) return null;
  const type = payload.type;
  if (typeof type !== "string") return null;
  return { type, data: isRecord(payload.data) ? payload.data : {} };
}

export function resendEventRecipients(data: Record<string, unknown>): string[] {
  const to = data.to;
  if (typeof to === "string") return [to];
  if (Array.isArray(to)) {
    return to.filter((value): value is string => typeof value === "string");
  }
  return [];
}

export function resendBounceIsHard(data: Record<string, unknown>): boolean {
  const bounce = isRecord(data.bounce) ? data.bounce : undefined;
  const type = bounce?.type;
  return typeof type === "string" && type.toLowerCase() === "permanent";
}
