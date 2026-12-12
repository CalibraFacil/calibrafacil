/**
 * The pdf.js side of `@calibra-facil/ui/pdf-preview`. Only `./pdf-document`
 * imports this file, and only dynamically, so pdf.js, its worker and the text
 * layer CSS form a chunk of their own that loads when a preview first mounts.
 *
 * The worker is a file of this build served from the app's own origin (Vite's
 * `?url`), never a CDN: `default-src 'self'` covers it with no CSP change.
 * pdf.js 6 has no `eval` path left (the `isEvalSupported` option is gone with
 * it), so nothing here needs `'unsafe-eval'`.
 */
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist";
// Vite resolves `?url` to the emitted file's URL (a default string export);
// the linter cannot see through the query.
// oxlint-disable-next-line import/default
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";

import type {
  PdfDocumentHandle,
  PdfPageHandle,
  PdfRenderTask,
} from "./pdf-types";
// oxlint-disable-next-line import/no-unassigned-import -- a stylesheet, imported for its side effect
import "./pdf-text-layer.css";

GlobalWorkerOptions.workerSrc = workerSrc;

export async function openPdfDocument(
  data: Uint8Array,
): Promise<PdfDocumentHandle> {
  const task = getDocument({
    data,
    // Optional decoders (JPX, ICC) would fetch WebAssembly from a URL and
    // need `'wasm-unsafe-eval'`; certificates are vector text and images
    // pdf.js decodes in JavaScript.
    useWasm: false,
    // Fonts the file does not embed fall back to system fonts rather than a
    // fetch of pdf.js's standard-font data.
    useSystemFonts: true,
    enableXfa: false,
  });
  const proxy = await task.promise;
  return toDocumentHandle(proxy, () => void task.destroy());
}

function toDocumentHandle(
  proxy: PDFDocumentProxy,
  destroy: () => void,
): PdfDocumentHandle {
  const pages = new Map<number, Promise<PdfPageHandle>>();
  return {
    pageCount: proxy.numPages,
    getPage: (pageNumber) => {
      let page = pages.get(pageNumber);
      if (!page) {
        page = proxy.getPage(pageNumber).then(toPageHandle);
        pages.set(pageNumber, page);
      }
      return page;
    },
    destroy,
  };
}

function toPageHandle(page: PDFPageProxy): PdfPageHandle {
  const base = page.getViewport({ scale: 1 });
  return {
    pageNumber: page.pageNumber,
    size: { width: base.width, height: base.height },
    render: (canvas, scale, pixelRatio) => {
      const viewport = page.getViewport({ scale });
      canvas.width = Math.floor(viewport.width * pixelRatio);
      canvas.height = Math.floor(viewport.height * pixelRatio);
      const task = page.render({
        canvas,
        viewport,
        transform:
          pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
        background: "#ffffff",
      });
      return {
        promise: task.promise.catch(ignoreCancellation),
        cancel: () => task.cancel(),
      };
    },
    renderText: (container, scale) => {
      const viewport = page.getViewport({ scale });
      container.replaceChildren();
      const layer = new TextLayer({
        textContentSource: page.streamTextContent(),
        container,
        viewport,
      });
      const task: PdfRenderTask = {
        promise: layer.render().then(() => undefined, ignoreCancellation),
        cancel: () => layer.cancel(),
      };
      return task;
    },
  };
}

function ignoreCancellation(error: unknown): void {
  if (
    error instanceof Error &&
    (error.name === "RenderingCancelledException" ||
      error.name === "AbortException")
  ) {
    return;
  }
  throw error;
}
