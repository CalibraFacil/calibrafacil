import { describe, expect, it } from "vitest";
import {
  classifyOmieFailure,
  isOmieRunStoppingError,
  OmieApiError,
  OmieClient,
  OmiePacer,
} from "../omie-client";

function fault(faultstring: string, status = 500) {
  return Response.json(
    { faultstring, faultcode: "SOAP-ENV:Client-123" },
    { status },
  );
}

function recordingFetch(responses: Array<() => Response>) {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      body: JSON.parse(String(init?.body)),
    });
    const next = responses.shift();
    if (!next) throw new Error("no more responses");
    return next();
  };
  return { calls, fetchImpl };
}

function client(fetchImpl: typeof fetch, sleeps: number[] = []) {
  return new OmieClient({
    appKey: "1234567890",
    appSecret: "secret-abcdef",
    fetchImpl,
    pacer: new OmiePacer({ sleep: async () => undefined }),
    minRequestIntervalMs: 0,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });
}

describe("OmieClient", () => {
  it("posts call, credentials and one param to the resource URL", async () => {
    const { calls, fetchImpl } = recordingFetch([
      () =>
        Response.json({
          codigo_cliente_omie: 2485994,
          codigo_cliente_integracao: "cf-customer-1",
          codigo_status: "0",
          descricao_status: "Cliente cadastrado com sucesso!",
        }),
    ]);

    const result = await client(fetchImpl).upsertCustomer({
      codigo_cliente_integracao: "cf-customer-1",
      razao_social: "Lab",
    });

    expect(result).toEqual({
      id: "2485994",
      integrationCode: "cf-customer-1",
    });
    expect(calls).toEqual([
      {
        url: "https://app.omie.com.br/api/v1/geral/clientes/",
        body: {
          call: "UpsertCliente",
          app_key: "1234567890",
          app_secret: "secret-abcdef",
          param: [
            { codigo_cliente_integracao: "cf-customer-1", razao_social: "Lab" },
          ],
        },
      },
    ]);
  });

  it("retries a rate-limited call with backoff and then succeeds", async () => {
    const sleeps: number[] = [];
    const { calls, fetchImpl } = recordingFetch([
      () => fault("ERROR: Too many requests"),
      () => fault("ERROR: Aguarde alguns segundos"),
      () => Response.json({ nCodServ: 77, cCodStatus: "0" }),
    ]);

    await expect(
      client(fetchImpl, sleeps).upsertService({ intEditar: {} }),
    ).resolves.toEqual({ id: "77" });
    expect(calls).toHaveLength(3);
    expect(sleeps).toEqual([2000, 5000]);
  });

  it("gives up after two retries", async () => {
    const { calls, fetchImpl } = recordingFetch([
      () => fault("Too many requests"),
      () => fault("Too many requests"),
      () => fault("Too many requests"),
    ]);

    await expect(
      client(fetchImpl).upsertService({ intEditar: {} }),
    ).rejects.toMatchObject({ kind: "rate_limited" });
    expect(calls).toHaveLength(3);
  });

  it("does not retry a validation error, a redundant call or a block", async () => {
    for (const response of [
      () =>
        fault("ERROR: O preenchimento da tag [codigo_categoria] é obrigatório"),
      () => fault("ERROR: Consumo redundante detectado"),
      () => fault("API bloqueada por consumo indevido", 425),
    ]) {
      const { calls, fetchImpl } = recordingFetch([response]);
      await expect(
        client(fetchImpl).upsertReceivable({}),
      ).rejects.toBeInstanceOf(OmieApiError);
      expect(calls).toHaveLength(1);
    }
  });

  it("turns a non-zero write status into an error", async () => {
    const { fetchImpl } = recordingFetch([
      () =>
        Response.json({
          codigo_status: "3",
          descricao_status:
            "Cliente não cadastrado para o código de integração [cf-customer-9]",
        }),
    ]);

    await expect(client(fetchImpl).upsertReceivable({})).rejects.toMatchObject({
      kind: "not_found",
    });
  });

  it("reads paged lists", async () => {
    const { calls, fetchImpl } = recordingFetch([
      () =>
        Response.json({
          pagina: 2,
          total_de_paginas: 3,
          registros: 1,
          total_de_registros: 201,
          conta_receber_cadastro: [{ codigo_lancamento_omie: 1 }],
        }),
    ]);

    const page = await client(fetchImpl).listReceivables({
      page: 2,
      pageSize: 500,
      changedFrom: "01/12/2026",
      changedTo: "13/12/2026",
    });

    expect(page).toEqual({
      page: 2,
      totalPages: 3,
      totalRecords: 201,
      items: [{ codigo_lancamento_omie: 1 }],
    });
    expect(calls[0]?.body.param).toEqual([
      {
        pagina: 2,
        registros_por_pagina: 100,
        apenas_importado_api: "N",
        filtrar_por_data_de: "01/12/2026",
        filtrar_por_data_ate: "13/12/2026",
        filtrar_apenas_alteracao: "S",
      },
    ]);
  });
});

describe("classifyOmieFailure", () => {
  it.each([
    [425, "Bloqueado", "blocked"],
    [500, "ERROR: API bloqueada por consumo indevido.", "blocked"],
    [500, "ERROR: Consumo redundante", "redundant"],
    [429, "", "rate_limited"],
    [500, "Too Many Requests", "rate_limited"],
    [406, "", "addon_missing"],
    [
      500,
      "ERROR: A chave de acesso não está preenchida ou não é válida.",
      "auth",
    ],
    [500, "ERROR: Parâmetro app_secret inválido", "auth"],
    [
      500,
      "Cliente já cadastrado para o Código de Integração [cf-customer-1]",
      "duplicate",
    ],
    [
      500,
      "Conta a receber não cadastrada para o código [cf-bd-1-1]",
      "not_found",
    ],
    [
      500,
      "O preenchimento da tag [data_vencimento] é obrigatório",
      "validation",
    ],
  ] as const)("HTTP %i %s → %s", (status, faultstring, kind) => {
    expect(
      classifyOmieFailure({
        status,
        body: faultstring
          ? { faultstring, faultcode: "SOAP-ENV:Client-1" }
          : null,
      }).kind,
    ).toBe(kind);
  });

  it("strips the ERROR: prefix and keeps Omie's message", () => {
    const error = classifyOmieFailure({
      status: 500,
      body: { faultstring: "ERROR: Tag [cep] inválida" },
    });
    expect(error.message).toBe("Tag [cep] inválida");
    expect(error.code).toBe("OMIE_VALIDATION");
  });

  it("treats a bare 5xx as retryable instability, PROTO_BYEBYE as not", () => {
    expect(classifyOmieFailure({ status: 502, body: null })).toMatchObject({
      kind: "unavailable",
      retryable: true,
    });
    expect(
      classifyOmieFailure({
        status: 500,
        body: { faultstring: "PROTO_BYEBYE" },
      }),
    ).toMatchObject({ kind: "unavailable", retryable: false });
  });

  it("stops a run on auth, block and missing add-on only", () => {
    const stop = (kind: OmieApiError["kind"]) =>
      isOmieRunStoppingError(
        new OmieApiError({ kind, status: 500, message: "x" }),
      );
    expect(stop("auth")).toBe(true);
    expect(stop("blocked")).toBe(true);
    expect(stop("addon_missing")).toBe(true);
    expect(stop("validation")).toBe(false);
    expect(stop("rate_limited")).toBe(false);
    expect(isOmieRunStoppingError(new Error("x"))).toBe(false);
  });
});

describe("OmiePacer", () => {
  it("runs one task at a time per key, spaced by the interval", async () => {
    let now = 0;
    const sleeps: number[] = [];
    const pacer = new OmiePacer({
      now: () => now,
      sleep: async (ms) => {
        sleeps.push(ms);
        now += ms;
      },
    });
    const order: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const task = (name: string) => async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      order.push(`start:${name}`);
      await Promise.resolve();
      now += 10;
      order.push(`end:${name}`);
      running -= 1;
      return name;
    };

    const results = await Promise.all([
      pacer.run("key", 350, task("a")),
      pacer.run("key", 350, task("b")),
      pacer.run("key", 350, task("c")),
    ]);

    expect(results).toEqual(["a", "b", "c"]);
    expect(maxRunning).toBe(1);
    expect(order).toEqual([
      "start:a",
      "end:a",
      "start:b",
      "end:b",
      "start:c",
      "end:c",
    ]);
    // Each later call waits the rest of the 350 ms after the previous start.
    expect(sleeps).toEqual([340, 340]);
  });

  it("does not hold other keys back and survives a failing task", async () => {
    const pacer = new OmiePacer({ sleep: async () => undefined });
    await expect(
      pacer.run("a", 0, async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    await expect(pacer.run("a", 0, async () => "next")).resolves.toBe("next");
    await expect(pacer.run("b", 0, async () => "other")).resolves.toBe("other");
  });
});
