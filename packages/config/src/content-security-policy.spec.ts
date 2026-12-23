import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  ApiUrlConfigurationError,
  apiOriginOf,
  contentSecurityPolicyForApi,
  headersWithApiOrigin,
  withApiOrigin,
} from "./content-security-policy";

const POLICY =
  "default-src 'self'; connect-src 'self' https://*.r2.cloudflarestorage.com; frame-src 'none'";

describe("the API's origin in the Content-Security-Policy", () => {
  it("leaves a same-origin API alone: no address, a path, or the app's own origin", () => {
    expect(withApiOrigin(POLICY, undefined)).toBe(POLICY);
    expect(withApiOrigin(POLICY, "")).toBe(POLICY);
    expect(withApiOrigin(POLICY, "/api")).toBe(POLICY);
    expect(
      withApiOrigin(
        POLICY,
        "https://app.example.com/api",
        "https://app.example.com",
      ),
    ).toBe(POLICY);
  });

  it("adds the origin of an API on another origin to connect-src, and nothing else", () => {
    expect(withApiOrigin(POLICY, "https://api.example.com/v1/")).toBe(
      "default-src 'self'; connect-src 'self' https://*.r2.cloudflarestorage.com https://api.example.com; frame-src 'none'",
    );
    const twice = withApiOrigin(
      withApiOrigin(POLICY, "https://api.example.com"),
      "https://api.example.com",
    );
    expect(twice.match(/api\.example\.com/g)).toHaveLength(1);
  });

  it("refuses an address that is neither absolute http(s) nor a path", () => {
    expect(() => apiOriginOf("api.example.com")).toThrow(
      ApiUrlConfigurationError,
    );
    expect(() => apiOriginOf("ftp://api.example.com")).toThrow(
      ApiUrlConfigurationError,
    );
  });

  it("refuses a policy with no connect-src rather than ship one that blocks the API", () => {
    expect(() =>
      withApiOrigin("default-src 'self'", "https://api.example.com"),
    ).toThrow(/connect-src/);
  });

  it("rewrites the policy line of a headers file and keeps the other headers", () => {
    const headers = `/*\n  X-Frame-Options: DENY\n  Content-Security-Policy: ${POLICY}\n`;
    expect(headersWithApiOrigin(headers, "https://api.example.com")).toBe(
      `/*\n  X-Frame-Options: DENY\n  Content-Security-Policy: ${withApiOrigin(POLICY, "https://api.example.com")}\n`,
    );
  });

  it("rewrites a headers file checked out with Windows line endings and keeps them", () => {
    const headers = `/*\r\n  Content-Security-Policy: ${POLICY}\r\n  X-Frame-Options: DENY\r\n`;
    expect(headersWithApiOrigin(headers, undefined)).toBe(headers);
    expect(headersWithApiOrigin(headers, "https://api.example.com")).toBe(
      `/*\r\n  Content-Security-Policy: ${withApiOrigin(POLICY, "https://api.example.com")}\r\n  X-Frame-Options: DENY\r\n`,
    );
  });

  it("the build step writes the built _headers for the configured API", () => {
    const root = mkdtempSync(join(tmpdir(), "csp-build-"));
    try {
      writeFileSync(
        join(root, "_headers"),
        `/*\n  Content-Security-Policy: ${POLICY}\n`,
      );
      const plugin = contentSecurityPolicyForApi();
      plugin.configResolved({
        root,
        env: { VITE_API_URL: "https://api.example.com" },
        build: { outDir: "." },
      });
      plugin.closeBundle();
      expect(readFileSync(join(root, "_headers"), "utf8")).toContain(
        "connect-src 'self' https://*.r2.cloudflarestorage.com https://api.example.com;",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("a build with a malformed VITE_API_URL stops before it ships", () => {
    expect(() =>
      contentSecurityPolicyForApi().configResolved({
        root: ".",
        env: { VITE_API_URL: "api.example.com" },
        build: { outDir: "dist" },
      }),
    ).toThrow(ApiUrlConfigurationError);
  });
});
