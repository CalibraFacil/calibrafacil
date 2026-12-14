import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import { TLSSocket } from "node:tls";
import { afterEach, describe, expect, it } from "vitest";
import { makeFixtureCa } from "@calibra-facil/signing/testing";
import forge from "node-forge";
import { openNfseCredential } from "../credential";
import { parseNfseXml } from "../nfse-xml";
import { NfseProviderError } from "../provider";
import { makeIcpFixtureCertificate } from "../testing";
import {
  createHttpsTransport,
  createNationalNfseProvider,
  httpsTransport,
  type NationalRequest,
  type NationalResponse,
} from "./client";
import {
  MAX_UNPACKED_BYTES,
  NATIONAL_BASE_URLS,
  packXml,
  readMessages,
  readRemoteState,
  unpackXml,
} from "./wire";

const KEY = "3550308221122233300018100000000000122612000015A7K3";

function fixture(name: string): string {
  return readFileSync(
    new URL(`../../fixtures/national/${name}`, import.meta.url),
    "utf8",
  );
}

const identity = {
  certificatePem: "certificate",
  privateKeyPem: "key",
  chainPems: [],
};

function scripted(
  answers: Array<NationalResponse | Error>,
  baseUrls?: Record<string, string>,
) {
  const requests: NationalRequest[] = [];
  const provider = createNationalNfseProvider({
    credential: identity,
    baseUrls,
    transport: async (request) => {
      requests.push(request);
      const answer = answers.shift();
      if (!answer) throw new Error("no scripted answer left");
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });
  return { provider, requests };
}

describe("the wire format (see wire.ts for what is official)", () => {
  it("packs the XML as GZip then base64, and unpacks it back", () => {
    const xml = '<DPS versao="1.02">ação</DPS>';
    expect(unpackXml(packXml(xml))).toBe(xml);
    expect(unpackXml("not base64 gzip")).toBeNull();
    expect(unpackXml(Buffer.from("plain").toString("base64"))).toBeNull();
  });

  it("refuses to unpack more than a fiscal XML could ever be", () => {
    expect(unpackXml(packXml("a".repeat(MAX_UNPACKED_BYTES)))).not.toBeNull();
    expect(unpackXml(packXml("a".repeat(MAX_UNPACKED_BYTES + 1)))).toBeNull();
  });

  it("reads the error list whatever the letter case of its properties", () => {
    expect(readMessages(JSON.parse(fixture("emissao-rejeitada.json")))).toEqual(
      [
        {
          code: "E0312",
          message:
            "O código do município do endereço do tomador não corresponde ao município do seu endereço no cadastro CNPJ. cMun 3509502",
        },
        {
          code: "E0188",
          message: "CNPJ do tomador informado na DPS é inválido.",
        },
      ],
    );
    expect(readMessages({ Erros: [{ codigo: "E1", descricao: "x" }] })).toEqual(
      [{ code: "E1", message: "x" }],
    );
    expect(readMessages({ codigo: "E999", mensagem: "Falha" })).toEqual([
      { code: "E999", message: "Falha" },
    ]);
    expect(readMessages({ anything: "else" })).toEqual([]);
    expect(readMessages(null)).toEqual([]);
  });

  it("tells a cancellation and a substitution from the other events of a note", () => {
    expect(
      readRemoteState(JSON.parse(fixture("eventos-cancelamento.json"))),
    ).toBe("canceled");
    expect(
      readRemoteState(JSON.parse(fixture("eventos-substituicao.json"))),
    ).toBe("substituted");
    expect(
      readRemoteState(JSON.parse(fixture("eventos-manifestacao.json"))),
    ).toBe("authorized");
    expect(readRemoteState({ eventos: [] })).toBe("authorized");
  });
});

describe("consulting a note by access key", () => {
  it("asks GET /nfse/{chave} of the environment's address and returns the XML", async () => {
    const { provider, requests } = scripted([
      { status: 200, body: fixture("consulta-nfse.json") },
    ]);
    const outcome = await provider.fetchByAccessKey({
      environment: "restricted_production",
      accessKey: KEY,
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      method: "GET",
      url: `${NATIONAL_BASE_URLS.restricted_production}/nfse/${KEY}`,
    });
    expect(requests[0]?.body).toBeUndefined();
    expect(outcome.kind).toBe("found");
    if (outcome.kind !== "found") return;
    const parsed = parseNfseXml(outcome.nfseXml);
    expect(parsed.ok && parsed.nfse.accessKey).toBe(KEY);
  });

  it("uses the production address for a production note, and an operator's override when set", async () => {
    const production = scripted([{ status: 404, body: "" }]);
    await production.provider.fetchByAccessKey({
      environment: "production",
      accessKey: KEY,
    });
    expect(production.requests[0]?.url).toBe(
      `https://sefin.nfse.gov.br/v2/nfse/${KEY}`,
    );

    const overridden = scripted([{ status: 404, body: "" }], {
      production: "https://sefin.example/api/",
    });
    await overridden.provider.fetchByAccessKey({
      environment: "production",
      accessKey: KEY,
    });
    expect(overridden.requests[0]?.url).toBe(
      `https://sefin.example/api/nfse/${KEY}`,
    );
  });

  it("a 404 is a note the system does not have (or does not show to this certificate)", async () => {
    const { provider } = scripted([{ status: 404, body: "" }]);
    expect(
      await provider.fetchByAccessKey({
        environment: "production",
        accessKey: KEY,
      }),
    ).toEqual({ kind: "not_found" });
  });

  it("maps each kind of failure, and says whether trying again makes sense", async () => {
    const cases: Array<[NationalResponse | Error, string, boolean]> = [
      [new Error("socket hang up"), "transport", true],
      [
        Object.assign(new Error("alert bad certificate"), {
          code: "ERR_SSL_SSLV3_ALERT_BAD_CERTIFICATE",
        }),
        "credential",
        false,
      ],
      [
        {
          status: 403,
          body: JSON.stringify({
            erros: [
              {
                Codigo: "E1203",
                Descricao: "Certificado de Transmissão expirado",
              },
            ],
          }),
        },
        "credential",
        false,
      ],
      [
        Object.assign(new Error("unable to get local issuer certificate"), {
          code: "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
        }),
        "server_trust",
        true,
      ],
      [
        Object.assign(new Error("certificate has expired"), {
          code: "CERT_HAS_EXPIRED",
        }),
        "server_trust",
        true,
      ],
      [{ status: 503, body: "" }, "unavailable", true],
      [{ status: 429, body: "" }, "unavailable", true],
      [{ status: 400, body: "{}" }, "unexpected_response", false],
      [
        { status: 200, body: JSON.stringify({ ok: true }) },
        "unexpected_response",
        false,
      ],
    ];
    for (const [answer, failure, retryable] of cases) {
      const { provider } = scripted([answer]);
      const error = await provider
        .fetchByAccessKey({ environment: "production", accessKey: KEY })
        .then(
          () => null,
          (thrown: unknown) => thrown,
        );
      expect(error, failure).toBeInstanceOf(NfseProviderError);
      if (!(error instanceof NfseProviderError)) continue;
      expect(error.failure).toBe(failure);
      expect(error.retryable).toBe(retryable);
    }
    const { provider } = scripted([
      {
        status: 403,
        body: JSON.stringify({
          erros: [
            {
              Codigo: "E1203",
              Descricao: "Certificado de Transmissão expirado",
            },
          ],
        }),
      },
    ]);
    await expect(
      provider.fetchByAccessKey({ environment: "production", accessKey: KEY }),
    ).rejects.toThrow(/E1203: Certificado de Transmissão expirado/);
  });
});

describe("transmitting a DPS", () => {
  const dpsXml = '<DPS versao="1.02"><infDPS Id="DPS1"/></DPS>';
  const DPS_ID = "DPS355030821122233300018100001000000000000005";

  it("posts the DPS packed to POST /nfse and returns the authorised note", async () => {
    const { provider, requests } = scripted([
      { status: 201, body: fixture("emissao-autorizada.json") },
    ]);
    const outcome = await provider.issue({
      environment: "restricted_production",
      dpsXml,
    });
    expect(outcome.kind).toBe("authorized");
    if (outcome.kind !== "authorized") return;
    const parsed = parseNfseXml(outcome.nfseXml);
    expect(parsed.ok && parsed.nfse.accessKey).toBe(KEY);

    const [request] = requests;
    expect(request?.method).toBe("POST");
    expect(request?.url).toBe(
      `${NATIONAL_BASE_URLS.restricted_production}/nfse`,
    );
    const body: unknown = JSON.parse(request?.body ?? "{}");
    const packed =
      typeof body === "object" && body !== null
        ? Reflect.get(body, "dpsXmlGZipB64")
        : null;
    expect(unpackXml(typeof packed === "string" ? packed : "")).toBe(dpsXml);
  });

  it("a refusal carries the system's codes and messages as they came", async () => {
    const { provider } = scripted([
      { status: 400, body: fixture("emissao-rejeitada.json") },
    ]);
    const outcome = await provider.issue({ environment: "production", dpsXml });
    expect(outcome.kind).toBe("rejected");
    if (outcome.kind !== "rejected") return;
    expect(outcome.messages.map((message) => message.code)).toEqual([
      "E0312",
      "E0188",
    ]);
    expect(outcome.messages[1]?.message).toBe(
      "CNPJ do tomador informado na DPS é inválido.",
    );
  });

  it("a DPS the system already holds (E0014) is a duplicate, not a refusal", async () => {
    const { provider } = scripted([
      { status: 400, body: fixture("emissao-duplicada.json") },
    ]);
    const outcome = await provider.issue({ environment: "production", dpsXml });
    expect(outcome.kind).toBe("duplicate");
  });

  it("an answer it does not understand is never read as a refusal or as a note", async () => {
    const cases: Array<[NationalResponse | Error, string, boolean]> = [
      [{ status: 400, body: "{}" }, "unexpected_response", false],
      [
        { status: 422, body: "<html>Bad Request</html>" },
        "unexpected_response",
        false,
      ],
      [
        {
          status: 400,
          body: JSON.stringify({ mensagem: "Requisição inválida" }),
        },
        "unexpected_response",
        false,
      ],
      [
        { status: 201, body: JSON.stringify({ chaveAcesso: KEY }) },
        "unexpected_response",
        false,
      ],
      [
        {
          status: 400,
          body: JSON.stringify({
            code: "WAF_BLOCK",
            message: "Request blocked",
          }),
        },
        "unexpected_response",
        false,
      ],
      [
        {
          status: 400,
          body: JSON.stringify({
            erros: [{ Codigo: "400", Descricao: "Bad Request" }],
          }),
        },
        "unexpected_response",
        false,
      ],
      [{ status: 502, body: "" }, "unavailable", true],
      [new Error("ETIMEDOUT"), "transport", true],
      [{ status: 403, body: "" }, "credential", false],
    ];
    for (const [answer, failure, retryable] of cases) {
      const { provider } = scripted([answer]);
      const error = await provider
        .issue({ environment: "production", dpsXml })
        .then(
          () => null,
          (thrown: unknown) => thrown,
        );
      expect(error, failure).toBeInstanceOf(NfseProviderError);
      if (!(error instanceof NfseProviderError)) continue;
      expect(error.failure, JSON.stringify(answer)).toBe(failure);
      expect(error.retryable).toBe(retryable);
    }
  });

  it("finds the note of a DPS by the DPS identity (GET /dps/{id})", async () => {
    const { provider, requests } = scripted([
      { status: 200, body: fixture("consulta-dps.json") },
      { status: 404, body: "" },
      { status: 200, body: "{}" },
    ]);
    expect(
      await provider.findByDpsId({ environment: "production", dpsId: DPS_ID }),
    ).toEqual({ kind: "found", accessKey: KEY });
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.url).toBe(
      `${NATIONAL_BASE_URLS.production}/dps/${DPS_ID}`,
    );
    expect(
      await provider.findByDpsId({ environment: "production", dpsId: DPS_ID }),
    ).toEqual({ kind: "not_found" });
    await expect(
      provider.findByDpsId({ environment: "production", dpsId: DPS_ID }),
    ).rejects.toMatchObject({ failure: "unexpected_response" });
  });
});

describe("registering an event on a note", () => {
  const eventXml = '<pedRegEvento versao="1.02"/>';

  it("posts the request packed to POST /nfse/{chave}/eventos and returns the registered event", async () => {
    const { provider, requests } = scripted([
      { status: 201, body: fixture("evento-registrado.json") },
    ]);
    const outcome = await provider.registerEvent({
      environment: "restricted_production",
      accessKey: KEY,
      eventXml,
    });
    expect(outcome.kind).toBe("registered");
    if (outcome.kind !== "registered") return;
    expect(outcome.eventXml).toContain("e101101");
    expect(requests[0]?.url).toBe(
      `${NATIONAL_BASE_URLS.restricted_production}/nfse/${KEY}/eventos`,
    );
    const body: unknown = JSON.parse(requests[0]?.body ?? "{}");
    const packed =
      typeof body === "object" && body !== null
        ? Reflect.get(body, "pedidoRegistroEventoXmlGZipB64")
        : null;
    expect(unpackXml(typeof packed === "string" ? packed : "")).toBe(eventXml);
  });

  it("a refusal (the window is over) carries the system's message; an unreadable answer is an error", async () => {
    const { provider } = scripted([
      { status: 400, body: fixture("evento-rejeitado.json") },
      { status: 400, body: "" },
    ]);
    const refused = await provider.registerEvent({
      environment: "production",
      accessKey: KEY,
      eventXml,
    });
    expect(refused).toEqual({
      kind: "rejected",
      messages: [
        {
          code: "E0822",
          message:
            "O prazo para o cancelamento da NFS-e expirou, conforme parametrização do município emissor da NFS-e.",
        },
      ],
    });
    await expect(
      provider.registerEvent({
        environment: "production",
        accessKey: KEY,
        eventXml,
      }),
    ).rejects.toMatchObject({ failure: "unexpected_response" });
  });
});

describe("what happened to a note after it was authorised", () => {
  it("reads the events of the note; no event at all is an authorised note", async () => {
    const canceled = scripted([
      { status: 200, body: fixture("eventos-cancelamento.json") },
    ]);
    expect(
      await canceled.provider.fetchRemoteState({
        environment: "production",
        accessKey: KEY,
      }),
    ).toEqual({ kind: "known", state: "canceled" });
    expect(canceled.requests[0]?.url).toBe(
      `https://sefin.nfse.gov.br/v2/nfse/${KEY}/eventos`,
    );

    const none = scripted([{ status: 404, body: "" }]);
    expect(
      await none.provider.fetchRemoteState({
        environment: "production",
        accessKey: KEY,
      }),
    ).toEqual({ kind: "known", state: "authorized" });
  });

  it("an answer it cannot read leaves the state unknown instead of guessing", async () => {
    for (const answer of [
      { status: 500, body: "" },
      { status: 200, body: "<html>not json</html>" },
      new Error("timeout"),
    ]) {
      const { provider } = scripted([answer]);
      const outcome = await provider.fetchRemoteState({
        environment: "production",
        accessKey: KEY,
      });
      expect(outcome.kind).toBe("unknown");
    }
  });
});

describe("the TLS connection presents the laboratory's certificate (mutual TLS)", () => {
  let server: Server | null = null;
  afterEach(async () => {
    await new Promise((resolve) =>
      server ? server.close(resolve) : resolve(null),
    );
    server = null;
  });

  it("a server that requires a client certificate sees the laboratory's, and refuses a call without one", async () => {
    const ca = makeFixtureCa("NFS-e Fixture Root");
    const lab = makeIcpFixtureCertificate(ca, {
      password: "secret",
      cnpj: "11222333000181",
    });
    const credential = openNfseCredential(lab.p12, "secret");

    const keys = forge.pki.rsa.generateKeyPair(2048);
    const serverCert = forge.pki.createCertificate();
    serverCert.publicKey = keys.publicKey;
    serverCert.serialNumber = "77";
    serverCert.validity.notBefore = new Date(Date.now() - 86_400_000);
    serverCert.validity.notAfter = new Date(Date.now() + 86_400_000);
    serverCert.setSubject([{ name: "commonName", value: "localhost" }]);
    serverCert.setIssuer(ca.cert.subject.attributes);
    serverCert.setExtensions([
      { name: "subjectAltName", altNames: [{ type: 2, value: "localhost" }] },
    ]);
    serverCert.sign(ca.key, forge.md.sha256.create());

    const seen: string[] = [];
    server = createServer(
      {
        key: forge.pki.privateKeyToPem(keys.privateKey),
        cert: forge.pki.certificateToPem(serverCert),
        ca: ca.pem,
        requestCert: true,
        rejectUnauthorized: true,
      },
      (request, response) => {
        const socket = request.socket;
        const peer =
          socket instanceof TLSSocket ? socket.getPeerCertificate() : null;
        const name = peer?.subject?.CN;
        seen.push(typeof name === "string" ? name : "");
        response.writeHead(200, { "content-type": "application/json" });
        response.end(fixture("consulta-nfse.json"));
      },
    );
    await new Promise<void>((resolve) =>
      server?.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("no port");
    }
    const port = address.port;

    const transport = createHttpsTransport({ trustedRootsPem: ca.pem });
    const response = await transport(
      {
        method: "GET",
        url: `https://localhost:${port}/nfse/${KEY}`,
        timeoutMs: 5_000,
      },
      credential,
    );
    expect(response.status).toBe(200);
    expect(seen).toEqual([lab.subjectCn]);

    await expect(
      transport(
        {
          method: "GET",
          url: `https://localhost:${port}/nfse/${KEY}`,
          timeoutMs: 5_000,
        },
        { certificatePem: "", privateKeyPem: "", chainPems: [] },
      ),
    ).rejects.toThrow();
    expect(seen).toHaveLength(1);
  }, 30_000);

  it("refuses an address that is not https", async () => {
    await expect(
      httpsTransport(
        { method: "GET", url: "http://localhost/nfse/x", timeoutMs: 1_000 },
        identity,
      ),
    ).rejects.toThrow(/https only/);
  });
});
