// The loader's own SHA-256 against node:crypto: every length around the block
// boundaries, thousands of random inputs, and a few large ones.
//
//   node --test rust/js/sha256.test.ts

import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import { sha256Hex } from "./sha256.ts";

function reference(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

test("the published test vectors", () => {
  assert.equal(sha256Hex(new Uint8Array()), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(sha256Hex(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(
    sha256Hex(new TextEncoder().encode("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")),
    "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
  );
  assert.equal(sha256Hex(new Uint8Array(1_000_000).fill(0x61)), "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
});

test("every length from 0 to 300, around the padding and block boundaries", () => {
  for (let length = 0; length <= 300; length += 1) {
    const bytes = randomBytes(length);
    assert.equal(sha256Hex(bytes), reference(bytes), `length ${length}`);
  }
});

test("4000 random inputs of random lengths", () => {
  for (let round = 0; round < 4000; round += 1) {
    const bytes = randomBytes(Math.floor(Math.random() * 5000));
    assert.equal(sha256Hex(bytes), reference(bytes), `round ${round}, length ${bytes.length}`);
  }
});

test("a view into a larger buffer is hashed by its own bytes", () => {
  const backing = randomBytes(1000);
  for (const [start, end] of [[0, 1000], [1, 999], [63, 64], [64, 128], [3, 3], [500, 777]] as const) {
    const view = backing.subarray(start, end);
    assert.equal(sha256Hex(view), reference(view), `${start}..${end}`);
  }
});

test("inputs of every byte value, and of a megabyte, and of 30 MiB", () => {
  const all = Uint8Array.from({ length: 256 }, (_, index) => index);
  assert.equal(sha256Hex(all), reference(all));
  const megabyte = randomBytes(1 << 20);
  assert.equal(sha256Hex(megabyte), reference(megabyte));
  const large = randomBytes(30 << 20);
  assert.equal(sha256Hex(large), reference(large));
});
