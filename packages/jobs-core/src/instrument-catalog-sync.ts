import { readInstrumentCatalogConfig } from "@calibra-facil/config";
import { systemDb } from "@calibra-facil/db";
import {
  rowsOfBuilt,
  writeInstrumentCatalog,
  type CatalogDatabase,
} from "@calibra-facil/db/instrument-catalog-store";
import {
  inmetroCatalogSyncRun,
  inmetroTypeApproval,
  instrumentModel,
  type InmetroSyncBackfill,
} from "@calibra-facil/db/schema";
import {
  pamPdfUrl,
  type PamList,
  type SyncOutcome,
} from "@calibra-facil/instrument-catalog";
import {
  buildCatalog,
  type ReadAct,
} from "@calibra-facil/instrument-catalog/build";
import {
  isBlockPage,
  parseResultPage,
  readActText,
  sealingPlansIn,
  scopeOf,
} from "@calibra-facil/instrument-catalog/pam";
import { count, desc, eq, inArray, isNotNull } from "drizzle-orm";

export const INMETRO_SEARCH_URL =
  "http://www.inmetro.gov.br/legislacao/resultado_pesquisa.asp";

export const INMETRO_LISTS: readonly { param: string; list: PamList }[] = [
  { param: "1-Balança (Instrumento de Pesagem)", list: "balanca" },
  { param: "55-Dispositivo indicador", list: "indicador" },
  { param: "84-Dispositivo indicador eletrônico digital", list: "indicador" },
  { param: "85-Dispositivo indicador  em aço inox", list: "indicador" },
  { param: "104-Medidor de volume de água", list: "hidrometro" },
  { param: "7-Hidrômetro", list: "hidrometro" },
  { param: "5-Peso", list: "peso" },
];

export function inmetroPageUrl(param: string, page: number): string {
  const query = new URLSearchParams({
    seq_classe: "2",
    ind_projeto: "T",
    sel_tipo_instrumento_medida: param,
    vPagina: String(page),
    vPaginaIni: "1",
    vPaginaFim: "10",
  });
  return `${INMETRO_SEARCH_URL}?${query.toString()}`;
}

export class InmetroBlockedError extends Error {
  override readonly name = "InmetroBlockedError";
}

export type InmetroFetch = (url: string) => Promise<Uint8Array>;

export function createInmetroFetch(userAgent: string): InmetroFetch {
  return async (url) => {
    const response = await fetch(url, {
      headers: {
        "user-agent": userAgent,
        accept: "text/html,application/pdf",
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 403 || response.status === 429) {
      throw new InmetroBlockedError(`HTTP ${response.status}`);
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
}

export function decodeInmetroPage(bytes: Uint8Array): string {
  return new TextDecoder("windows-1252").decode(bytes);
}

export async function pdfToText(pdf: Uint8Array): Promise<string | null> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: pdf.slice(), verbosity: 0 });
  try {
    const document = await task.promise;
    let text = "";
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
      }
      text += "\n";
    }
    return text.trim().length > 0 ? text : null;
  } finally {
    await task.destroy();
  }
}

export type InstrumentCatalogSyncSettings = {
  enabled: boolean;
  pagesPerList: number;
  pdfsPerRun: number;
  pauseMs: number;
  userAgent: string;
};

export type InstrumentCatalogSyncDependencies = {
  settings?: InstrumentCatalogSyncSettings;
  fetchBytes?: InmetroFetch;
  pdfText?: (pdf: Uint8Array) => Promise<string | null>;
  pause?: (ms: number) => Promise<void>;
  database?: CatalogDatabase &
    Pick<typeof systemDb, "select" | "insert" | "update">;
  now?: () => Date;
};

export type InstrumentCatalogSyncResult = {
  outcome: SyncOutcome;
  actsNew: number;
  modelsNew: number;
  pagesRead: number;
  pdfsRead: number;
  note: string;
};

function settingsFromConfig(): InstrumentCatalogSyncSettings {
  const config = readInstrumentCatalogConfig();
  return {
    enabled: config.syncEnabled,
    pagesPerList: config.pagesPerList,
    pdfsPerRun: config.pdfsPerRun,
    pauseMs: config.pauseMs,
    userAgent: config.userAgent,
  };
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function isBackfill(value: unknown): value is InmetroSyncBackfill {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === "number")
  );
}

export async function runInstrumentCatalogSync(
  dependencies: InstrumentCatalogSyncDependencies = {},
): Promise<InstrumentCatalogSyncResult> {
  const settings = dependencies.settings ?? settingsFromConfig();
  if (!settings.enabled) {
    return {
      outcome: "off",
      actsNew: 0,
      modelsNew: 0,
      pagesRead: 0,
      pdfsRead: 0,
      note: "",
    };
  }
  const database = dependencies.database ?? systemDb;
  const fetchBytes =
    dependencies.fetchBytes ?? createInmetroFetch(settings.userAgent);
  const readPdf = dependencies.pdfText ?? pdfToText;
  const pause = () => (dependencies.pause ?? wait)(settings.pauseMs);

  const [previous] = await database
    .select({ backfill: inmetroCatalogSyncRun.backfill })
    .from(inmetroCatalogSyncRun)
    .where(isNotNull(inmetroCatalogSyncRun.finishedAt))
    .orderBy(desc(inmetroCatalogSyncRun.id))
    .limit(1);
  const backfill: InmetroSyncBackfill = isBackfill(previous?.backfill)
    ? { ...previous.backfill }
    : {};
  const [run] = await database
    .insert(inmetroCatalogSyncRun)
    .values({})
    .returning({ id: inmetroCatalogSyncRun.id });
  if (!run) throw new Error("the sync run was not recorded");

  const fresh: ReadAct[] = [];
  const seen = new Set<number>();
  let pagesRead = 0;
  let pdfsRead = 0;
  let outcome: SyncOutcome = "ok";
  let note = "";

  const knownSeqAtos = async (seqAtos: readonly number[]) => {
    if (seqAtos.length === 0) return new Set<number>();
    const rows = await database
      .select({ seqAto: inmetroTypeApproval.seqAto })
      .from(inmetroTypeApproval)
      .where(inArray(inmetroTypeApproval.seqAto, [...seqAtos]));
    return new Set(rows.map((row) => row.seqAto));
  };

  const readPage = async (param: string, list: PamList, page: number) => {
    const html = decodeInmetroPage(
      await fetchBytes(inmetroPageUrl(param, page)),
    );
    pagesRead += 1;
    await pause();
    if (isBlockPage(html)) throw new InmetroBlockedError("block page");
    const rows = parseResultPage(html);
    const known = await knownSeqAtos(rows.map((row) => row.seqAto));
    let reachedKnown = false;
    for (const listing of rows) {
      if (known.has(listing.seqAto)) {
        reachedKnown = true;
        continue;
      }
      if (seen.has(listing.seqAto)) continue;
      seen.add(listing.seqAto);
      if (scopeOf(list, listing.ementa) === "fora") continue;
      fresh.push({ list, listing });
    }
    return { empty: rows.length === 0, reachedKnown };
  };

  try {
    for (const { param, list } of INMETRO_LISTS) {
      let page = 1;
      for (; page <= settings.pagesPerList; page += 1) {
        const read = await readPage(param, list, page);
        if (read.empty || read.reachedKnown) break;
      }
      const cursor = backfill[param];
      if (cursor === -1) continue;
      let next = Math.max(cursor === undefined ? page + 1 : cursor - 1, 2);
      for (let step = 0; step < settings.pagesPerList; step += 1) {
        const read = await readPage(param, list, next);
        if (read.empty) {
          next = -1;
          break;
        }
        next += 1;
      }
      backfill[param] = next;
    }
    for (const act of fresh) {
      if (pdfsRead >= settings.pdfsPerRun) break;
      if (!act.listing.hasPdf) continue;
      pdfsRead += 1;
      let text: string | null = null;
      try {
        text = await readPdf(await fetchBytes(pamPdfUrl(act.listing.seqAto)));
      } catch (error) {
        if (error instanceof InmetroBlockedError) throw error;
      }
      await pause();
      if (text) {
        act.text = readActText(text);
        act.sealingPlans = sealingPlansIn(text);
      }
    }
  } catch (error) {
    outcome = error instanceof InmetroBlockedError ? "blocked" : "error";
    note = error instanceof Error ? error.message.slice(0, 300) : "error";
  }

  const pendingCount = async () => {
    const [row] = await database
      .select({ value: count() })
      .from(instrumentModel)
      .where(eq(instrumentModel.review, "pending"));
    return row?.value ?? 0;
  };
  let modelsNew = 0;
  if (fresh.length > 0) {
    const built = buildCatalog(fresh);
    const before = await pendingCount();
    await writeInstrumentCatalog(
      { ...rowsOfBuilt(built, "inmetro_sync"), built },
      database,
    );
    modelsNew = (await pendingCount()) - before;
  }
  await database
    .update(inmetroCatalogSyncRun)
    .set({
      finishedAt: (dependencies.now ?? (() => new Date()))(),
      outcome,
      actsNew: fresh.length,
      modelsNew,
      pagesRead,
      pdfsRead,
      backfill,
      note,
    })
    .where(eq(inmetroCatalogSyncRun.id, run.id));
  return {
    outcome,
    actsNew: fresh.length,
    modelsNew,
    pagesRead,
    pdfsRead,
    note,
  };
}

export async function processInstrumentCatalogSync(): Promise<InstrumentCatalogSyncResult> {
  return runInstrumentCatalogSync();
}
