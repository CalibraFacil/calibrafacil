/**
 * Metrology icons: the calibration-laboratory concepts Lucide has no glyph for
 * (instrument families, the calibration flow, uncertainty, traceability,
 * accreditation, the quality system).
 *
 * Each export is a Lucide icon component built with `createLucideIcon`, so it
 * renders as `<AnalyticalBalanceIcon className="size-4" />`, takes the same
 * props as any `lucide-react` icon and can be mixed with them in one icon map
 * (`LucideIcon`).
 *
 * Drawing rules (the Lucide conventions): 24x24 grid, centre lines inside the
 * 2..22 safe area, round caps and joins, `currentColor`, no fills. The nodes
 * carry no stroke attributes: the `<svg>` Lucide renders sets them, so every
 * element, dots included, takes the icon's stroke width (Lucide's 2 by
 * default) and a consumer's `strokeWidth` scales the whole drawing together.
 *
 * A dial is drawn one way everywhere: a needle that starts on a pivot dot and
 * ends at least 3 units short of every other stroke, centre line to centre
 * line (1 clear unit at stroke 2); scale marks grow inward from the rim. Only
 * the instruments and `CalibrationIcon` carry a dial: at 16px a dial inside a
 * container is noise. The flow icons name their container instead (balloon,
 * clipboard, pin, book, page, calendar), each with one plain inner glyph.
 *
 * Shared vocabulary: a ring of radius 2 with capped whiskers is a result with
 * its uncertainty, a capped bar is an interval, a full-width line is a limit.
 *
 * Parallel strokes sit at least 2.5 units apart, centre line to centre line,
 * and no line is dashed (a dash turns grey at 1x).
 *
 * `metrology.test.ts` enforces the safe area, the optical size, the list of
 * icons allowed a dial, the needle clearance and the 2.5 spacing of horizontal
 * and vertical strokes, on the nodes `metrologyIconNodes` keeps. It finds a
 * dial by its needle (a straight stroke that starts on a dot), so a dial drawn
 * any other way would get past the list. The same spacing on curves and
 * diagonals, and the no-dash rule, are kept by eye at 16px.
 */
import { createLucideIcon } from "lucide-react";
import type { IconNode, LucideIcon } from "lucide-react";

/** A path's `d`, a stroked circle or a dot. */
type Shape =
  | string
  | { readonly circle: readonly [cx: number, cy: number, r: number] }
  | { readonly dot: readonly [x: number, y: number] };

/**
 * A dot: two crossed strokes of length 0.5, which the round caps turn into a
 * disc half a unit wider than the stroke. Open strokes, so no renderer leaves
 * a hole in it (a circle smaller than its stroke comes out hollow in
 * Chromium).
 */
function dot(x: number, y: number): string {
  return `M${coordinate(x - 0.25)} ${coordinate(y)}h.5M${coordinate(x)} ${coordinate(y - 0.25)}v.5`;
}

/** A coordinate as path data: two decimals, no binary-fraction noise. */
function coordinate(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const nodes = new Map<string, IconNode>();

/**
 * Every drawing by icon name (`MeasuringInstrument` for
 * `MeasuringInstrumentIcon`), for the geometry checks in `metrology.test.ts`.
 * An icon a bundle never imports is dropped with its entry.
 */
export const metrologyIconNodes: ReadonlyMap<string, IconNode> = nodes;

function icon(name: string, ...shapes: readonly Shape[]): LucideIcon {
  const node = shapes.map((shape, index): IconNode[number] => {
    const key = String(index);
    if (typeof shape === "string") {
      return ["path", { d: shape, key }];
    }
    if ("dot" in shape) {
      return ["path", { d: dot(...shape.dot), key }];
    }
    const [cx, cy, r] = shape.circle;
    return ["circle", { cx: String(cx), cy: String(cy), r: String(r), key }];
  });
  nodes.set(name, node);
  return createLucideIcon(name, node);
}

// ---------------------------------------------------------------------------
// Instrument families
// ---------------------------------------------------------------------------

/**
 * A measuring instrument in general, the customer's item: a dial with its
 * asset tag tied on. The rim runs off its right-hand point into the string,
 * which ends in the eyelet at the narrow end of the tag; the tag hangs 30
 * degrees off the vertical, swung in under the dial (an upright tag with a
 * centred eyelet reads as a padlock, a tag hung out to the lower right turns
 * the dial into a magnifier). No scale marks: the tag is the second idea, a
 * third is noise at 16px. `CalibrationIcon` is the act, this is the object.
 * pt-BR: instrumento de medição, ativo.
 */
export const MeasuringInstrumentIcon: LucideIcon = /* @__PURE__ */ icon(
  "MeasuringInstrument",
  "M9.66 18.46A8 8 0 1 1 18.5 10.5V14.67",
  "M10.5 10.5 7.5 7.5",
  { dot: [10.5, 10.5] },
  "M17.93 12.29A2.32 2.32 0 0 1 19.75 12.5A2.32 2.32 0 0 1 20.85 13.97L21.1 15.04A2.52 2.52 0 0 1 20.83 16.88L18.46 20.99A1 1 0 0 1 17.09 21.36L13.41 19.23A1 1 0 0 1 13.04 17.87L15.42 13.75A2.52 2.52 0 0 1 16.88 12.6Z",
  { dot: [18.5, 14.67] },
);

/**
 * Analytical balance: weighing pan inside a draft shield, on a base with
 * display (OIML R 76 class I/II).
 * pt-BR: balança analítica.
 */
export const AnalyticalBalanceIcon: LucideIcon = /* @__PURE__ */ icon(
  "AnalyticalBalance",
  "M5 16.5v-12A2.5 2.5 0 0 1 7.5 2h9A2.5 2.5 0 0 1 19 4.5v12",
  "M4.5 16.5h15A2.5 2.5 0 0 1 22 19v.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 19.5V19a2.5 2.5 0 0 1 2.5-2.5Z",
  "M8.5 11.5h7M12 11.5v5",
  "M10 19.25h4",
);

/**
 * Platform scale with a column indicator, a load on the platform: the
 * non-automatic weighing instrument of commerce and industry (class III/IIII).
 * pt-BR: balança, instrumento de pesagem não automático (IPNA).
 */
export const WeighingScaleIcon: LucideIcon = /* @__PURE__ */ icon(
  "WeighingScale",
  "M4 17h9.5a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2Z",
  "M15.5 19.5h3M18.5 9v13",
  "M16.5 2.5h4A1.5 1.5 0 0 1 22 4v3.5A1.5 1.5 0 0 1 20.5 9h-4A1.5 1.5 0 0 1 15 7.5V4a1.5 1.5 0 0 1 1.5-1.5Z",
  "M17.5 5.75h2",
  "M5 17 6.25 12h5l1.25 5",
  "M7 12v-.5a1.75 1.75 0 0 1 3.5 0v.5",
);

/**
 * Standard weight: the knobbed cylinder of OIML R 111 (classes E1 to M3).
 * pt-BR: peso-padrão, massa-padrão.
 */
export const MassStandardIcon: LucideIcon = /* @__PURE__ */ icon(
  "MassStandard",
  "M10.5 8a3 3 0 0 1 0-6h3a3 3 0 0 1 0 6v3H17a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3.5Z",
  "M10 16.5h4",
);

/**
 * A set of standard weights, larger and smaller: the combination that makes up
 * a load.
 * pt-BR: jogo de pesos-padrão, composição de pesos.
 */
export const MassStandardSetIcon: LucideIcon = /* @__PURE__ */ icon(
  "MassStandardSet",
  "M5.75 7.5a2 2 0 0 1 0-4h2.5a2 2 0 0 1 0 4v3H9.5a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h1.25Z",
  "M16.75 12a1.25 1.25 0 0 1 0-2.5h2.5a1.25 1.25 0 0 1 0 2.5v2.5H20a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-3a1.5 1.5 0 0 1 1.5-1.5h.75Z",
);

/**
 * Bourdon pressure gauge: dial, needle and the threaded connection below.
 * pt-BR: manômetro, vacuômetro.
 */
export const PressureGaugeIcon: LucideIcon = /* @__PURE__ */ icon(
  "PressureGauge",
  { circle: [12, 10.5, 8.5] },
  "M10.5 18.9V22M13.5 18.9V22M8.5 22h7",
  "M12 10.5l3.25-3.25",
  { dot: [12, 10.5] },
  "M3.5 10.5h2.25M12 2v2.25M20.5 10.5h-2.25",
);

/**
 * Thermo-hygrometer: one instrument reading temperature and relative humidity.
 * pt-BR: termohigrômetro.
 */
export const ThermoHygrometerIcon: LucideIcon = /* @__PURE__ */ icon(
  "ThermoHygrometer",
  "M7.5 2.5h9a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-9a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5Z",
  "M7.75 6.5v6.25",
  { circle: [7.75, 15, 2.25] },
  "M15.75 8.5c1.5 2 3 3.75 3 5.75a3 3 0 0 1-6 0c0-2 1.5-3.75 3-5.75Z",
);

/**
 * Vernier caliper: beam, fixed jaw and sliding jaw.
 * pt-BR: paquímetro.
 */
export const VernierCaliperIcon: LucideIcon = /* @__PURE__ */ icon(
  "VernierCaliper",
  "M22 5H4a2 2 0 0 0-2 2v5.5l4.5 6.5V9H22Z",
  "M10 9v10l4.5-6.5V9",
  "M17 5v1.75M19.5 5v1.75",
);

/**
 * Outside micrometer: frame, anvil and spindle, sleeve and thimble.
 * pt-BR: micrômetro.
 */
export const MicrometerIcon: LucideIcon = /* @__PURE__ */ icon(
  "Micrometer",
  "M2 4h3v8.5a2.75 2.75 0 0 0 5.5 0V4h3v8.5a5.75 5.75 0 0 1-11.5 0Z",
  "M5 8h1M10.5 8H9",
  "M13.5 6.5H18M13.5 9.5H18",
  "M18 4h3a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3Z",
);

/**
 * Dial indicator: dial on the axis of its plunger, the stem cap above and the
 * long plunger down to the contact point below.
 * pt-BR: relógio comparador.
 */
export const DialIndicatorIcon: LucideIcon = /* @__PURE__ */ icon(
  "DialIndicator",
  { circle: [12, 11, 7] },
  "M12 4V2",
  "M12 18v4",
  "M12 11 9.25 8.25",
  { dot: [12, 11] },
);

/**
 * Gauge block: the block and the length it materialises.
 * pt-BR: bloco-padrão.
 */
export const GaugeBlockIcon: LucideIcon = /* @__PURE__ */ icon(
  "GaugeBlock",
  "M5.5 3h6A1.5 1.5 0 0 1 13 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-6A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3Z",
  "M18.5 3v18M16.5 3h4M16.5 21h4",
  "M7 12h3",
);

/**
 * Torque wrench: ratchet head, shaft and grip, with the applied moment.
 * pt-BR: torquímetro.
 */
export const TorqueWrenchIcon: LucideIcon = /* @__PURE__ */ icon(
  "TorqueWrench",
  { circle: [15.5, 8.5, 3.25] },
  "M13.2 10.8 9.56 14.44",
  "M9.56 16.56l-4.5 4.5a1.5 1.5 0 0 1-2.12-2.12l4.5-4.5a1.5 1.5 0 0 1 2.12 2.12Z",
  "M9.87 5.25a6.5 6.5 0 0 1 10.61-.93",
  "M20.5 2v2.3h-2.3",
);

/**
 * S-type load cell between its two rod ends: force measurement.
 * pt-BR: célula de carga, dinamômetro.
 */
export const LoadCellIcon: LucideIcon = /* @__PURE__ */ icon(
  "LoadCell",
  "M6.5 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  "M4.5 9.75H14M19.5 14.25H10",
  "M12 5V2M12 19v3",
);

/**
 * Handheld digital multimeter: display, function selector and input jacks.
 * pt-BR: multímetro.
 */
export const MultimeterIcon: LucideIcon = /* @__PURE__ */ icon(
  "Multimeter",
  "M8 2h8a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z",
  "M8.5 5.5h7V9h-7Z",
  { circle: [12, 14, 2.75] },
  { dot: [9.5, 19.25] },
  { dot: [14.5, 19.25] },
);

/**
 * Tachometer: rotational-speed dial with its upper range marked.
 * pt-BR: tacômetro.
 */
export const TachometerIcon: LucideIcon = /* @__PURE__ */ icon(
  "Tachometer",
  "M4.93 20.32a10 10 0 1 1 14.14 0",
  "M16.18 8.27a6.5 6.5 0 0 1 1.14 8.71",
  "M12 13.25 8.85 8.74",
  { dot: [12, 13.25] },
);

/**
 * Volumetric flask: long neck with the graduation mark, round body.
 * pt-BR: balão volumétrico, vidraria volumétrica.
 */
export const VolumetricFlaskIcon: LucideIcon = /* @__PURE__ */ icon(
  "VolumetricFlask",
  "M10 2v7.84a6 6 0 0 0-.4 11.16h4.8A6 6 0 0 0 14 9.84V2",
  "M9 2h6",
  "M10 6.5h4",
);

/**
 * Volumetric pipette: bulb, graduation mark and a delivered drop.
 * pt-BR: pipeta volumétrica.
 */
export const VolumetricPipetteIcon: LucideIcon = /* @__PURE__ */ icon(
  "VolumetricPipette",
  "M20.5 3.5 16.68 7.32",
  "M16.68 10.15l-3.53 3.53a2 2 0 0 1-2.83-2.83l3.53-3.53a2 2 0 0 1 2.83 2.83Z",
  "M10.32 13.68 6 18",
  "M17.9 4.7l1.4 1.4",
  { dot: [3.9, 20.1] },
);

/**
 * Tape measure: case, reel and the blade with its end hook.
 * pt-BR: trena, escala métrica.
 */
export const MeasuringTapeIcon: LucideIcon = /* @__PURE__ */ icon(
  "MeasuringTape",
  "M2 8a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v10H6a4 4 0 0 1-4-4Z",
  { circle: [9, 11, 2.5] },
  "M16 14.5h6V20M16 18h6",
);

/**
 * Climatic chamber or oven: control panel above, conditioned volume below.
 * pt-BR: câmara climática, estufa, banho térmico.
 */
export const ClimaticChamberIcon: LucideIcon = /* @__PURE__ */ icon(
  "ClimaticChamber",
  "M6 2h12a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z",
  "M3 7.5h18",
  { dot: [6.75, 4.75] },
  "M12.5 4.75h5",
  "M9.5 11c1.5 2-1.5 5.5 0 7.5M14.5 11c1.5 2-1.5 5.5 0 7.5",
);

// ---------------------------------------------------------------------------
// The calibration flow
// ---------------------------------------------------------------------------

/**
 * Calibration: the indication read against the reference mark of the scale.
 * Deliberately not a wrench: calibration compares, it does not adjust (VIM 2.39).
 * pt-BR: calibração.
 */
export const CalibrationIcon: LucideIcon = /* @__PURE__ */ icon(
  "Calibration",
  "M2 16a10 10 0 0 1 20 0v.5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 16.5Z",
  "M12 6v2.5M3.34 11 5.5 12.25M20.66 11 18.5 12.25",
  "M12 15l2.8-5.25",
  { dot: [12, 15] },
);

/**
 * Calibration request: the customer asks the laboratory for a new service.
 * pt-BR: solicitação de calibração.
 */
export const CalibrationRequestIcon: LucideIcon = /* @__PURE__ */ icon(
  "CalibrationRequest",
  "M6 3h12a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-7l-5 3.5V18a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z",
  "M12 7.5v6M9 10.5h6",
);

/**
 * Service order: the work sheet that carries the instruments through the lab,
 * items listed and checked off.
 * pt-BR: ordem de serviço (OS).
 */
export const ServiceOrderIcon: LucideIcon = /* @__PURE__ */ icon(
  "ServiceOrder",
  "M8.5 4.5h-2A2.5 2.5 0 0 0 4 7v12.5A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5V7a2.5 2.5 0 0 0-2.5-2.5h-2",
  "M10 2h4a1.5 1.5 0 0 1 1.5 1.5v2A1.5 1.5 0 0 1 14 7h-4a1.5 1.5 0 0 1-1.5-1.5v-2A1.5 1.5 0 0 1 10 2Z",
  "M8 9.75h8M8 12.75h4",
  "M10 16.75l2.25 2.25 4.25-5",
);

/**
 * On-site visit: calibration at the customer's premises.
 * pt-BR: visita in loco, calibração em campo.
 */
export const OnSiteVisitIcon: LucideIcon = /* @__PURE__ */ icon(
  "OnSiteVisit",
  "M12 22c-1.75-2-7.5-6.75-7.5-12.5a7.5 7.5 0 0 1 15 0c0 5.75-5.75 10.5-7.5 12.5Z",
  { circle: [12, 9.5, 2.5] },
);

/**
 * Calibration certificate: the issued document that reports the results, with
 * the laboratory's seal, a rosette on two splayed ribbon tails.
 * pt-BR: certificado de calibração.
 */
export const CalibrationCertificateIcon: LucideIcon = /* @__PURE__ */ icon(
  "CalibrationCertificate",
  "M13.5 2h-6A3.5 3.5 0 0 0 4 5.5v13A3.5 3.5 0 0 0 7.5 22h9a3.5 3.5 0 0 0 3.5-3.5v-10Z",
  "M13.5 2v3.5a3 3 0 0 0 3 3H20",
  { circle: [12, 12.5, 3] },
  "M10.25 14.95 8.75 19.5l3.25-1.75 3.25 1.75-1.5-4.55",
);

/**
 * Calibration label: the sticker on the instrument with date and next due.
 * pt-BR: etiqueta de calibração.
 */
export const CalibrationLabelIcon: LucideIcon = /* @__PURE__ */ icon(
  "CalibrationLabel",
  "M22 12V8a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h10Z",
  "M22 12h-4a3 3 0 0 0-3 3v4",
  "M6 9.5h7M6 13.5h4.5",
);

/**
 * Calibration method: the laboratory's procedure book for a measurement.
 * pt-BR: método de calibração, procedimento.
 */
export const CalibrationMethodIcon: LucideIcon = /* @__PURE__ */ icon(
  "CalibrationMethod",
  "M7 2h10a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z",
  "M8 2v20",
  "M11.25 6.75h5.25M11.25 11.25h5.25M11.25 15.75h2.5",
);

/**
 * Calibration interval: the span on the calendar from one calibration to the
 * next due date.
 * pt-BR: intervalo de calibração, próxima calibração, vencimento.
 */
export const CalibrationIntervalIcon: LucideIcon = /* @__PURE__ */ icon(
  "CalibrationInterval",
  "M7 4h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z",
  "M8 2v4M16 2v4",
  "M3 9.5h18",
  "M7.5 15.75h9M7.5 13.5v4.5M16.5 13.5v4.5",
);

// ---------------------------------------------------------------------------
// Metrology concepts
// ---------------------------------------------------------------------------

/**
 * Reference standard: a standard weight kept under a bell jar, on its base
 * plate. The glass is taller than wide, straight-walled, domed, and has no
 * knob (a low wide dome with a button on top is a desk bell, a flat-topped
 * glass is the draft shield of `AnalyticalBalanceIcon`). It is wide enough
 * for a weight six pixels across at 16px: in a narrower glass the weight is a
 * blob. The weight is a closed body clear of the plate and of the glass (an
 * open shape standing on the base line reads as a doorway) and a trapezoid,
 * wider at the foot, under a knob narrower than its top (a square body under
 * a bar is a padlock, a ring on top is its shackle, a narrow top is a
 * flask). The knob and the neck are single strokes (an outlined knob this
 * small fills in), the neck ending on the body.
 * pt-BR: padrão de referência, padrão de trabalho.
 */
export const ReferenceStandardIcon: LucideIcon = /* @__PURE__ */ icon(
  "ReferenceStandard",
  "M5.25 18.75V9a6.75 6.75 0 0 1 13.5 0v9.75",
  "M3.75 18.75h16.5a1.5 1.5 0 0 1 0 3H3.75a1.5 1.5 0 0 1 0-3Z",
  "M10.5 6.75h3M12 6.75v3M10.75 9.75h2.5Q14.25 9.75 14.49 10.72L15.51 14.78Q15.75 15.75 14.75 15.75h-5.5Q8.25 15.75 8.49 14.78L9.51 10.72Q9.75 9.75 10.75 9.75Z",
);

/**
 * Metrological traceability: the pyramid from the SI down to the instrument,
 * one calibration per level.
 * pt-BR: rastreabilidade metrológica, cadeia de rastreabilidade.
 */
export const TraceabilityChainIcon: LucideIcon = /* @__PURE__ */ icon(
  "TraceabilityChain",
  "M11.45 3.86Q12 2.8 12.55 3.86L20.8 19.67Q21.5 21 20 21H4Q2.5 21 3.2 19.67Z",
  "M8.5 9.5h7",
  "M5.5 15.25h13",
);

/**
 * Expanded uncertainty: the distribution and the coverage interval y ± U
 * (GUM, k = 2 for about 95 %).
 * pt-BR: incerteza expandida (U), fator de abrangência k.
 */
export const ExpandedUncertaintyIcon: LucideIcon = /* @__PURE__ */ icon(
  "ExpandedUncertainty",
  "M2 14.5c4 0 5.5-11.5 10-11.5s6 11.5 10 11.5",
  "M6 17.5v4M18 17.5v4M6 19.5h12",
  { dot: [12, 19.5] },
);

/**
 * Uncertainty budget: the contributions ranked, largest first, and the ±
 * they combine into.
 * pt-BR: planilha de incerteza, balanço de incertezas.
 */
export const UncertaintyBudgetIcon: LucideIcon = /* @__PURE__ */ icon(
  "UncertaintyBudget",
  "M3 4.5h16M3 10h10M3 15.5h5",
  "M17.5 13v5M15 15.5h5",
  "M15 20.5h5",
);

/**
 * Decision rule: a result whose uncertainty reaches past the acceptance limit
 * into the guard band below the tolerance limit (ILAC-G8).
 * pt-BR: regra de decisão, zona de guarda.
 */
export const DecisionRuleIcon: LucideIcon = /* @__PURE__ */ icon(
  "DecisionRule",
  "M3 2.75h18",
  "M3 10.25h4.5M16.5 10.25h4.5",
  "M12 6.5v5.25M12 15.75V21M10 6.5h4M10 21h4",
  { circle: [12, 13.75, 2] },
);

/**
 * In tolerance: the result and its uncertainty inside both limits.
 * pt-BR: dentro da tolerância, conforme.
 */
export const InToleranceIcon: LucideIcon = /* @__PURE__ */ icon(
  "InTolerance",
  "M3 4.5h18M3 19.5h18",
  "M12 7.5V10M12 14v2.5M10 7.5h4M10 16.5h4",
  { circle: [12, 12, 2] },
);

/**
 * Out of tolerance: the result beyond the upper limit.
 * pt-BR: fora de tolerância, não conforme.
 */
export const OutOfToleranceIcon: LucideIcon = /* @__PURE__ */ icon(
  "OutOfTolerance",
  "M3 14h18M3 21h18",
  "M12 2.5v2M12 8.5v2M10 2.5h4M10 10.5h4",
  { circle: [12, 6.5, 2] },
);

/**
 * Drift: the value leaving its nominal line over time.
 * pt-BR: deriva.
 */
export const DriftIcon: LucideIcon = /* @__PURE__ */ icon(
  "Drift",
  "M2.5 18H6c6 0 10.5-4.5 14-13.5",
  "M17.5 6.15 20 4.5l.7 2.9",
  "M14.5 18H22",
);

/**
 * Control chart: the monitored value between its control limits.
 * pt-BR: carta de controle, CEP.
 */
export const ControlChartIcon: LucideIcon = /* @__PURE__ */ icon(
  "ControlChart",
  "M3 4.5h18",
  "M3 19.5h18",
  "M3 13.5l4.5-4 4.5 5.5 4.5-6.5 4.5 4",
);

/**
 * Environmental conditions during the calibration: temperature and relative
 * humidity.
 * pt-BR: condições ambientais.
 */
export const EnvironmentalConditionsIcon: LucideIcon = /* @__PURE__ */ icon(
  "EnvironmentalConditions",
  "M8.5 4.5a2.5 2.5 0 0 0-5 0v10.96a3.75 3.75 0 1 0 5 0Z",
  "M6 10.5v7.75",
  "M17 7c1.75 2.5 3.5 4.75 3.5 7.25a3.5 3.5 0 0 1-7 0c0-2.5 1.75-4.75 3.5-7.25Z",
);

// ---------------------------------------------------------------------------
// Accreditation and the quality system
// ---------------------------------------------------------------------------

/**
 * Accreditation seal: the scalloped mark of an accredited laboratory (Cgcre,
 * RBC, ILAC-MRA). Eight lobes: the points lie on radius 8.25, every 45 degrees
 * from -67.5, joined by arcs of radius 3.5.
 * pt-BR: selo de acreditação, símbolo de acreditação.
 */
export const AccreditationSealIcon: LucideIcon = /* @__PURE__ */ icon(
  "AccreditationSeal",
  "M15.16 4.38a3.5 3.5 0 0 1 4.46 4.46 3.5 3.5 0 0 1 0 6.32 3.5 3.5 0 0 1-4.46 4.46 3.5 3.5 0 0 1-6.32 0 3.5 3.5 0 0 1-4.46-4.46 3.5 3.5 0 0 1 0-6.32 3.5 3.5 0 0 1 4.46-4.46 3.5 3.5 0 0 1 6.32 0Z",
  "M8.5 12.25l2.5 2.5 4.5-5",
);

/**
 * Accredited scope: the measuring range the accreditation covers, with its CMC.
 * pt-BR: escopo acreditado, CMC.
 */
export const AccreditedScopeIcon: LucideIcon = /* @__PURE__ */ icon(
  "AccreditedScope",
  "M7 7.5l3.5 3.5 6.5-8.5",
  "M3 19h18M3 16.5v5M21 16.5v5",
);

/**
 * Digital signature with a qualified certificate (ICP-Brasil, PAdES).
 * pt-BR: assinatura digital ICP-Brasil.
 */
export const DigitalSignatureIcon: LucideIcon = /* @__PURE__ */ icon(
  "DigitalSignature",
  "M2.5 12.25c2-4.5 4.5-9 6-8s-2.5 8-1 9 3-4.5 4.5-4.5 0 4 1.75 4 2.25-2.5 4.25-2.5",
  "M2.5 17.75h10",
  "M16.5 15.75h4a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-2a1.5 1.5 0 0 1 1.5-1.5Z",
  "M16.75 15.75a1.75 1.75 0 0 1 3.5 0",
);

/**
 * Nonconformity: the reject tag tied to nonconforming work or equipment.
 * pt-BR: não conformidade (NC), trabalho não conforme.
 */
export const NonconformityIcon: LucideIcon = /* @__PURE__ */ icon(
  "Nonconformity",
  "M12 2.5H5A2.5 2.5 0 0 0 2.5 5v7l8.75 8.75a2.475 2.475 0 0 0 3.5 0l6-6a2.475 2.475 0 0 0 0-3.5Z",
  { circle: [7, 7, 1.5] },
  "M11 11l5 5M16 11l-5 5",
);

/**
 * Corrective action: going back round to the cause.
 * pt-BR: ação corretiva, CAPA.
 */
export const CorrectiveActionIcon: LucideIcon = /* @__PURE__ */ icon(
  "CorrectiveAction",
  "M3.81 14.33A9 9 0 1 0 6.48 5.31L2.5 9.5",
  "M2.5 4.5v5h5",
  { dot: [12.5, 12] },
);

/**
 * Proficiency test: the participants' results set against the assigned value,
 * the centre of the target.
 * pt-BR: ensaio de proficiência, comparação interlaboratorial.
 */
export const ProficiencyTestIcon: LucideIcon = /* @__PURE__ */ icon(
  "ProficiencyTest",
  { circle: [12, 12, 10] },
  { circle: [12, 12, 4.5] },
  { dot: [12, 12] },
  { dot: [16.66, 6.45] },
  { dot: [5.19, 14.48] },
);

/**
 * Quality assurance: a record checked, under the shield of the management
 * system. No lens: the search trigger owns the magnifier.
 * pt-BR: garantia da qualidade, sistema de gestão.
 */
export const QualityAssuranceIcon: LucideIcon = /* @__PURE__ */ icon(
  "QualityAssurance",
  "M12 2c-2.25 1.75-5 2.75-8 3v6.25c0 5 3.25 8.75 8 10.75 4.75-2 8-5.75 8-10.75V5c-3-.25-5.75-1.25-8-3Z",
  "M9.5 7.5h5",
  "M8.5 13.5l2.5 2.5 4.5-5",
);
