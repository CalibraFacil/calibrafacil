import { normalizeEngineOptions as real } from "../../../../src/engine/options.js";
import { wrapPublic } from "./wrap.js";

export { ENGINE_VERSION, METHOD_ENGINE_OPTIONS } from "../../../../src/engine/options.js";
export type { AngleMode, CalculationEngineOptions, NormalizedCalculationEngineOptions } from "../../../../src/engine/options.js";

export const normalizeEngineOptions = wrapPublic("normalizeEngineOptions", real);
