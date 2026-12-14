import { t } from "@lingui/core/macro";
import type { PdfDocumentHandle } from "./pdf-types";

export type {
  PdfDocumentHandle,
  PdfPageHandle,
  PdfRenderTask,
} from "./pdf-types";

export type OpenedPdf = {
  document: PdfDocumentHandle;
  blob: Blob;
};

export type PdfLoadErrorKind = "network" | "http" | "parse";

export class PdfLoadError extends Error {
  readonly kind: PdfLoadErrorKind;

  constructor(kind: PdfLoadErrorKind, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = "PdfLoadError";
    this.kind = kind;
  }
}

const RELEASE_DELAY_MS = 20_000;

type Entry = {
  promise: Promise<OpenedPdf>;
  refs: number;
  controller: AbortController;
  releaseTimer: ReturnType<typeof setTimeout> | null;
};

const entries = new Map<string, Entry>();

export type PdfLease = {
  promise: Promise<OpenedPdf>;
  release: () => void;
};

export function acquirePdfDocument(url: string, key: string = url): PdfLease {
  let entry = entries.get(key);
  if (!entry) {
    const controller = new AbortController();
    const created: Entry = {
      controller,
      promise: openPdf(url, controller.signal),
      refs: 0,
      releaseTimer: null,
    };
    created.promise.catch(() => {
      if (entries.get(key) === created) entries.delete(key);
    });
    entries.set(key, created);
    entry = created;
  }
  if (entry.releaseTimer !== null) {
    clearTimeout(entry.releaseTimer);
    entry.releaseTimer = null;
  }
  entry.refs += 1;

  const held = entry;
  let released = false;
  return {
    promise: held.promise,
    release: () => {
      if (released) return;
      released = true;
      held.refs -= 1;
      if (held.refs > 0) return;
      held.releaseTimer = setTimeout(() => {
        if (held.refs > 0 || entries.get(key) !== held) return;
        entries.delete(key);
        held.controller.abort();
        held.promise.then(
          (opened) => opened.document.destroy(),
          () => {},
        );
      }, RELEASE_DELAY_MS);
    },
  };
}

let runtimePromise: Promise<typeof import("./pdf-runtime")> | null = null;

function loadRuntime() {
  runtimePromise ??= import("./pdf-runtime").catch((error: unknown) => {
    runtimePromise = null;
    throw error;
  });
  return runtimePromise;
}

async function openPdf(url: string, signal: AbortSignal): Promise<OpenedPdf> {
  const runtime = loadRuntime();
  runtime.catch(() => {});
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "omit",
      mode: "cors",
      signal,
    });
  } catch (error) {
    throw new PdfLoadError(
      "network",
      t`Não foi possível baixar o PDF para a prévia.`,
      error,
    );
  }
  if (!response.ok) {
    const status = response.status;
    throw new PdfLoadError(
      "http",
      t`O servidor recusou o PDF (HTTP ${status}).`,
    );
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const blob = new Blob([bytes], { type: "application/pdf" });
  try {
    const { openPdfDocument } = await runtime;
    const document = await openPdfDocument(bytes);
    return { document, blob };
  } catch (error) {
    throw new PdfLoadError("parse", t`Não foi possível abrir o PDF.`, error);
  }
}

export function resetPdfDocumentCacheForTests(): void {
  for (const entry of entries.values()) {
    if (entry.releaseTimer !== null) clearTimeout(entry.releaseTimer);
  }
  entries.clear();
  runtimePromise = null;
}
