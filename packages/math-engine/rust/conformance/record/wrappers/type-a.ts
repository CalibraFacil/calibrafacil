import { typeAFromRepeatedObservations as real } from "../../../../src/uncertainty/type-a.js";
import { wrapPublic } from "./wrap.js";

export { normalizeNumericValidationOptions } from "../../../../src/uncertainty/type-a.js";
export type {
  NormalizedNumericValidationOptionSubset,
  NumericValidationOptionSubset,
  TypeAUncertaintyResult,
} from "../../../../src/uncertainty/type-a.js";

export const typeAFromRepeatedObservations = wrapPublic("typeAFromRepeatedObservations", real);
