import * as real from "../../../../src/gum/statistics.js";
import { wrapPublic } from "./wrap.js";

export const mean = wrapPublic("mean", real.mean);
export const sampleStandardDeviation = wrapPublic("sampleStandardDeviation", real.sampleStandardDeviation);
export const standardUncertaintyOfMean = wrapPublic("standardUncertaintyOfMean", real.standardUncertaintyOfMean);
export const erf = wrapPublic("erf", real.erf);
export const logGamma = wrapPublic("logGamma", real.logGamma);
export const normalQuantile = wrapPublic("normalQuantile", real.normalQuantile);
export const regularizedIncompleteBeta = wrapPublic("regularizedIncompleteBeta", real.regularizedIncompleteBeta);
export const studentTCdf = wrapPublic("studentTCdf", real.studentTCdf);
export const studentTQuantile = wrapPublic("studentTQuantile", real.studentTQuantile);
export const coverageFactorForProbability = wrapPublic("coverageFactorForProbability", real.coverageFactorForProbability);
export const welchSatterthwaiteDegreesOfFreedom = wrapPublic("welchSatterthwaiteDegreesOfFreedom", real.welchSatterthwaiteDegreesOfFreedom);
export const generalizedWelchSatterthwaiteDegreesOfFreedom = wrapPublic(
  "generalizedWelchSatterthwaiteDegreesOfFreedom",
  real.generalizedWelchSatterthwaiteDegreesOfFreedom,
);
