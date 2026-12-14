import { readOutboundConfig, readRuntimeConfig } from "@calibra-facil/config";
import {
  classifyParsedIp,
  isIpInCidr,
  parseCidr,
  parseIp,
  unwrapIpv4,
  type ParsedCidr,
} from "./ip-range";

export interface OutboundPolicy {
  readonly allowInsecureHttp: boolean;
  readonly allowedHosts: readonly string[];
  readonly allowedHostSuffixes: readonly string[];
  readonly allowedRanges: readonly ParsedCidr[];
}

export interface OutboundPolicyInput {
  readonly allowInsecureHttp?: boolean;
  readonly allowPrivateHosts?: readonly string[];
}

export function normalizeHostname(hostname: string): string {
  const lower = hostname.trim().toLowerCase();
  const unbracketed =
    lower.startsWith("[") && lower.endsWith("]") ? lower.slice(1, -1) : lower;
  return unbracketed.endsWith(".") ? unbracketed.slice(0, -1) : unbracketed;
}

export function buildOutboundPolicy(
  input: OutboundPolicyInput = {},
  onInvalidEntry: (entry: string) => void = () => {},
): OutboundPolicy {
  const allowedHosts: string[] = [];
  const allowedHostSuffixes: string[] = [];
  const allowedRanges: ParsedCidr[] = [];

  for (const raw of input.allowPrivateHosts ?? []) {
    const entry = normalizeHostname(raw);
    if (entry === "") continue;
    if (entry.startsWith("*.")) {
      const suffix = entry.slice(1);
      if (/^\.[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(suffix)) {
        allowedHostSuffixes.push(suffix);
      } else {
        onInvalidEntry(raw);
      }
      continue;
    }
    const range = parseCidr(entry);
    if (range) {
      allowedRanges.push(range);
      continue;
    }
    if (
      /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(entry) &&
      !/^[\d.]+$/.test(entry)
    ) {
      allowedHosts.push(entry);
      continue;
    }
    onInvalidEntry(raw);
  }

  return {
    allowInsecureHttp: input.allowInsecureHttp ?? false,
    allowedHosts,
    allowedHostSuffixes,
    allowedRanges,
  };
}

export function readOutboundPolicy(): OutboundPolicy {
  const config = readOutboundConfig();
  return buildOutboundPolicy(
    {
      allowInsecureHttp:
        config.allowInsecureHttp || !readRuntimeConfig().isProduction,
      allowPrivateHosts: config.allowPrivateHosts,
    },
    (entry) => {
      console.warn(
        `[outbound] ignoring unusable OUTBOUND_ALLOW_PRIVATE_HOSTS entry ${JSON.stringify(entry)}`,
      );
    },
  );
}

function isHostAllowed(policy: OutboundPolicy, hostname: string): boolean {
  const host = normalizeHostname(hostname);
  if (policy.allowedHosts.includes(host)) return true;
  if (policy.allowedHostSuffixes.some((suffix) => host.endsWith(suffix))) {
    return true;
  }
  const ip = parseIp(host);
  return ip ? isAddressInAllowedRanges(policy, ip) : false;
}

function isAddressInAllowedRanges(
  policy: OutboundPolicy,
  ip: NonNullable<ReturnType<typeof parseIp>>,
): boolean {
  const inner = unwrapIpv4(ip);
  return policy.allowedRanges.some(
    (range) =>
      isIpInCidr(ip, range) || (inner !== null && isIpInCidr(inner, range)),
  );
}

export type OutboundAddressVerdict =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: string };

export function judgeOutboundAddress(
  policy: OutboundPolicy,
  hostname: string,
  address: string,
): OutboundAddressVerdict {
  const ip = parseIp(address);
  if (!ip) return { allowed: false, reason: "not a valid IP address" };
  const classification = classifyParsedIp(ip);
  if (classification.kind === "public") return { allowed: true };
  if (isHostAllowed(policy, hostname) || isAddressInAllowedRanges(policy, ip)) {
    return { allowed: true };
  }
  return { allowed: false, reason: classification.reason };
}

export type OutboundUrlCheck =
  | { readonly ok: true; readonly url: URL }
  | {
      readonly ok: false;
      readonly code: "invalid_url" | "blocked_address";
      readonly reason: string;
      readonly detail?: string;
    };

export function checkOutboundUrl(
  value: string | URL,
  policy: OutboundPolicy,
): OutboundUrlCheck {
  let url: URL;
  try {
    url = typeof value === "string" ? new URL(value) : new URL(value.href);
  } catch {
    return { ok: false, code: "invalid_url", reason: "URL inválida" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return {
      ok: false,
      code: "invalid_url",
      reason: "Somente URLs http(s) são permitidas",
    };
  }
  if (url.protocol === "http:" && !policy.allowInsecureHttp) {
    return { ok: false, code: "invalid_url", reason: "A URL deve usar https" };
  }
  if (url.username !== "" || url.password !== "") {
    return {
      ok: false,
      code: "invalid_url",
      reason: "A URL não pode conter credenciais",
    };
  }
  const host = normalizeHostname(url.hostname);
  if (host === "")
    return { ok: false, code: "invalid_url", reason: "URL sem host" };

  const ip = parseIp(host);
  if (ip) {
    const verdict = judgeOutboundAddress(policy, host, host);
    if (!verdict.allowed) {
      return {
        ok: false,
        code: "blocked_address",
        reason: "Endereço não permitido",
        detail: verdict.reason,
      };
    }
  } else if (
    (host === "localhost" || host.endsWith(".localhost")) &&
    !isHostAllowed(policy, host)
  ) {
    return {
      ok: false,
      code: "blocked_address",
      reason: "Endereço não permitido",
      detail: "loopback",
    };
  }
  return { ok: true, url };
}
