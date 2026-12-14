import { rawEnv, readRuntimeConfig } from "@calibra-facil/config";

export function clientIp(c: ClientIpContext): string | null {
  const peer = remoteAddressOf(c.env);
  const hops = trustedProxyHops(c.env);
  if (hops === 0) return peer;

  const forwarded = (c.req.header("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  return forwarded[forwarded.length - hops] ?? peer;
}

export type ClientIpContext = {
  req: { header(name: string): string | undefined };
  env?: unknown;
};

function remoteAddressOf(env: unknown): string | null {
  if (env === null || typeof env !== "object") return null;
  const address = Reflect.get(env, "REMOTE_ADDRESS");
  return typeof address === "string" && address.length > 0 ? address : null;
}

function trustedProxyHops(env: unknown): number {
  const fromBinding =
    env !== null && typeof env === "object"
      ? Reflect.get(env, "TRUSTED_PROXY_HOPS")
      : undefined;
  const source = {
    TRUSTED_PROXY_HOPS:
      typeof fromBinding === "string"
        ? fromBinding
        : rawEnv().TRUSTED_PROXY_HOPS,
  };
  try {
    return readRuntimeConfig(source).trustedProxyHops;
  } catch {
    return 0;
  }
}
