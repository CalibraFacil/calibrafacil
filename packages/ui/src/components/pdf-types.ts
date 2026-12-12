import type { PdfPageSize } from "./pdf-preview-model";

/**
 * The handles `./pdf-document` and the lazily loaded `./pdf-runtime` share:
 * a separate module so the runtime needs no import of the document module
 * (which imports it dynamically).
 */

export type PdfRenderTask = { promise: Promise<void>; cancel: () => void };

export type PdfPageHandle = {
  pageNumber: number;
  /** Size at scale 1, in PDF points (pdf.js renders 1 pt as 1 px). */
  size: PdfPageSize;
  /** Draws the page into `canvas` at `scale`, `pixelRatio` device px per CSS px. */
  render: (
    canvas: HTMLCanvasElement,
    scale: number,
    pixelRatio: number,
  ) => PdfRenderTask;
  /** Fills `container` with pdf.js's transparent, selectable text layer. */
  renderText: (container: HTMLElement, scale: number) => PdfRenderTask;
};

export type PdfDocumentHandle = {
  pageCount: number;
  getPage: (pageNumber: number) => Promise<PdfPageHandle>;
  destroy: () => void;
};
