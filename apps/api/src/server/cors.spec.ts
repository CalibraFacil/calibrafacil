import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { applyCors, getCorsOrigin } from "./cors";
import { applyOriginGuard } from "./origin-guard";
import type { Env } from "./env";

const ENV = {
  NODE_ENV: "production",
  APP_URL: "https://app.calibra.example",
  PORTAL_APP_URL: "https://portal.calibra.example",
  API_URL: "https://api.calibra.example",
  SITE_URL: "https://www.calibra.example",
  VERIFY_URL: "https://verify.calibra.example",
  BETTER_AUTH_SECRET: "test-secret-for-cors-only-0123456789",
  DATABASE_URL: "postgres://unused@localhost/unused",
};

function app() {
  const hono = new Hono<{ Bindings: Env }>();
  applyCors(hono);
  applyOriginGuard(hono);
  hono.get("/api/verify/x", (c) => c.json({ ok: true }));
  hono.post("/api/jobs", (c) => c.json({ ok: true }));
  return hono;
}

describe("CORS and the origin guard", () => {
  it("gives the app and the portal credentialed CORS", async () => {
    for (const origin of [ENV.APP_URL, ENV.PORTAL_APP_URL]) {
      const response = await app().request(
        "/api/verify/x",
        { headers: { origin } },
        ENV,
      );
      expect(response.headers.get("access-control-allow-origin")).toBe(origin);
      expect(response.headers.get("access-control-allow-credentials")).toBe(
        "true",
      );
    }
  });

  it("gives the marketing site and the verification page CORS without credentials", async () => {
    for (const origin of [ENV.SITE_URL, ENV.VERIFY_URL]) {
      const response = await app().request(
        "/api/verify/x",
        { headers: { origin } },
        ENV,
      );
      expect(response.headers.get("access-control-allow-origin")).toBe(origin);
      expect(response.headers.get("access-control-allow-credentials")).toBe(
        null,
      );
    }
  });

  it("refuses a cookie-bearing state change from the marketing site", async () => {
    const response = await app().request(
      "/api/jobs",
      {
        method: "POST",
        headers: { origin: ENV.SITE_URL, cookie: "lab.session_token=x" },
      },
      ENV,
    );
    expect(response.status).toBe(403);
    expect(await getCorsOrigin(ENV.SITE_URL, ENV)).toBeUndefined();
    expect(await getCorsOrigin(ENV.APP_URL, ENV)).toBe(ENV.APP_URL);
  });
});
