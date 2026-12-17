import { fingerprintCanonical as realCanonical, fingerprintText as realText, stableHash as realHash } from "../../../../src/audit/fingerprint.js";
import { wrapPublic } from "./wrap.js";

export const stableHash = wrapPublic("stableHash", realHash);
export const fingerprintText = wrapPublic("fingerprintText", realText);
export const fingerprintCanonical = wrapPublic("fingerprintCanonical", realCanonical);
