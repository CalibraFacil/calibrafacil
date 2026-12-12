import { describe, expect, it } from "vitest";

import {
  canvasPixelRatio,
  clampPage,
  clampZoomPercent,
  fitWidthScale,
  pageAtScroll,
  pageCountLabel,
  PDF_TO_CSS_UNITS,
  scaleToPercent,
  stepZoom,
  viewerKeyAction,
  zoomToScale,
} from "./pdf-preview-model";

// A4 in PDF points.
const A4_WIDTH = 595.28;

describe("fitWidthScale", () => {
  it("fits the page into the container minus a gutter on each side", () => {
    expect(fitWidthScale(832, 400, 16)).toBe(2);
  });

  it("never collapses to zero in a very narrow container", () => {
    expect(fitWidthScale(10, 400, 16)).toBeGreaterThan(0);
  });

  it("falls back to 100% for a page with no width", () => {
    expect(fitWidthScale(800, 0)).toBe(PDF_TO_CSS_UNITS);
  });
});

describe("zoomToScale / scaleToPercent", () => {
  it("uses the fit scale in fit mode", () => {
    expect(zoomToScale({ mode: "fit" }, 1.7)).toBe(1.7);
  });

  it("maps 100% to one point per 96-dpi CSS pixel", () => {
    expect(zoomToScale({ mode: "percent", value: 100 }, 9)).toBe(
      PDF_TO_CSS_UNITS,
    );
    expect(scaleToPercent(PDF_TO_CSS_UNITS)).toBe(100);
    expect(scaleToPercent(PDF_TO_CSS_UNITS * 1.5)).toBe(150);
  });

  it("clamps out-of-range percentages", () => {
    expect(clampZoomPercent(5)).toBe(25);
    expect(clampZoomPercent(9000)).toBe(400);
    expect(clampZoomPercent(Number.NaN)).toBe(100);
  });
});

describe("stepZoom", () => {
  it("steps from a fit of 87% to the presets either side", () => {
    const fit = 0.87 * PDF_TO_CSS_UNITS;
    expect(stepZoom(fit, 1)).toEqual({ mode: "percent", value: 90 });
    expect(stepZoom(fit, -1)).toEqual({ mode: "percent", value: 80 });
  });

  it("moves past a preset the zoom is already on (with a 1% tolerance)", () => {
    expect(stepZoom(PDF_TO_CSS_UNITS, 1)).toEqual({
      mode: "percent",
      value: 110,
    });
    expect(stepZoom(0.996 * PDF_TO_CSS_UNITS, 1)).toEqual({
      mode: "percent",
      value: 110,
    });
    expect(stepZoom(PDF_TO_CSS_UNITS, -1)).toEqual({
      mode: "percent",
      value: 90,
    });
  });

  it("stops at the ends of the range", () => {
    expect(stepZoom(4 * PDF_TO_CSS_UNITS, 1)).toEqual({
      mode: "percent",
      value: 400,
    });
    expect(stepZoom(0.25 * PDF_TO_CSS_UNITS, -1)).toEqual({
      mode: "percent",
      value: 25,
    });
  });
});

describe("pageAtScroll", () => {
  // Three A4 pages at fit, 16 px apart.
  const height = A4_WIDTH * 1.414;
  const tops = [16, 16 + height + 16, 16 + (height + 16) * 2];

  it("is page 1 at the top", () => {
    expect(pageAtScroll(tops, 0, 800)).toBe(1);
  });

  it("switches once the next page reaches 40% down the view", () => {
    const second = tops[1] ?? 0;
    expect(pageAtScroll(tops, second - 800 * 0.4 - 1, 800)).toBe(1);
    expect(pageAtScroll(tops, second - 800 * 0.4, 800)).toBe(2);
  });

  it("is the last page at the bottom, and page 1 with no pages", () => {
    expect(pageAtScroll(tops, 99_999, 800)).toBe(3);
    expect(pageAtScroll([], 500, 800)).toBe(1);
  });
});

describe("clampPage", () => {
  it("keeps the page within the document", () => {
    expect(clampPage(0, 3)).toBe(1);
    expect(clampPage(4, 3)).toBe(3);
    expect(clampPage(2, 3)).toBe(2);
    expect(clampPage(2, 0)).toBe(1);
  });
});

function key(
  k: string,
  mods: Partial<Record<"ctrl" | "meta" | "alt", boolean>> = {},
) {
  return viewerKeyAction({
    key: k,
    ctrlKey: mods.ctrl ?? false,
    metaKey: mods.meta ?? false,
    altKey: mods.alt ?? false,
  });
}

describe("viewerKeyAction", () => {
  it("zooms with Ctrl or ⌘ and + / = / − / 0", () => {
    expect(key("+", { ctrl: true })).toBe("zoom-in");
    expect(key("=", { meta: true })).toBe("zoom-in");
    expect(key("-", { ctrl: true })).toBe("zoom-out");
    expect(key("0", { meta: true })).toBe("zoom-fit");
  });

  it("leaves bare + / − to the page (no modifier, no zoom)", () => {
    expect(key("+")).toBeNull();
    expect(key("-")).toBeNull();
  });

  it("moves between pages with PageUp/PageDown/Home/End", () => {
    expect(key("PageDown")).toBe("next-page");
    expect(key("PageUp")).toBe("previous-page");
    expect(key("Home")).toBe("first-page");
    expect(key("End")).toBe("last-page");
  });

  it("ignores Alt chords and other keys (Esc belongs to the dialog)", () => {
    expect(key("PageDown", { alt: true })).toBeNull();
    expect(key("Escape")).toBeNull();
    expect(key("a", { ctrl: true })).toBeNull();
  });
});

describe("canvasPixelRatio / pageCountLabel", () => {
  it("caps the canvas pixel ratio between 1 and 3", () => {
    expect(canvasPixelRatio(undefined)).toBe(1);
    expect(canvasPixelRatio(0.5)).toBe(1);
    expect(canvasPixelRatio(2)).toBe(2);
    expect(canvasPixelRatio(4)).toBe(3);
  });

  it("says page or pages", () => {
    expect(pageCountLabel(1)).toBe("1 página");
    expect(pageCountLabel(3)).toBe("3 páginas");
  });
});
