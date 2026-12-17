/**
 * audit: canonicalJson, stableHash, fingerprintText and fingerprintCanonical,
 * the text the audit fingerprints are taken over and the SHA-256 of it.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ACCESSOR, FUNCTION, HOLE, INF, NAN, NEG_ZERO, NINF, SYMBOL, UNDEF, bigint, digits, tagged, wireNumber, wireObject } from "./common.js";
import { sampleDouble } from "./number-text.js";

const STRING_POOL = [
  "", "a", "abc", "\"", "\\", "\"\\", "\n", "\t", "\r\n", "\b\f", "\u0000", "\u001f", "\u007f", "\u0080", "\u00e9", "\u00e9\u0301", "\u20ac", "\u2028\u2029", "\ud7ff", "\ue000", "\uffff", "\ufeff", "\u{1f600}", "\u{10000}", "\u{10ffff}", "a\u{1f600}b",
  "</script>", "'", "key with space", "constructor", "__proto__", "$js", "0", "10", "9", "2", "-1", "1e5", "z", "A", "a", "\u00c0", "\u{1d11e}",
];

function randomString(rng: Rng): string {
  const kind = rng.weighted([["pool", 60], ["ascii", 25], ["mixed", 15]] as const);
  if (kind === "pool") return rng.pick(STRING_POOL);
  if (kind === "ascii") return Array.from({ length: rng.int(0, 12) }, () => String.fromCharCode(rng.int(32, 126))).join("");
  const parts = ["a", "\u00e9", "\u20ac", "\u{1f600}", "\n", "\"", "\\", "\u0001"];
  return Array.from({ length: rng.int(1, 8) }, () => rng.pick(parts)).join("");
}

function randomNumber(rng: Rng): unknown {
  if (rng.chance(0.08)) return rng.pick([NEG_ZERO, 0, 1, -1, 1e21, 1e-7, 123456789012345680000, 0.1, 5e-324]);
  return wireNumber(sampleDouble(rng));
}

function randomJson(rng: Rng, depth: number): unknown {
  const kind = rng.weighted([["null", 4], ["boolean", 4], ["number", 22], ["string", 22], ["array", depth < 3 ? 18 : 0], ["object", depth < 3 ? 22 : 0], ["undefined", 2]] as const);
  switch (kind) {
    case "null":
      return null;
    case "boolean":
      return rng.chance(0.5);
    case "number":
      return randomNumber(rng);
    case "string":
      return randomString(rng);
    case "array":
      return Array.from({ length: rng.int(0, 5) }, () => randomJson(rng, depth + 1));
    case "object": {
      const out: Record<string, unknown> = {};
      const count = rng.int(0, 6);
      for (let index = 0; index < count; index += 1) out[randomString(rng)] = randomJson(rng, depth + 1);
      return wireObject(out);
    }
    default:
      return UNDEF;
  }
}

const BAD_VALUES: readonly unknown[] = [
  NAN, INF, NINF, UNDEF, SYMBOL, FUNCTION, bigint("1"), tagged("Date"), tagged("Map"), tagged("Set"), tagged("Number"), tagged("String"), tagged("Boolean"), tagged("RegExp"), tagged("Object"), tagged("Uint8Array"),
  [HOLE], [1, HOLE, 3], [ACCESSOR], { a: ACCESSOR }, { a: tagged("Date") }, [[HOLE]], { a: [NAN] }, { a: { b: INF } }, { a: UNDEF, b: NAN },
];

function canonicalRequest(rng: Rng) {
  const kind = rng.weighted([["random", 75], ["bad", 13], ["nestedBad", 12]] as const);
  if (kind === "bad") return request("canonicalJson", [rng.pick(BAD_VALUES)]);
  const value = randomJson(rng, 0);
  if (kind === "nestedBad") return request("canonicalJson", [rng.chance(0.5) ? [value, rng.pick(BAD_VALUES)] : { k: value, z: rng.pick(BAD_VALUES) }]);
  return request("canonicalJson", [value]);
}

function textInput(rng: Rng): unknown {
  const kind = rng.weighted([["short", 30], ["block", 30], ["unicode", 20], ["long", 4], ["bad", 8], ["pool", 8]] as const);
  switch (kind) {
    case "short":
      return Array.from({ length: rng.int(0, 20) }, () => String.fromCharCode(rng.int(32, 126))).join("");
    case "block": {
      const length = rng.pick([54, 55, 56, 57, 63, 64, 65, 119, 120, 121, 127, 128, 129, 183, 184, 191, 192]);
      return digits(rng, length);
    }
    case "unicode":
      return Array.from({ length: rng.int(1, 40) }, () => rng.pick(["\u00e9", "\u20ac", "\u{1f600}", "a", "\u00df", "\u{10ffff}", "\u0000", "\u07ff", "\u0800", "\uffff"])).join("");
    case "long":
      return digits(rng, rng.pick([1000, 4096, 10000]));
    case "bad":
      return rng.pick([UNDEF, null, 5, true, [], {}, NAN, bigint("1"), tagged("String"), tagged("Date"), SYMBOL, FUNCTION, wireNumber(1.5)]);
    default:
      return rng.pick(STRING_POOL);
  }
}

export const auditArea: Area = {
  name: "audit",
  run(context: AreaContext): void {
    const rng = context.rng;
    context.fill("canonical-json", context.n(250), () => canonicalRequest(rng), { maxBytes: 8000, okShare: 0.8 });
    context.fill("stable-hash", context.n(100), () => request("stableHash", [textInput(rng)]), { maxBytes: 12000 });
    context.fill(
      "fingerprint-text",
      context.n(80),
      () => {
        const args: unknown[] = [textInput(rng)];
        if (rng.chance(0.4)) args.push(rng.pick(["sha256", "", "ast-sha256", "x:y", "\u00e9", "a b", "calc", UNDEF, 5, null, true]));
        return request("fingerprintText", args);
      },
      { maxBytes: 12000 },
    );
    context.fill(
      "fingerprint-canonical",
      context.n(80),
      () => {
        const args: unknown[] = [rng.chance(0.9) ? randomJson(rng, 0) : rng.pick(BAD_VALUES)];
        if (rng.chance(0.35)) args.push(rng.pick(["sha256", "", "ast-sha256", "formula", "x:y", UNDEF, 5, null]));
        return request("fingerprintCanonical", args);
      },
      { maxBytes: 8000 },
    );
  },
};
