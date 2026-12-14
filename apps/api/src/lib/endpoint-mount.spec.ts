import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { endpoint, noContent, routeId } from "@calibra-facil/contracts";

import { DomainError } from "./domain-errors";
import { mount } from "./endpoint-mount";

const recordLookups = vi.hoisted(() => {
  const calls: unknown[][] = [];
  return { calls, known: new Map<string, number>() };
});
vi.mock("./record-refs", () => ({
  resolveRecordPublicId: async (
    kind: string,
    publicId: string,
    organizationId: string,
  ) => {
    recordLookups.calls.push([kind, publicId, organizationId]);
    return (
      recordLookups.known.get(`${organizationId}:${kind}:${publicId}`) ?? null
    );
  },
}));

const permissionCalls = vi.hoisted(() => {
  const log: unknown[] = [];
  const trace: string[] = [];
  return { log, trace };
});
vi.mock("../middleware/permission", () => ({
  withLabPermission: (permission: unknown) => {
    permissionCalls.log.push(permission);
    return [
      async (_c: unknown, next: () => Promise<void>) => {
        permissionCalls.trace.push("permission");
        await next();
      },
    ];
  },
}));

const itemSchema = z.object({ id: z.number(), name: z.string() });

const endpoints = {
  list: endpoint({
    method: "get",
    path: "/api/things",
    query: z.object({
      page: z.coerce.number().min(1).default(1),
      query: z.string().optional(),
    }),
    response: z.object({ data: z.array(itemSchema), page: z.number() }),
    failure: "Falha ao listar",
    policy: "local-first-read-through-sync",
  }),
  create: endpoint({
    method: "post",
    path: "/api/things",
    body: z.object({ name: z.string().min(2) }),
    response: itemSchema,
    status: 201,
    failure: "Falha ao criar",
    policy: "cloud-only",
    desktopLabel: "Coisas",
  }),
  get: endpoint({
    method: "get",
    path: "/api/things/:id",
    response: itemSchema,
    failure: "Falha ao carregar",
    policy: "cloud-only",
    desktopLabel: "Coisas",
  }),
  getTyped: endpoint({
    method: "get",
    path: "/api/things/typed/:id",
    params: z.object({ id: routeId }),
    response: itemSchema,
    failure: "Falha ao carregar",
    policy: "cloud-only",
    desktopLabel: "Coisas",
  }),
  broken: endpoint({
    method: "get",
    path: "/api/things/:id/broken",
    response: itemSchema,
    failure: "Falha",
    policy: "cloud-only",
    desktopLabel: "Coisas",
  }),
  remove: endpoint({
    method: "delete",
    path: "/api/things/:id",
    response: noContent,
    status: 204,
    failure: "Falha ao remover",
    policy: "cloud-only",
    desktopLabel: "Coisas",
  }),
  teapot: endpoint({
    method: "get",
    path: "/api/things/:id/teapot",
    response: itemSchema,
    failure: "Falha",
    policy: "cloud-only",
    desktopLabel: "Coisas",
  }),
};

function buildRouter() {
  const calls: string[] = [];
  const guard = createMiddleware(async (c, next) => {
    calls.push("guard");
    if (c.req.header("x-deny")) return c.json({ error: "denied" }, 403);
    await next();
  });
  const router = new Hono();
  mount(router, "/api/things", endpoints.list, [guard], async (_c, input) => ({
    data: [{ id: 1, name: input.query.query ?? "all" }],
    page: input.query.page,
  }));
  mount(
    router,
    "/api/things",
    endpoints.create,
    [guard],
    async (_c, input) => ({
      id: 7,
      name: input.body.name,
    }),
  );
  mount(router, "/api/things", endpoints.getTyped, [], async (_c, input) => ({
    id: input.params.id,
    name: "typed",
  }));
  mount(router, "/api/things", endpoints.get, [guard], async (_c, input) => ({
    id: Number(input.params.id),
    name: "thing",
  }));
  mount(router, "/api/things", endpoints.broken, [], async () =>
    // @ts-expect-error
    ({ id: "not-a-number", name: "x" }),
  );
  mount(router, "/api/things", endpoints.remove, [], async () => undefined);
  mount(router, "/api/things", endpoints.teapot, [], async (c) =>
    c.json({ error: "bad gateway" }, 502),
  );
  return { router: new Hono().route("/api/things", router), calls };
}

describe("mount", () => {
  it("serves the definition's method and path, with the validated query typed", async () => {
    const { router, calls } = buildRouter();

    const response = await router.request("/api/things?page=3&query=abc");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [{ id: 1, name: "abc" }],
      page: 3,
    });
    expect(calls).toEqual(["guard"]);
  });

  it("answers a 204 without a body when the definition says so", async () => {
    const { router } = buildRouter();

    const response = await router.request("/api/things/7", {
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });

  it("applies the schema defaults of the query", async () => {
    const { router } = buildRouter();

    const body = await (await router.request("/api/things")).json();

    expect(body).toEqual({ data: [{ id: 1, name: "all" }], page: 1 });
  });

  it("answers the definition's success status and passes the body typed", async () => {
    const { router } = buildRouter();

    const response = await router.request("/api/things", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "novo" }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: 7, name: "novo" });
  });

  it("passes the path params", async () => {
    const { router } = buildRouter();

    const body = await (await router.request("/api/things/42")).json();

    expect(body).toEqual({ id: 42, name: "thing" });
  });

  it("parses the path params with the definition's params schema", async () => {
    const { router } = buildRouter();

    const ok = await router.request("/api/things/typed/42");
    expect(await ok.json()).toEqual({ id: 42, name: "typed" });
    expect((await router.request("/api/things/typed/abc")).status).toBe(400);
  });

  it("rejects an invalid query or body with 400 before the handler runs", async () => {
    const { router } = buildRouter();

    expect((await router.request("/api/things?page=0")).status).toBe(400);
    const invalidBody = await router.request("/api/things", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "x" }),
    });
    expect(invalidBody.status).toBe(400);
  });

  it("runs the middleware first", async () => {
    const { router } = buildRouter();

    const response = await router.request("/api/things", {
      headers: { "x-deny": "1" },
    });

    expect(response.status).toBe(403);
  });

  it("fails a success body that does not match the response schema (development and tests)", async () => {
    const { router } = buildRouter();

    const response = await router.request("/api/things/1/broken");

    expect(response.status).toBe(500);
  });

  it("lets a handler answer with a ready Response for a status the definition does not describe", async () => {
    const { router } = buildRouter();

    const response = await router.request("/api/things/1/teapot");

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "bad gateway" });
  });

  it("refuses a definition whose path is outside the prefix", () => {
    expect(() =>
      mount(new Hono(), "/api/other", endpoints.list, [], async () => ({
        data: [],
        page: 1,
      })),
    ).toThrow(/cannot be mounted under \/api\/other/);
  });

  describe("the definition's permission", () => {
    const guarded = endpoint({
      method: "post",
      path: "/api/things/guarded",
      body: z.object({ name: z.string().min(2) }),
      response: itemSchema,
      failure: "Falha",
      policy: "cloud-only",
      desktopLabel: "Coisas",
      permission: { client: ["create"] },
    });

    it("is applied as withLabPermission, before the route's middleware and the validators", async () => {
      permissionCalls.log.length = 0;
      permissionCalls.trace.length = 0;
      const router = new Hono();
      const extra = createMiddleware(async (_c, next) => {
        permissionCalls.trace.push("extra");
        await next();
      });
      mount(router, "/api/things", guarded, [extra], async (_c, input) => ({
        id: 1,
        name: input.body.name,
      }));

      expect(permissionCalls.log).toEqual([{ client: ["create"] }]);
      const refused = await new Hono()
        .route("/api/things", router)
        .request("/api/things/guarded", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "x" }),
        });
      expect(refused.status).toBe(400);
      expect(permissionCalls.trace).toEqual(["permission", "extra"]);
    });

    it("also works without any other middleware (the 4-argument form)", async () => {
      permissionCalls.trace.length = 0;
      const router = new Hono();
      mount(router, "/api/things", guarded, async (_c, input) => ({
        id: 1,
        name: input.body.name,
      }));

      const response = await new Hono()
        .route("/api/things", router)
        .request("/api/things/guarded", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "novo" }),
        });
      expect(response.status).toBe(200);
      expect(permissionCalls.trace).toEqual(["permission"]);
    });

    it("adds no guard when the definition has no permission", () => {
      permissionCalls.log.length = 0;
      mount(new Hono(), "/api/things", endpoints.list, [], async () => ({
        data: [],
        page: 1,
      }));
      expect(permissionCalls.log).toEqual([]);
    });

    it("refuses, when the route is registered, a permission the access statements do not have", () => {
      const unknownResource = { ...guarded, permission: { nothing: ["read"] } };
      const unknownAction = { ...guarded, permission: { client: ["fly"] } };
      for (const def of [unknownResource, unknownAction]) {
        expect(() =>
          mount(new Hono(), "/api/things", def, async () => ({
            id: 1,
            name: "x",
          })),
        ).toThrow(/not an access-control statement/);
      }
    });
  });
});

describe("record public ids in the path", () => {
  const REQUEST_PUBLIC_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const JOB_PUBLIC_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

  const recordEndpoints = {
    request: endpoint({
      method: "get",
      path: "/api/calibration-requests/:id",
      params: z.object({ id: routeId }),
      response: itemSchema,
      failure: "Falha",
      policy: "cloud-only",
      desktopLabel: "Solicitações",
    }),
    jobAction: endpoint({
      method: "post",
      path: "/api/jobs/:id/approve",
      response: itemSchema,
      failure: "Falha",
      policy: "cloud-only",
      desktopLabel: "Calibrações",
    }),
  };

  function buildRecordRouter(organizationId: string | null) {
    recordLookups.calls.length = 0;
    const member = createMiddleware(async (c, next) => {
      if (organizationId) c.set("member", { organizationId });
      await next();
    });
    const requests = new Hono();
    mount(
      requests,
      "/api/calibration-requests",
      recordEndpoints.request,
      [member],
      async (_c, input) => ({ id: input.params.id, name: "request" }),
    );
    const jobs = new Hono();
    mount(
      jobs,
      "/api/jobs",
      recordEndpoints.jobAction,
      [member],
      async (_c, input) => ({ id: Number(input.params.id), name: "job" }),
    );
    const app = new Hono()
      .route("/api/calibration-requests", requests)
      .route("/api/jobs", jobs);
    app.onError((error, c) =>
      error instanceof DomainError
        ? c.json({ code: error.code }, error.status)
        : c.json({ error: String(error) }, 500),
    );
    return app;
  }

  it("resolves a public id to the record's id, inside the member's lab", async () => {
    recordLookups.known.set(
      `lab-a:calibration_request:${REQUEST_PUBLIC_ID}`,
      2,
    );
    const app = buildRecordRouter("lab-a");

    const response = await app.request(
      `/api/calibration-requests/${REQUEST_PUBLIC_ID}`,
    );

    expect(await response.json()).toEqual({ id: 2, name: "request" });
    expect(recordLookups.calls).toEqual([
      ["calibration_request", REQUEST_PUBLIC_ID, "lab-a"],
    ]);
  });

  it("resolves the record param of a sub-resource path without a params schema", async () => {
    recordLookups.known.set(`lab-a:calibration_job:${JOB_PUBLIC_ID}`, 31);
    const app = buildRecordRouter("lab-a");

    const response = await app.request(`/api/jobs/${JOB_PUBLIC_ID}/approve`, {
      method: "POST",
    });

    expect(await response.json()).toEqual({ id: 31, name: "job" });
  });

  it("keeps accepting a numeric id without a lookup", async () => {
    const app = buildRecordRouter("lab-a");

    const response = await app.request("/api/calibration-requests/2");

    expect(await response.json()).toEqual({ id: 2, name: "request" });
    expect(recordLookups.calls).toEqual([]);
  });

  it("answers 404 for a public id of another lab or of no record", async () => {
    recordLookups.known.set(
      `lab-a:calibration_request:${REQUEST_PUBLIC_ID}`,
      2,
    );

    const otherLab = await buildRecordRouter("lab-b").request(
      `/api/calibration-requests/${REQUEST_PUBLIC_ID}`,
    );
    const unknown = await buildRecordRouter("lab-a").request(
      `/api/calibration-requests/${JOB_PUBLIC_ID}`,
    );

    expect(otherLab.status).toBe(404);
    expect(unknown.status).toBe(404);
  });

  it("answers 404 for a public id when no member is signed in", async () => {
    const response = await buildRecordRouter(null).request(
      `/api/calibration-requests/${REQUEST_PUBLIC_ID}`,
    );

    expect(response.status).toBe(404);
    expect(recordLookups.calls).toEqual([]);
  });

  it("still rejects an id that is neither numeric nor a public id", async () => {
    const response = await buildRecordRouter("lab-a").request(
      "/api/calibration-requests/abc",
    );

    expect(response.status).toBe(400);
  });
});
