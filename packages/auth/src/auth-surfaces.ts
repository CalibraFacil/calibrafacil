import { createHash } from "node:crypto";

export type AuthSurface = "lab" | "portal";

export const AUTH_SURFACES: readonly AuthSurface[] = ["lab", "portal"];

export const CLIENT_ADDRESS_HEADER = "x-calibra-client-address";

type SurfaceStore = {
  sessionModel: "session" | "portalSession";
  verificationModel: "verification" | "portalVerification";
  cookieCacheVersion: string;
};

export const SURFACE_STORES: Readonly<Record<AuthSurface, SurfaceStore>> = {
  lab: {
    sessionModel: "session",
    verificationModel: "verification",
    cookieCacheVersion: "lab-1",
  },
  portal: {
    sessionModel: "portalSession",
    verificationModel: "portalVerification",
    cookieCacheVersion: "portal-1",
  },
};

export function hashMagicLinkToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("base64url");
}

export function magicLinkVerificationIdentifier(token: string): string {
  return `magic-link:${hashMagicLinkToken(token)}`;
}
