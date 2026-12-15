import { trustListsForCountry } from "@calibra-facil/shared/signing-profile";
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
import {
  shippedTrustListAnchors,
  type TrustListAnchor,
} from "./trust-lists.js";

export type TrustFramework = "icp_brasil" | "eu_trusted_list" | "public_roots";

export interface TrustScope {
  country?: string | null;
}

let publicRoots: pkijs.Certificate[] | null = null;

function systemRoots(): pkijs.Certificate[] {
  publicRoots ??= parsePemCertificates(rootCertificates.join("\n"));
  return publicRoots;
}

export function trustListAnchorsFor(
  framework: TrustFramework,
  scope: TrustScope = {},
): TrustListAnchor[] {
  if (framework === "icp_brasil") return [];
  return shippedTrustListAnchors(trustListsForCountry(scope.country).lists);
}

export function trustAnchorsFor(
  framework: TrustFramework,
  env: TrustStoreEnv = {},
  scope: TrustScope = {},
): pkijs.Certificate[] {
  if (framework === "icp_brasil") return resolveSigningTrustAnchors(env);
  const listed = trustListAnchorsFor(framework, scope).map(
    (anchor) => anchor.certificate,
  );
  if (framework === "eu_trusted_list") return listed;
  const operator = env.SIGNING_TRUST_STORE_FILE?.trim()
    ? resolveSigningTrustAnchors(env)
    : [];
  return [
    ...listed,
    ...systemRoots(),
    ...getIcpBrasilTrustAnchors(),
    ...operator,
  ];
}
