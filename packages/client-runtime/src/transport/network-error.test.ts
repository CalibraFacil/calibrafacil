import { endpoint, type EndpointGroup } from "@calibra-facil/contracts";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createCloudEndpointTransport,
  endpointClient,
} from "./endpoint-client";
import {
  CalibraApiError,
  CalibraNetworkError,
  NETWORK_ERROR_MESSAGE,
  networkSafeFetch,
} from "./errors";
import { isNetworkFailure } from "@calibra-facil/shared/network-failure";

const group = {
  list: endpoint({
    method: "get",
    path: "/api/things",
    response: z.object({ data: z.array(z.object({ id: z.number() })) }),
    failure: "Falha ao listar",
    policy: "local-first-read-through-sync",
  }),
  create: endpoint({
    method: "post",
    path: "/api/things",
    body: z.object({ name: z.string() }),
    response: z.object({ id: z.number() }),
    failure: "Falha ao criar",
    policy: "cloud-only",
    desktopLabel: "Coisas",
  }),
} as const satisfies EndpointGroup;

describe("network failures", () => {
  it.each([
    "Failed to fetch",
    "Load failed",
    "NetworkError when attempting to fetch resource.",
    "Network request failed",
    "fetch failed",
  ])("recognises the browser text %j", (message) => {
    expect(isNetworkFailure(new TypeError(message))).toBe(true);
  });

  it("does not mistake other errors for a network failure", () => {
    expect(isNetworkFailure(new TypeError("x is not a function"))).toBe(false);
    expect(isNetworkFailure(new Error("Failed to fetch"))).toBe(false);
    expect(isNetworkFailure(new DOMException("aborted", "AbortError"))).toBe(
      false,
    );
    expect(isNetworkFailure(new CalibraApiError("Falha", 500))).toBe(false);
  });

  it("turns a rejected fetch into one pt-BR CalibraNetworkError, for loads and mutations alike", async () => {
    const offline: typeof fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    const client = endpointClient(
      group,
      createCloudEndpointTransport({
        baseUrl: "https://api.example.test",
        fetch: offline,
      }),
    );

    for (const call of [
      () => client.list(),
      () => client.create({ body: { name: "x" } }),
    ]) {
      const failure = await call().catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(CalibraNetworkError);
      expect(failure).toBeInstanceOf(CalibraApiError);
      expect(failure).toMatchObject({
        message: NETWORK_ERROR_MESSAGE,
        status: 0,
      });
    }
    expect(NETWORK_ERROR_MESSAGE).toBe(
      "Sem conexão com o servidor. Tente de novo.",
    );
  });

  it("leaves an abort and an HTTP answer alone", async () => {
    const aborted: typeof fetch = async () => {
      throw new DOMException("aborted", "AbortError");
    };
    const client = endpointClient(
      group,
      createCloudEndpointTransport({
        baseUrl: "https://api.example.test",
        fetch: aborted,
      }),
    );
    await expect(client.list()).rejects.toMatchObject({ name: "AbortError" });

    const server = endpointClient(
      group,
      createCloudEndpointTransport({
        baseUrl: "https://api.example.test",
        fetch: async () => new Response("", { status: 503 }),
      }),
    );
    await expect(server.list()).rejects.toMatchObject({
      message: "Falha ao listar",
      status: 503,
    });
  });

  it("networkSafeFetch maps the direct uploads the same way", async () => {
    const safe = networkSafeFetch(async () => {
      throw new TypeError("Load failed");
    });
    await expect(safe("https://api.example.test/x")).rejects.toBeInstanceOf(
      CalibraNetworkError,
    );
  });
});
