import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { CLIENT_ADDRESS_HEADER } from "@calibra-facil/auth/surfaces";
import { withClientAddress } from "./auth-routes";
import type { Env } from "./env";

async function forwarded(headers: Record<string, string>, env: object) {
  const app = new Hono<{ Bindings: Env }>();
  app.get("/probe", (c) =>
    c.json({
      address: withClientAddress(c).headers.get(CLIENT_ADDRESS_HEADER),
    }),
  );
  const response = await app.request("/probe", { headers }, env);
  return (await response.json()).address;
}

describe("the client address handed to Better Auth", () => {
  it("replaces a value the client sent with the connection's address", async () => {
    expect(
      await forwarded(
        { [CLIENT_ADDRESS_HEADER]: "198.51.100.7" },
        { REMOTE_ADDRESS: "203.0.113.9", TRUSTED_PROXY_HOPS: "0" },
      ),
    ).toBe("203.0.113.9");
  });

  it("takes the hop TRUSTED_PROXY_HOPS points at, not the leftmost forwarded entry", async () => {
    expect(
      await forwarded(
        {
          [CLIENT_ADDRESS_HEADER]: "198.51.100.7",
          "x-forwarded-for": "198.51.100.1, 192.0.2.44, 10.0.0.2",
        },
        { REMOTE_ADDRESS: "10.0.0.3", TRUSTED_PROXY_HOPS: "2" },
      ),
    ).toBe("192.0.2.44");
  });

  it("drops a client-sent value when no address can be resolved", async () => {
    expect(
      await forwarded({ [CLIENT_ADDRESS_HEADER]: "198.51.100.7" }, {}),
    ).toBeNull();
  });
});
