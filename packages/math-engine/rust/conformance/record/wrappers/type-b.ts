import { assertSupportedTypeBDistribution as realAssert, typeBStandardUncertainty as realTypeB } from "../../../../src/uncertainty/type-b.js";
import { wrapPublic } from "./wrap.js";

export type { TypeBDistribution, TypeBStandardUncertaintyInput, TypeBUncertaintyResult } from "../../../../src/uncertainty/type-b.js";

export const assertSupportedTypeBDistribution = wrapPublic("assertSupportedTypeBDistribution", realAssert);
export const typeBStandardUncertainty = wrapPublic("typeBStandardUncertainty", realTypeB);
