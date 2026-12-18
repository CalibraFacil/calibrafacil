// The client's SHA-256 against the runtime's own (`node:crypto`): the
// published vectors, every length around the block boundaries, thousands of
// inputs from a seeded generator, and text, which is hashed as its UTF-8 bytes
// and refused with a lone surrogate.
//
// The inputs are generated, not drawn from the system's entropy: a failure
// then names a case that can be run again, and no secure random value flows
// into the additions of the compression function (a static analyser reads
// that flow as a biased use of randomness).

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { MathEngineError, sha256Hex, sha256Text } from "../src/index.ts";

function reference(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

// xorshift32: every state but zero is visited, which is all a test input needs.
function generator(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state;
  };
}

function generatedBytes(length: number, next: () => number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) bytes[index] = next() & 0xff;
  return bytes;
}

test("the published test vectors", () => {
  assert.equal(sha256Hex(new Uint8Array()), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(sha256Text("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(sha256Text("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"), "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  assert.equal(sha256Hex(new Uint8Array(1_000_000).fill(0x61)), "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
});

test("every length from 0 to 300, and 3000 generated inputs", () => {
  const next = generator(0x5a17_2026);
  for (let length = 0; length <= 300; length += 1) {
    const bytes = generatedBytes(length, next);
    assert.equal(sha256Hex(bytes), reference(bytes), `length ${length}`);
  }
  for (let round = 0; round < 3000; round += 1) {
    const bytes = generatedBytes(next() % 5000, next);
    assert.equal(sha256Hex(bytes), reference(bytes), `round ${round}`);
  }
});

test("a view into a larger buffer is hashed by its own bytes", () => {
  const backing = generatedBytes(1000, generator(0x0b1e_55ed));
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
