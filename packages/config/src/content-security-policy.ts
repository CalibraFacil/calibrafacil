import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const POLICY_LINE = /^(\s*Content-Security-Policy:)([^\r]*)(\r?)$/;

export class ApiUrlConfigurationError extends Error {
  constructor(apiUrl: string) {
    super(
      `VITE_API_URL is ${JSON.stringify(apiUrl)}: write an absolute http(s) address (https://api.example.com) or a path on the app's own origin (/api)`,
    );
    this.name = "ApiUrlConfigurationError";
  }
}

export function apiOriginOf(apiUrl: string | null | undefined): string | null {
  const text = apiUrl?.trim() ?? "";
  if (text === "" || text.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new ApiUrlConfigurationError(text);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ApiUrlConfigurationError(text);
  }
  return url.origin;
}

export function withApiOrigin(
  policy: string,
  apiUrl: string | null | undefined,
  appOrigin?: string,
): string {
  const origin = apiOriginOf(apiUrl);
  if (origin === null || origin === appOrigin) return policy;
  const directives = policy.split(";");
  const connect = directives.findIndex((directive) =>
    /^\s*connect-src(\s|$)/.test(directive),
  );
  if (connect === -1) {
    throw new Error(
      "The Content-Security-Policy has no connect-src directive to add the API's origin to",
    );
  }
  return directives
    .map((directive, index) => {
      if (index !== connect) return directive;
      const sources = directive.trim().split(/\s+/).slice(1);
      return sources.includes(origin) ? directive : `${directive} ${origin}`;
    })
    .join(";");
}

export function headersWithApiOrigin(
  headers: string,
  apiUrl: string | null | undefined,
): string {
  let found = false;
  const lines = headers.split("\n").map((line) => {
    const match = POLICY_LINE.exec(line);
    if (!match) return line;
    found = true;
    return `${match[1]}${withApiOrigin(match[2] ?? "", apiUrl)}${match[3]}`;
  });
  if (!found) {
    throw new Error("The headers file sends no Content-Security-Policy");
  }
  return lines.join("\n");
}

type ResolvedBuild = {
  root: string;
  env: Record<string, unknown>;
  build: { outDir: string };
};

export function contentSecurityPolicyForApi() {
  let headersFile: string | null = null;
  let apiUrl: string | undefined;
  return {
    name: "calibra-content-security-policy-for-api",
    apply: "build" as const,
    configResolved(config: ResolvedBuild) {
      const configured = config.env.VITE_API_URL;
      apiUrl = typeof configured === "string" ? configured : undefined;
      apiOriginOf(apiUrl);
      headersFile = resolve(config.root, config.build.outDir, "_headers");
    },
    closeBundle() {
      if (headersFile === null || !existsSync(headersFile)) return;
      const headers = readFileSync(headersFile, "utf8");
      writeFileSync(headersFile, headersWithApiOrigin(headers, apiUrl));
    },
  };
}
