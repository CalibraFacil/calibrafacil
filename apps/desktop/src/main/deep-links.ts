import { isUnsafeDeepLinkPath } from "./deep-link-path";

export const desktopDeepLinkScheme = "calibrafacil";

export type DeepLinkResolution =
  | { ok: true; path: string }
  | { ok: false; reason: DeepLinkRejection };

export type DeepLinkRejection =
  | "not-a-url"
  | "wrong-scheme"
  | "empty-path"
  | "unsafe-path";

export function resolveDeepLink(rawUrl: string): DeepLinkResolution {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "not-a-url" };
  }

  if (url.protocol !== `${desktopDeepLinkScheme}:`) {
    return { ok: false, reason: "wrong-scheme" };
  }

  const path = normalizePath(`${url.host}${url.pathname}`);
  if (!path) return { ok: false, reason: "empty-path" };

  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return { ok: false, reason: "unsafe-path" };
  }

  if (isUnsafeDeepLinkPath(decoded)) {
    return { ok: false, reason: "unsafe-path" };
  }

  return { ok: true, path: `${path}${url.search}${url.hash}` };
}

function normalizePath(value: string) {
  const trimmed = value.replace(/\/{2,}/g, "/").replace(/^\/+|\/+$/g, "");
  if (!trimmed) return null;

  return `/${trimmed}`;
}

export function findDeepLinkInArgv(argv: readonly string[]): string | null {
  for (let index = argv.length - 1; index >= 0; index -= 1) {
    const candidate = argv[index];
    if (
      typeof candidate === "string" &&
      candidate.toLowerCase().startsWith(`${desktopDeepLinkScheme}://`)
    ) {
      return candidate;
    }
  }

  return null;
}

const rejectionMessages = {
  "not-a-url": "O link recebido não é um endereço válido.",
  "wrong-scheme": "O link recebido não pertence ao CalibraFácil.",
  "empty-path": "O link recebido não aponta para nenhuma tela.",
  "unsafe-path": "O link recebido foi bloqueado por segurança.",
} as const satisfies Record<DeepLinkRejection, string>;

export function describeDeepLinkRejection(reason: DeepLinkRejection) {
  return rejectionMessages[reason];
}
