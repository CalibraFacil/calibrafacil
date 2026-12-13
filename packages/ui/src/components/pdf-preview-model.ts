/**
 * Pure logic behind `@calibra-facil/ui/pdf-preview`: zoom steps, the
 * fit-to-width scale, which page the scroll position shows and the viewer's
 * keyboard map. No pdf.js and no DOM here, so it is tested in plain node.
 */

import { plural } from "@lingui/core/macro";

/** CSS pixels per PDF point: pdf.js renders 1 pt as 1 px at scale 1. */
export const PDF_TO_CSS_UNITS = 96 / 72;

/** Zoom presets, in percent of the page's real size (100% = 1 pt at 96 dpi). */
const ZOOM_STEPS = [
  25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400,
] as const;

const MIN_ZOOM = ZOOM_STEPS[0];
const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1] ?? 400;

/** A4 portrait, the shape shown before the document says otherwise. */
export const DEFAULT_PAGE_ASPECT = 210 / 297;

export type PdfZoom = { mode: "fit" } | { mode: "percent"; value: number };

export type PdfPageSize = { width: number; height: number };

/** Gap kept between the page and the scroll area's sides at fit-to-width. */
export const VIEWER_PAGE_GUTTER = 16;

export function clampZoomPercent(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

/**
 * The pdf.js scale that fits a page of `pageWidth` points into a container of
 * `containerWidth` CSS pixels, leaving `gutter` on each side.
 */
export function fitWidthScale(
  containerWidth: number,
  pageWidth: number,
  gutter = VIEWER_PAGE_GUTTER,
): number {
  if (pageWidth <= 0) return PDF_TO_CSS_UNITS;
  const available = Math.max(containerWidth - gutter * 2, 48);
  return available / pageWidth;
}

/** The pdf.js scale for a zoom, given the fit-to-width scale. */
export function zoomToScale(zoom: PdfZoom, fitScale: number): number {
  if (zoom.mode === "fit") return fitScale;
  return (clampZoomPercent(zoom.value) / 100) * PDF_TO_CSS_UNITS;
}

/** The zoom as a whole percentage, for the toolbar readout. */
export function scaleToPercent(scale: number): number {
  return Math.round((scale / PDF_TO_CSS_UNITS) * 100);
}

/**
 * The next preset above (`direction` 1) or below (-1) the current scale.
 * From fit-to-width the step starts at whatever percentage fit means now, so
 * "+" always grows the page and "−" always shrinks it.
 */
export function stepZoom(currentScale: number, direction: 1 | -1): PdfZoom {
  const current = (currentScale / PDF_TO_CSS_UNITS) * 100;
  // A small tolerance so 99.6% (a fit that is nearly 100%) steps to 110%,
  // not to 100%, which would look like nothing happened.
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

/**
 * The page the reader is on: the last page whose top edge has passed a line
 * 40% down the visible area (a page counts once it fills most of the view).
 * `pageTops` are offsets from the top of the scroll content, in order.
 */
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

/**
 * The viewer's keyboard map. Zoom needs Ctrl (⌘ on macOS) like the browser's
 * own zoom, which it replaces while the viewer has focus; page keys work bare.
 * Esc is the dialog's own.
 */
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

/** Device pixels per CSS pixel for canvases, capped to bound memory. */
export function canvasPixelRatio(devicePixelRatio: number | undefined): number {
  if (!devicePixelRatio || !Number.isFinite(devicePixelRatio)) return 1;
  return Math.min(Math.max(devicePixelRatio, 1), 3);
}

/** "1 página" / "3 páginas". */
export function pageCountLabel(pageCount: number): string {
  return plural(pageCount, {
    0: "0 páginas",
    one: "# página",
    other: "# páginas",
  });
}
