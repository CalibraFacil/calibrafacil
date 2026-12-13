import { t } from "@lingui/core/macro";
import type { PdfDocumentHandle } from "./pdf-types";

/**
 * Opening a PDF for `@calibra-facil/ui/pdf-preview`.
 *
 * The bytes are fetched here (one request, CORS mode) and handed to pdf.js,
 * which is imported lazily from `./pdf-runtime` the first time a preview
 * mounts, so neither pdf.js nor its worker is in any app's initial graph.
 * Open documents are shared by URL and reference-counted: the thumbnail and
 * the viewer it opens use one parsed document, and the last one to let go
 * destroys it a little later (a quick remount, or StrictMode's double mount,
 * reuses it).
 */

export type {
  PdfDocumentHandle,
  PdfPageHandle,
  PdfRenderTask,
} from "./pdf-types";

export type OpenedPdf = {
  document: PdfDocumentHandle;
  /** The file as fetched, for "Baixar" without a second request. */
  blob: Blob;
};

/**
 * Why a preview could not open. `network` is a fetch that never got a
 * response: a CORS or CSP (`connect-src`) refusal looks exactly like this
 * from script, as does being offline.
 */
export type PdfLoadErrorKind = "network" | "http" | "parse";

export class PdfLoadError extends Error {
  readonly kind: PdfLoadErrorKind;

  constructor(kind: PdfLoadErrorKind, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = "PdfLoadError";
    this.kind = kind;
  }
}

/** How long an unused document is kept before it is destroyed. */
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

/**
 * Takes a reference to the PDF at `url`, opening it if nobody holds it yet.
 * `key` names the document when its URL is not stable (a presigned link is
 * re-signed on every request); it defaults to the URL. Call `release`
 * exactly once when done (an unmount's cleanup).
 */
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
    // A failed open is forgotten at once, so the next mount retries.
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
    // A failed chunk load (a deploy replaced it, the network dropped) must
    // not poison every later preview in this tab.
    runtimePromise = null;
    throw error;
  });
  return runtimePromise;
}

async function openPdf(url: string, signal: AbortSignal): Promise<OpenedPdf> {
  // Start the pdf.js download alongside the file itself.
  const runtime = loadRuntime();
  // Awaited below only once the file is in; a fetch that fails first must not
  // leave a chunk failure as an unhandled rejection.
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
  // pdf.js transfers the buffer to its worker; the Blob keeps a copy.
  const blob = new Blob([bytes], { type: "application/pdf" });
  try {
    const { openPdfDocument } = await runtime;
    const document = await openPdfDocument(bytes);
    return { document, blob };
  } catch (error) {
    throw new PdfLoadError("parse", t`Não foi possível abrir o PDF.`, error);
  }
}

/** Test seam: forget every cached document and the loaded runtime. */
export function resetPdfDocumentCacheForTests(): void {
  for (const entry of entries.values()) {
    if (entry.releaseTimer !== null) clearTimeout(entry.releaseTimer);
  }
  entries.clear();
  runtimePromise = null;
}
