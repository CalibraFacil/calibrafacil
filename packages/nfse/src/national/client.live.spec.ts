/**
 * LIVE: the national API in produção restrita, with a real ICP-Brasil A1.
 * Skipped unless these are set (none is ever committed):
 *
 *   NFSE_LIVE_P12_FILE       path of the laboratory's e-CNPJ (.pfx / .p12)
 *   NFSE_LIVE_P12_PASSWORD   its password
 *   NFSE_LIVE_ACCESS_KEY     the access key of a note that certificate may read
 *                            (issued in produção restrita)
 *
 *   NFSE_LIVE_P12_FILE=... NFSE_LIVE_P12_PASSWORD=... NFSE_LIVE_ACCESS_KEY=... \
 *     pnpm --filter @calibra-facil/nfse exec vitest run src/national/client.live.spec.ts
 *
 * It only reads. What it establishes, the first time it runs: the base URL of
 * produção restrita, the property names of the consulta response and of the
 * events list. Set NFSE_LIVE_RECORD_DIR to a directory to save the raw
 * answers, then replace the hand-written fixtures with them (see
 * fixtures/national/README.md) and correct wire.ts where they differ.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openNfseCredential } from "../credential";
import { parseNfseXml } from "../nfse-xml";
import {
  createNationalNfseProvider,
  httpsTransport,
  type NationalTransport,
} from "./client";

const file = process.env.NFSE_LIVE_P12_FILE;
const password = process.env.NFSE_LIVE_P12_PASSWORD;
const accessKey = process.env.NFSE_LIVE_ACCESS_KEY;
const recordDir = process.env.NFSE_LIVE_RECORD_DIR;
const configured = Boolean(file && password && accessKey);

const recording: NationalTransport = async (request, identity) => {
  const response = await httpsTransport(request, identity);
  if (recordDir) {
    mkdirSync(recordDir, { recursive: true });
    const name = `${request.method}-${new URL(request.url).pathname.replace(/[^A-Za-z0-9]+/g, "_")}.json`;
    writeFileSync(
      join(recordDir, name),
      JSON.stringify({ status: response.status, body: response.body }, null, 2),
    );
  }
  return response;
};

describe.skipIf(!configured)("LIVE national API (produção restrita)", () => {
  it("consults a note by its access key over mutual TLS", async () => {
    const credential = openNfseCredential(
      readFileSync(file ?? ""),
      password ?? "",
    );
    const provider = createNationalNfseProvider({
      credential,
      transport: recording,
    });
    const outcome = await provider.fetchByAccessKey({
      environment: "restricted_production",
      accessKey: accessKey ?? "",
    });
    expect(outcome.kind).toBe("found");
    if (outcome.kind !== "found") return;
    const parsed = parseNfseXml(outcome.nfseXml);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.nfse.accessKey).toBe(accessKey);
  }, 60_000);

  it("reads the note's events", async () => {
    const credential = openNfseCredential(
      readFileSync(file ?? ""),
      password ?? "",
    );
    const provider = createNationalNfseProvider({
      credential,
      transport: recording,
    });
    const outcome = await provider.fetchRemoteState({
      environment: "restricted_production",
      accessKey: accessKey ?? "",
    });
    // "unknown" here means wire.ts does not understand the events answer yet.
    expect(outcome.kind).toBe("known");
  }, 60_000);
});
