import type { IconNode } from "lucide-react";
import { describe, expect, it } from "vitest";

import * as metrologyIcons from "./metrology";

type Point = readonly [number, number];
type Line = readonly [from: Point, to: Point];
type Element = IconNode[number];

const { metrologyIconNodes, ...iconExports } = metrologyIcons;

/** Every exported icon with its drawing, under its export name. */
const ICONS: ReadonlyArray<readonly [string, IconNode]> = Object.keys(
  iconExports,
).map((name) => [
  name,
  metrologyIconNodes.get(name.replace(/Icon$/, "")) ?? [],
]);

/** Centre lines stay inside the 2px safe padding of the 24x24 grid. */
const SAFE_MIN = 2;
const SAFE_MAX = 22;
const EPSILON = 0.01;

/** The icons drawn with a dial: a needle on a pivot dot. */
const DIAL_ICONS = [
  "CalibrationIcon",
  "DialIndicatorIcon",
  "MeasuringInstrumentIcon",
  "PressureGaugeIcon",
  "TachometerIcon",
];
/** Centre-line distance a needle tip keeps from every other stroke. */
const NEEDLE_CLEARANCE = 3;
/** Centre-line distance parallel strokes keep from each other. */
const STROKE_SPACING = 2.5;

const ARITY: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  A: 7,
};
const STEPS = 64;

/** Points along a Bézier curve of any degree, a straight line included. */
function bezier(controls: readonly Point[]): Point[] {
  return Array.from({ length: STEPS + 1 }, (_, step): Point => {
    const t = step / STEPS;
    let level = controls;
    while (level.length > 1) {
      level = level.slice(1).map((to, index): Point => {
        const from = level[index] ?? to;
        return [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t,
        ];
      });
    }
    return level[0] ?? [0, 0];
  });
}

/**
 * Points along an elliptical arc (SVG endpoint parameterisation). Only an
 * unrotated ellipse: the set draws no other, and a rotated one traced as if it
 * were upright would pass the checks on the wrong outline.
 */
function arc(
  from: Point,
  rx: number,
  ry: number,
  rotation: number,
  largeArc: boolean,
  sweep: boolean,
  to: Point,
): Point[] {
  if (rotation !== 0) {
    throw new Error(`arc with an x-axis rotation of ${String(rotation)}`);
  }
  const dx = (from[0] - to[0]) / 2;
  const dy = (from[1] - to[1]) / 2;
  // Radii too small for the chord are scaled up, as the SVG spec says.
  const scale = Math.max(
    1,
    Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)),
  );
  const a = rx * scale;
  const b = ry * scale;
  const numerator = a * a * b * b - a * a * dy * dy - b * b * dx * dx;
  const denominator = a * a * dy * dy + b * b * dx * dx;
  const factor =
    (largeArc === sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, numerator) / denominator);
  const cxPrime = (factor * a * dy) / b;
  const cyPrime = (-factor * b * dx) / a;
  const cx = cxPrime + (from[0] + to[0]) / 2;
  const cy = cyPrime + (from[1] + to[1]) / 2;
  const start = Math.atan2((dy - cyPrime) / b, (dx - cxPrime) / a);
  const end = Math.atan2((-dy - cyPrime) / b, (-dx - cxPrime) / a);
  let delta = end - start;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  return Array.from({ length: STEPS + 1 }, (_, step): Point => {
    const angle = start + (delta * step) / STEPS;
    return [cx + a * Math.cos(angle), cy + b * Math.sin(angle)];
  });
}

/**
 * The centre line of a path: sampled points, and its straight segments apart.
 * Throws on anything but the commands the set is drawn with.
 */
function tracePath(d: string): { points: Point[]; lines: Line[] } {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  if (tokens.join("") !== d.replaceAll(/[\s,]/g, "")) {
    throw new Error(`unparsed characters in "${d}"`);
  }
  const points: Point[] = [];
  const lines: Line[] = [];
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  // The last cubic control point, which a smooth curve (S) reflects.
  let lastControl: Point | undefined;
  let index = 0;
  let command = "";
  while (index < tokens.length) {
    const token = tokens[index] ?? "";
    if (/[a-zA-Z]/.test(token)) {
      command = token;
      index += 1;
      if (command.toUpperCase() === "Z") {
        points.push(...bezier([current, start]));
        lines.push([current, start]);
        current = start;
        continue;
      }
    }
    const upper = command.toUpperCase();
    const arity = ARITY[upper];
    if (arity === undefined) {
      throw new Error(`unsupported command "${command}" in "${d}"`);
    }
    const args = tokens.slice(index, index + arity).map(Number);
    if (args.length !== arity || args.some(Number.isNaN)) {
      throw new Error(`"${command}" is short of arguments in "${d}"`);
    }
    index += arity;
    const [ox, oy] = command === upper ? [0, 0] : current;
    const at = (offset: number): Point => [
      ox + (args[offset] ?? 0),
      oy + (args[offset + 1] ?? 0),
    ];
    let next: Point;
    let control: Point | undefined;
    if (upper === "M") {
      next = at(0);
      start = next;
      points.push(next);
      // Further pairs after a moveto are implicit linetos.
      command = command === upper ? "L" : "l";
    } else if (upper === "A") {
      next = at(5);
      points.push(
        ...arc(
          current,
          args[0] ?? 0,
          args[1] ?? 0,
          args[2] ?? 0,
          args[3] === 1,
          args[4] === 1,
          next,
        ),
      );
    } else if (upper === "C") {
      control = at(2);
      next = at(4);
      points.push(...bezier([current, at(0), control, next]));
    } else if (upper === "S") {
      const reflected: Point = lastControl
        ? [2 * current[0] - lastControl[0], 2 * current[1] - lastControl[1]]
        : current;
      control = at(0);
      next = at(2);
      points.push(...bezier([current, reflected, control, next]));
    } else if (upper === "Q") {
      next = at(2);
      points.push(...bezier([current, at(0), next]));
    } else {
      if (upper === "H") next = [ox + (args[0] ?? 0), current[1]];
      else if (upper === "V") next = [current[0], oy + (args[0] ?? 0)];
      else next = at(0);
      points.push(...bezier([current, next]));
      lines.push([current, next]);
    }
    lastControl = control;
    current = next;
  }
  return { points, lines };
}

function outline([tag, attrs]: Element): Point[] {
  if (tag !== "circle") return tracePath(String(attrs.d)).points;
  const [cx, cy, r] = [Number(attrs.cx), Number(attrs.cy), Number(attrs.r)];
  return Array.from({ length: STEPS }, (_, step): Point => {
    const angle = (2 * Math.PI * step) / STEPS;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
}

/** The centre of a dot, as `dot()` in metrology.ts writes one. */
function dotCentre([, attrs]: Element): Point | undefined {
  const match = /^M[\d.]+ ([\d.]+)h\.5M([\d.]+) [\d.]+v\.5$/.exec(
    String(attrs.d),
  );
  return match ? [Number(match[2]), Number(match[1])] : undefined;
}

/**
 * The needles of an icon: each straight stroke that starts on a dot, with the
 * elements it has to stay clear of (all but itself and its pivot).
 */
function needles(icon: IconNode) {
  return icon.flatMap((element) => {
    const [tag, attrs] = element;
    if (tag !== "path" || !/^M[^a-zA-Z]+[lL]?[^a-zA-Z]+$/.test(String(attrs.d)))
      return [];
    const [from, tip] = [outline(element).at(0), outline(element).at(-1)];
    const pivot = icon.find((candidate) => {
      const centre = dotCentre(candidate);
      return centre?.[0] === from?.[0] && centre?.[1] === from?.[1];
    });
    if (!pivot || !tip) return [];
    const others = icon.filter((other) => other !== element && other !== pivot);
    return [{ tip, others }];
  });
}

/**
 * The horizontal and vertical straight strokes of an icon that sit closer than
 * the spacing rule allows. Two parallel strokes crowd each other when they run
 * side by side, or, across two elements, when one ends beside the other (the
 * steps of a single outline are drawn joints, so they are left alone).
 */
function crowdedStrokes(icon: IconNode): string[] {
  const strokes = icon.flatMap((element, index) => {
    const [tag, attrs] = element;
    // A dot is a disc, not a line.
    if (tag !== "path" || dotCentre(element)) return [];
    return tracePath(String(attrs.d)).lines.flatMap(([from, to]) => {
      const horizontal = Math.abs(from[1] - to[1]) < EPSILON;
      const vertical = Math.abs(from[0] - to[0]) < EPSILON;
      if (horizontal === vertical) return [];
      const [level, a, b] = horizontal
        ? [from[1], from[0], to[0]]
        : [from[0], from[1], to[1]];
      const [start, end] = [Math.min(a, b), Math.max(a, b)];
      return [{ index, horizontal, level, start, end }];
    });
  });
  return strokes.flatMap((stroke, position) =>
    strokes.slice(position + 1).flatMap((other) => {
      if (stroke.horizontal !== other.horizontal) return [];
      const apart = Math.abs(stroke.level - other.level);
      // On one line, or far enough apart.
      if (apart < EPSILON || apart > STROKE_SPACING - EPSILON) return [];
      // Below zero the two overlap along their direction: side by side.
      const gap =
        Math.max(stroke.start, other.start) - Math.min(stroke.end, other.end);
      const reach = stroke.index === other.index ? 0 : STROKE_SPACING;
      if (gap > reach - EPSILON) return [];
      const axis = stroke.horizontal ? "y" : "x";
      return [`${axis}=${stroke.level} and ${axis}=${other.level}`];
    }),
  );
}

/** The icons a rule fails on, each with what it found: empty when all pass. */
function offenders(
  check: (icon: IconNode) => readonly string[],
  icons: typeof ICONS = ICONS,
): string[] {
  return icons.flatMap(([name, icon]) =>
    check(icon).map((found) => `${name}: ${found}`),
  );
}

describe("metrology icons", () => {
  it("draws every export as a Lucide icon", () => {
    expect(ICONS.length).toBeGreaterThan(0);
    expect(ICONS.filter(([, icon]) => icon.length === 0)).toEqual([]);
    expect(metrologyIconNodes.size).toBe(ICONS.length);
    expect(
      Object.entries(iconExports).filter(
        ([name, component]) =>
          !name.endsWith("Icon") ||
          component.displayName !== name.replace(/Icon$/, ""),
      ),
    ).toEqual([]);
  });

  it("is a set of distinct, unfilled drawings", () => {
    const drawings = ICONS.map(([, icon]) => JSON.stringify(icon));
    expect(new Set(drawings).size).toBe(ICONS.length);
    expect(
      offenders((icon) =>
        icon.flatMap(([tag, attrs]) => [
          ...("fill" in attrs ? ["has a fill"] : []),
          ...(Object.keys(attrs).some((name) => name.startsWith("stroke"))
            ? ["sets its own stroke"]
            : []),
          // A circle smaller than its stroke comes out hollow in Chromium.
          ...(tag === "circle" && Number(attrs.r) < 1.5
            ? [`circle of radius ${String(attrs.r)}`]
            : []),
        ]),
      ),
    ).toEqual([]);
  });

  it("stays inside the safe area and fills it like a Lucide glyph", () => {
    expect(
      offenders((icon) => {
        const points = icon.flatMap(outline);
        const xs = points.map(([x]) => x);
        const ys = points.map(([, y]) => y);
        const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
        const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
        const box = `x ${minX.toFixed(2)}..${maxX.toFixed(2)}, y ${minY.toFixed(2)}..${maxY.toFixed(2)}`;
        const inside =
          Math.min(minX, minY) >= SAFE_MIN - EPSILON &&
          Math.max(maxX, maxY) <= SAFE_MAX + EPSILON;
        // Optical size: the long side spans most of the grid, the drawing is
        // centred on it.
        const large = Math.max(maxX - minX, maxY - minY) >= 16;
        const centred =
          Math.abs((minX + maxX) / 2 - 12) <= 1 &&
          Math.abs((minY + maxY) / 2 - 12) <= 1;
        return [
          ...(inside ? [] : [`outside the safe area (${box})`]),
          ...(large ? [] : [`too small (${box})`]),
          ...(centred ? [] : [`off centre (${box})`]),
        ];
      }),
    ).toEqual([]);
  });

  // Finds a dial by its needle, so one drawn without a needle on a pivot dot
  // is not caught here.
  it("draws a dial only on the icons listed", () => {
    const withNeedle = ICONS.filter(([, icon]) => needles(icon).length > 0);
    expect(withNeedle.map(([name]) => name).toSorted()).toEqual(DIAL_ICONS);
  });

  it("keeps every needle clear of the scale", () => {
    expect(
      offenders((icon) =>
        needles(icon).flatMap(({ tip, others }) => {
          const nearest = Math.min(
            ...others
              .flatMap(outline)
              .map(([x, y]) => Math.hypot(x - tip[0], y - tip[1])),
          );
          return nearest >= NEEDLE_CLEARANCE
            ? []
            : [`needle tip ${nearest.toFixed(2)} from a stroke`];
        }),
      ),
    ).toEqual([]);
  });

  it("keeps horizontal and vertical strokes apart", () => {
    expect(offenders(crowdedStrokes)).toEqual([]);
  });

  it("refuses to trace what it cannot trace", () => {
    expect(() => tracePath("M2 12A6 3 30 0 1 14 12")).toThrow("rotation");
    expect(() => tracePath("M2 12T14 12")).toThrow("unsupported");
    expect(tracePath("M2 12A6 3 0 0 1 14 12").points).toHaveLength(STEPS + 2);
  });
});
