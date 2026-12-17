import { canonicalJson as real } from "../../../../src/audit/canonical-json.js";
import { wrapPublic } from "./wrap.js";

export type { CanonicalJsonValue } from "../../../../src/audit/canonical-json.js";

export const canonicalJson = wrapPublic("canonicalJson", real);
