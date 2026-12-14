import type { PdfPageSize } from "./pdf-preview-model";

export type PdfRenderTask = { promise: Promise<void>; cancel: () => void };

export type PdfPageHandle = {
  pageNumber: number;
  size: PdfPageSize;
  render: (
    canvas: HTMLCanvasElement,
    scale: number,
    pixelRatio: number,
  ) => PdfRenderTask;
  renderText: (container: HTMLElement, scale: number) => PdfRenderTask;
};

export type PdfDocumentHandle = {
  pageCount: number;
  getPage: (pageNumber: number) => Promise<PdfPageHandle>;
  destroy: () => void;
};
