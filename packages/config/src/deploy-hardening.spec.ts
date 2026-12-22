import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { headersWithApiOrigin } from "./content-security-policy";

const repoRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

function read(path: string): string {
  return readFileSync(join(repoRoot, path), "utf8");
}

const INLINE_SCRIPT_TAG = /<script\b(?![^>]*\bsrc\s*=)[^>]*>/i;
const INLINE_SCRIPT =
  /<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi;

function composeServices(): Map<string, string> {
  const compose = read("deploy/compose.yaml");
  const body = compose.slice(compose.indexOf("\nservices:\n") + 1);
  const services = new Map<string, string>();
  let name: string | undefined;
  let lines: string[] = [];
  const flush = () => {
    if (name) services.set(name, lines.join("\n"));
  };
  for (const line of body.split("\n").slice(1)) {
    if (/^\S/.test(line)) break;
    const start = line.match(/^ {2}([a-z0-9-]+):\s*$/);
    if (start) {
      flush();
      name = start[1];
      lines = [];
    } else {
      lines.push(line);
    }
  }
  flush();
  return services;
}

function parsePolicy(policy: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const part of policy.split(";")) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) directives.set(name, sources);
  }
  return directives;
}

function caddyPolicy(snippet: string): Map<string, string[]> {
  const caddyfile = read("deploy/Caddyfile");
  const start = caddyfile.indexOf(`(${snippet}) {`);
  expect(start, `snippet ${snippet} in deploy/Caddyfile`).toBeGreaterThan(-1);
  const block = caddyfile.slice(start, caddyfile.indexOf("\n}\n", start));
  const match = block.match(/header Content-Security-Policy "([^"]+)"/);
  expect(match, `${snippet} sets Content-Security-Policy`).not.toBeNull();
  return parsePolicy(match?.[1] ?? "");
}

function headersFilePolicy(app: "web" | "portal"): Map<string, string[]> {
  const line = read(`apps/${app}/public/_headers`)
    .split("\n")
    .find((entry) => entry.trim().startsWith("Content-Security-Policy:"));
  expect(line, `apps/${app}/public/_headers has a policy`).toBeDefined();
  return parsePolicy((line ?? "").replace(/^\s*Content-Security-Policy:/, ""));
}

describe("deploy/compose.yaml hardening", () => {
  const services = composeServices();

  it("lists the services this check expects", () => {
    expect([...services.keys()].sort()).toEqual(
      [
        "api",
        "backup",
        "caddy",
        "gotenberg",
        "init",
        "mailpit",
        "portal",
        "postgres",
        "s3",
        "web",
        "worker",
      ].sort(),
    );
  });

  it.each([...composeServices().keys()])(
    "%s rotates its logs, has a memory limit and a restart policy",
    (name) => {
      const service = services.get(name) ?? "";
      expect(service).toMatch(/^ {4}logging: \*logging$/m);
      expect(service).toMatch(
        /^ {4}mem_limit: \$\{MEM_LIMIT_[A-Z0-9]+:-[0-9]+[mg]\}$/m,
      );
      expect(service).toMatch(/^ {4}restart: /m);
    },
  );

  it.each([
    "api",
    "worker",
    "web",
    "portal",
    "postgres",
    "gotenberg",
    "caddy",
    "s3",
  ])("%s has a healthcheck", (name) => {
    expect(services.get(name)).toMatch(/^ {4}healthcheck:$/m);
  });

  it.each(["init", "api", "worker", "web", "portal"])(
    "%s drops every Linux capability and cannot gain privileges",
    (name) => {
      expect(services.get(name)).toMatch(/^ {4}<<: \*hardened$/m);
    },
  );

  it("the shared logging block rotates with json-file", () => {
    const compose = read("deploy/compose.yaml");
    expect(compose).toMatch(
      /x-logging: &logging\n {2}driver: json-file\n {2}options:\n {4}max-size: \$\{LOG_MAX_SIZE:-[0-9]+[mg]\}\n {4}max-file: \$\{LOG_MAX_FILE:-[0-9]+\}/,
    );
  });

  it("the worker healthcheck reads the file the worker touches", () => {
    const heartbeat = read("apps/worker/src/heartbeat.ts");
    const path = heartbeat.match(/join\(tmpdir\(\), "([^"]+)"\)/)?.[1];
    expect(path).toBeDefined();
    expect(services.get("worker")).toContain(`/tmp/${path}`);
  });
});

describe("the app images run as an unprivileged user", () => {
  it.each(["Dockerfile.api", "Dockerfile.worker", "Dockerfile.static"])(
    "%s ends with USER bun before its command",
    (file) => {
      const stages = read(file).split(/^FROM /m);
      const last = stages[stages.length - 1] ?? "";
      const user = last.lastIndexOf("\nUSER bun\n");
      expect(
        user,
        `${file} switches to USER bun in its final stage`,
      ).toBeGreaterThan(-1);
      expect(user).toBeLessThan(last.indexOf("\nCMD "));
    },
  );
});

function beyondSelfAndHashes(sources: readonly string[]): string[] {
  return sources.filter(
    (source) => !source.startsWith("'sha256-") && source !== "'self'",
  );
}

describe("deploy/Caddyfile", () => {
  const caddyfile = read("deploy/Caddyfile");

  it("blocks /api/cron outside the proxy, before the API is proxied, on both app addresses", () => {
    expect(caddyfile).toMatch(/@cron path \/api\/cron \/api\/cron\/\*/);
    expect(caddyfile).toMatch(/handle @cron \{\n\s+respond 404/);
    for (const address of ["{$APP_URL}", "{$PORTAL_URL}"]) {
      const site = caddyfile.slice(caddyfile.indexOf(`\n${address} {`));
      const body = site.slice(0, site.indexOf("\n}\n"));
      expect(body, `${address} imports block_cron`).toContain(
        "import block_cron",
      );
      expect(body.indexOf("import block_cron")).toBeLessThan(
        body.indexOf("handle /api/*"),
      );
    }
  });

  it("sends the transport and browser security headers on every address", () => {
    const common = caddyfile.slice(
      caddyfile.indexOf("(common) {"),
      caddyfile.indexOf("\n}\n", caddyfile.indexOf("(common) {")),
    );
    for (const header of [
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]) {
      expect(common, header).toContain(header);
    }
  });

  it.each([
    ["csp_web", "web", ["'wasm-unsafe-eval'"]],
    ["csp_portal", "portal", []],
  ] as const)(
    "%s: scripts are same-origin, WebAssembly only where the engine runs, framing and plugins are off, nothing is looser than _headers",
    (snippet, app, engineSources) => {
      const policy = caddyPolicy(snippet);
      const hosted = headersFilePolicy(app);

      const scripts = policy.get("script-src") ?? [];
      expect(scripts).toContain("'self'");
      expect(scripts).not.toContain("'unsafe-inline'");
      expect(scripts).not.toContain("'unsafe-eval'");
      expect(beyondSelfAndHashes(scripts)).toEqual(engineSources);

      const hostedScripts = hosted.get("script-src") ?? [];
      expect(hostedScripts).toContain("'self'");
      expect(hostedScripts).not.toContain("'unsafe-inline'");
      expect(hostedScripts).not.toContain("'unsafe-eval'");
      expect(beyondSelfAndHashes(hostedScripts)).toEqual(engineSources);

      expect(policy.get("default-src")).toEqual(["'self'"]);
      expect(policy.get("object-src")).toEqual(["'none'"]);
      expect(policy.get("frame-ancestors")).toEqual(["'none'"]);
      expect(policy.get("base-uri")).toEqual(["'self'"]);

      for (const name of [
        "default-src",
        "object-src",
        "frame-ancestors",
        "base-uri",
        "style-src",
        "font-src",
      ]) {
        expect(policy.get(name), name).toEqual(hosted.get(name));
      }
      expect(policy.get("img-src")).toEqual(
        expect.arrayContaining(hosted.get("img-src") ?? []),
      );
      expect(policy.get("connect-src")).toContain("{$FILES_URL}");
    },
  );

  it("the lab app may frame the certificate preview from the file-storage address", () => {
    expect(caddyPolicy("csp_web").get("frame-src")).toContain("{$FILES_URL}");
  });

  it("the portal CSP pins the hash of the inline theme script of its index.html", () => {
    const html = read("apps/portal/index.html");
    const inline = [...html.matchAll(INLINE_SCRIPT)];
    expect(inline).toHaveLength(1);
    const hash = createHash("sha256")
      .update(inline[0]?.[1] ?? "")
      .digest("base64");
    expect(caddyPolicy("csp_portal").get("script-src")).toContain(
      `'sha256-${hash}'`,
    );
  });

  it("the lab app's index.html has no inline script the policy would block", () => {
    expect(read("apps/web/index.html")).not.toMatch(INLINE_SCRIPT_TAG);
  });
});

describe("the hosted policy and an API on another origin", () => {
  it.each(["web", "portal"] as const)(
    "apps/%s/public/_headers connects to its own origin only, and the build adds exactly the configured API origin",
    (app) => {
      const hosted = headersFilePolicy(app);
      const connect = hosted.get("connect-src") ?? [];
      expect(connect[0]).toBe("'self'");
      expect(connect.every((source) => !source.includes("api."))).toBe(true);
      const built = parsePolicy(
        (
          headersWithApiOrigin(
            read(`apps/${app}/public/_headers`),
            "https://api.example.com",
          )
            .split("\n")
            .find((line) =>
              line.trim().startsWith("Content-Security-Policy:"),
            ) ?? ""
        ).replace(/^\s*Content-Security-Policy:/, ""),
      );
      expect(built.get("connect-src")).toEqual([
        ...connect,
        "https://api.example.com",
      ]);
      for (const [name, sources] of hosted) {
        if (name !== "connect-src")
          expect(built.get(name), name).toEqual(sources);
      }
    },
  );

  it.each(["web", "portal"] as const)(
    "apps/%s builds its _headers through the step that adds the API origin",
    (app) => {
      expect(read(`apps/${app}/vite.config.ts`)).toContain(
        "contentSecurityPolicyForApi()",
      );
    },
  );
});

describe("apps/web/index.html", () => {
  it("pins theme-init.js by the real sha256 of the file (editing the script without re-hashing blocks the theme)", () => {
    const html = read("apps/web/index.html");
    const tag = html.match(
      /<script\s+src="\/theme-init\.js"\s+integrity="sha256-([^"]+)"/,
    );
    expect(
      tag,
      "index.html loads theme-init.js with an integrity hash",
    ).not.toBeNull();

    const actual = createHash("sha256")
      .update(readFileSync(join(repoRoot, "apps/web/public/theme-init.js")))
      .digest("base64");
    expect(tag?.[1]).toBe(actual);
  });
});
