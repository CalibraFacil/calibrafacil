// The type of decimal text, apart from the functions that make it (decimal.ts),
// so that the errors, whose parameters are decimal text, need not import them.

declare const decimalTextBrand: unique symbol;

/**
 * A string in the number grammar of RFC 8259 (an optional `-`, digits with no leading zero, an optional fraction, an
 * optional exponent). Every number of a response is one, in the canonical form of SPEC 2.3 (`0.3`, `-12.5`, `20`,
 * `1E+40`, `1.5E-7`, `0`). Made by `toDecimalText`, `canonicalDecimalText`, `isDecimalText` and the response decoders.
 */
export type DecimalText = string & { readonly [decimalTextBrand]: true };
