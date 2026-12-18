// The client's SHA-256 against the runtime's own (`node:crypto`): the
// published vectors, every length around the block boundaries, thousands of
// random inputs, and text, which is hashed as its UTF-8 bytes and refused with
// a lone surrogate.

import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";

import { MathEngineError, sha256Hex, sha256Text } from "../src/index.ts";

function reference(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

test("the published test vectors", () => {
  assert.equal(sha256Hex(new Uint8Array()), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(sha256Text("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(sha256Text("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"), "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  assert.equal(sha256Hex(new Uint8Array(1_000_000).fill(0x61)), "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
});

test("every length from 0 to 300, and 3000 random inputs", () => {
  for (let length = 0; length <= 300; length += 1) {
    const bytes = randomBytes(length);
    assert.equal(sha256Hex(bytes), reference(bytes), `length ${length}`);
  }
  for (let round = 0; round < 3000; round += 1) {
    const bytes = randomBytes(Math.floor(Math.random() * 5000));
    assert.equal(sha256Hex(bytes), reference(bytes), `round ${round}`);
  }
});

test("a view into a larger buffer is hashed by its own bytes", () => {
  const backing = randomBytes(1000);
  for (const [start, end] of [
    [0, 1000],
    [1, 999],
    [63, 64],
    [500, 777],
  ] as const) {
    const view = backing.subarray(start, end);
    assert.equal(sha256Hex(view), reference(view), `${start}..${end}`);
  }
});

test("text is hashed as UTF-8, and a lone surrogate is refused, not replaced", () => {
  for (const text of ["", "método de calibração", "😀 𝔁 ∑", "\u0000\n\t", "a".repeat(100_000)]) assert.equal(sha256Text(text), reference(text), text.slice(0, 20));
  for (const text of ["\uD800", "a\uDC00b", "😀\uD83D"]) {
    assert.throws(
      () => sha256Text(text),
      (error: unknown) => error instanceof MathEngineError && error.code === "CLIENT_LONE_SURROGATE",
    );
  }
});
