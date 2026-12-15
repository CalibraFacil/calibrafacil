import { rootCertificates } from "node:tls";
import type * as pkijs from "pkijs";

import {
  getIcpBrasilTrustAnchors,
  parsePemCertificates,
} from "./chain-validation.js";
import {
  resolveSigningTrustAnchors,
  type TrustStoreEnv,
} from "./credential-validation.js";
import { shippedEuTrustAnchors } from "./eu-trust-list/anchors.js";

export type TrustFramework = "icp_brasil" | "eu_trusted_list" | "public_roots";

let publicRoots: pkijs.Certificate[] | null = null;

function systemRoots(): pkijs.Certificate[] {
  publicRoots ??= parsePemCertificates(rootCertificates.join("\n"));
  return publicRoots;
}

export function trustAnchorsFor(
  framework: TrustFramework,
  env: TrustStoreEnv = {},
): pkijs.Certificate[] {
  if (framework === "icp_brasil") return resolveSigningTrustAnchors(env);
  const eu = shippedEuTrustAnchors().map((anchor) => anchor.certificate);
  if (framework === "eu_trusted_list") return eu;
  const operator = env.SIGNING_TRUST_STORE_FILE?.trim()
    ? resolveSigningTrustAnchors(env)
    : [];
  return [...eu, ...systemRoots(), ...getIcpBrasilTrustAnchors(), ...operator];
}
