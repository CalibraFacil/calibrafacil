import { plural } from "@lingui/core/macro";

export const PDF_TO_CSS_UNITS = 96 / 72;

const ZOOM_STEPS = [
  25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400,
] as const;

const MIN_ZOOM = ZOOM_STEPS[0];
const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1] ?? 400;

export const DEFAULT_PAGE_ASPECT = 210 / 297;

export type PdfZoom = { mode: "fit" } | { mode: "percent"; value: number };

export type PdfPageSize = { width: number; height: number };

export const VIEWER_PAGE_GUTTER = 16;

export function clampZoomPercent(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

export function fitWidthScale(
  containerWidth: number,
  pageWidth: number,
  gutter = VIEWER_PAGE_GUTTER,
): number {
  if (pageWidth <= 0) return PDF_TO_CSS_UNITS;
  const available = Math.max(containerWidth - gutter * 2, 48);
  return available / pageWidth;
}

export function zoomToScale(zoom: PdfZoom, fitScale: number): number {
  if (zoom.mode === "fit") return fitScale;
  return (clampZoomPercent(zoom.value) / 100) * PDF_TO_CSS_UNITS;
}

export function scaleToPercent(scale: number): number {
  return Math.round((scale / PDF_TO_CSS_UNITS) * 100);
}

export function stepZoom(currentScale: number, direction: 1 | -1): PdfZoom {
  const current = (currentScale / PDF_TO_CSS_UNITS) * 100;
  const tolerance = 1;
  if (direction === 1) {
    const next = ZOOM_STEPS.find((step) => step > current + tolerance);
    return { mode: "percent", value: next ?? MAX_ZOOM };
  }
  let previous: number = MIN_ZOOM;
  for (const step of ZOOM_STEPS) {
    if (step < current - tolerance) previous = step;
  }
  return { mode: "percent", value: previous };
}

export function pageAtScroll(
  pageTops: ReadonlyArray<number>,
  scrollTop: number,
  viewportHeight: number,
): number {
  if (pageTops.length === 0) return 1;
  const line = scrollTop + viewportHeight * 0.4;
  let page = 1;
  pageTops.forEach((top, index) => {
    if (top <= line) page = index + 1;
  });
  return page;
}

export function clampPage(page: number, pageCount: number): number {
  if (pageCount < 1) return 1;
  return Math.min(pageCount, Math.max(1, Math.round(page)));
}

export type ViewerKeyAction =
  | "zoom-in"
  | "zoom-out"
  | "zoom-fit"
  | "next-page"
  | "previous-page"
  | "first-page"
  | "last-page";

export type ViewerKeyInput = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
};

export function viewerKeyAction(input: ViewerKeyInput): ViewerKeyAction | null {
  if (input.altKey) return null;
  const modifier = input.ctrlKey || input.metaKey;
  if (modifier) {
    if (input.key === "+" || input.key === "=") return "zoom-in";
    if (input.key === "-" || input.key === "_") return "zoom-out";
    if (input.key === "0") return "zoom-fit";
    return null;
  }
  if (input.key === "PageDown") return "next-page";
  if (input.key === "PageUp") return "previous-page";
  if (input.key === "Home") return "first-page";
  if (input.key === "End") return "last-page";
  return null;
}

export function canvasPixelRatio(devicePixelRatio: number | undefined): number {
  if (!devicePixelRatio || !Number.isFinite(devicePixelRatio)) return 1;
  return Math.min(Math.max(devicePixelRatio, 1), 3);
}

export function pageCountLabel(pageCount: number): string {
  return plural(pageCount, {
    0: "0 páginas",
    one: "# página",
    other: "# páginas",
  });
}
