// The WebAssembly features the module uses, read from its bytes, against the
// set the engine allows: WebAssembly 1.0 with the extensions of 2.0 that the
// toolchain emits (mutable globals, sign extension, saturating float-to-int,
// bulk memory, reference types) and nothing else.
//
// Why: the engine's determinism argument (SPEC 1.1, README rule 1) holds for
// those instructions. The WebAssembly specification leaves non-deterministic
// the sign and payload of a produced NaN (Numerics, "NaN propagation"), the
// relaxed SIMD instructions and the result of memory.grow. The engine reads
// no NaN's bits (binary64/nan.rs), and its one memory.grow is answered within
// the stated memory ceiling; but a toolchain that started to emit SIMD, f32
// arithmetic with another rounding, f64.min/max (whose NaN rules the engine
// does not state), threads, tail calls, exceptions, GC, multiple memories,
// 64-bit memories or multiple results would change what the module is,
// without a change to the engine's source. So the build refuses a module that
// uses any of them (build-wasm.mjs), and the package's test holds the pinned
// module to the same set (test/module.test.ts).
//
// The scan decodes every instruction of the code section with its immediates
// (so that an immediate byte is never mistaken for an opcode), and reads the
// type, memory and table sections for the features that live there. Anything
// it does not know is refused: an unknown opcode is a feature it was not told
// about.

class Reader {
  constructor(bytes, at, end) {
    this.bytes = bytes;
    this.at = at;
    this.end = end;
  }

  byte() {
    if (this.at >= this.end) throw new Error("the module ends inside a section");
    const value = this.bytes[this.at];
    this.at += 1;
    return value;
  }

  // An unsigned or signed LEB128 of at most 10 bytes; only its length matters
  // for immediates, its value for counts and sub-opcodes (below 2^53).
  leb() {
    let value = 0;
    let shift = 0;
    for (let index = 0; index < 10; index += 1) {
      const byte = this.byte();
      value += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) return value;
      shift += 7;
    }
    throw new Error("a LEB128 longer than 10 bytes");
  }

  skip(count) {
    if (this.at + count > this.end) throw new Error("the module ends inside an immediate");
    this.at += count;
  }
}

const VALUE_TYPES = new Map([
  [0x7f, "i32"],
  [0x7e, "i64"],
  [0x7d, "f32"],
  [0x7c, "f64"],
  [0x7b, "v128"],
  [0x70, "funcref"],
  [0x6f, "externref"],
]);

const FEATURES = {
  f32: "f32 values and instructions",
  minMax: "f64.min and f64.max",
  simd: "SIMD (the 0xFD prefix)",
  threads: "threads and atomics (the 0xFE prefix)",
  gc: "GC (the 0xFB prefix)",
  tailCalls: "tail calls",
  exceptions: "exception handling",
  multiValue: "functions or blocks with more than one result",
  multiMemory: "more than one memory",
  memory64: "64-bit memory",
  sharedMemory: "shared memory",
  unknown: "an instruction or type the scan does not know",
};

// Opcodes with no immediate that the allowed set has: the control and
// parametric ones, comparisons, arithmetic and conversions of i32, i64 and f64,
// and the sign extensions (0xC0 to 0xC4).
const PLAIN = new Set([0x00, 0x01, 0x05, 0x0b, 0x0f, 0x1a, 0x1b, 0xd1]);
for (let op = 0x45; op <= 0xc4; op += 1) PLAIN.add(op);

// Opcodes of the allowed numeric range that involve f32, and f64.min/max.
const F32_OPS = new Set([0x2a, 0x38, 0x43, 0xa8, 0xa9, 0xae, 0xaf, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xbb, 0xbc, 0xbe]);
for (let op = 0x5b; op <= 0x60; op += 1) F32_OPS.add(op);
for (let op = 0x8b; op <= 0x98; op += 1) F32_OPS.add(op);
const MIN_MAX = new Set([0xa4, 0xa5]);

function blockType(reader, found) {
  const first = reader.bytes[reader.at];
  if (first === 0x40) {
    reader.skip(1);
    return;
  }
  if (VALUE_TYPES.has(first)) {
    reader.skip(1);
    if (first === 0x7d) found.add("f32");
    if (first === 0x7b) found.add("simd");
    return;
  }
  // A type index (s33): a block with parameters or several results.
  reader.leb();
  found.add("multiValue");
}

function memarg(reader, found) {
  const align = reader.leb();
  if (align & 0x40) {
    found.add("multiMemory");
    reader.leb();
  }
  reader.leb();
}

function instruction(reader, found) {
  const op = reader.byte();
  if (PLAIN.has(op)) {
    if (F32_OPS.has(op)) found.add("f32");
    if (MIN_MAX.has(op)) found.add("minMax");
    return;
  }
  if (op === 0x02 || op === 0x03 || op === 0x04) return blockType(reader, found);
  if (op === 0x0c || op === 0x0d || op === 0x10) return void reader.leb();
  if (op === 0x0e) {
    const count = reader.leb();
    for (let index = 0; index <= count; index += 1) reader.leb();
    return;
  }
  if (op === 0x11) {
    reader.leb();
    reader.leb();
    return;
  }
  if (op === 0x12 || op === 0x13) {
    found.add("tailCalls");
    reader.leb();
    if (op === 0x13) reader.leb();
    return;
  }
  if (op === 0x1c) {
    const count = reader.leb();
    if (count !== 1) found.add("multiValue");
    for (let index = 0; index < count; index += 1) {
      const type = reader.byte();
      if (type === 0x7d) found.add("f32");
      if (type === 0x7b) found.add("simd");
    }
    return;
  }
  if (op >= 0x20 && op <= 0x26) return void reader.leb();
  if (op >= 0x28 && op <= 0x3e) {
    if (F32_OPS.has(op)) found.add("f32");
    return memarg(reader, found);
  }
  if (op === 0x3f || op === 0x40) {
    if (reader.leb() !== 0) found.add("multiMemory");
    return;
  }
  if (op === 0x41 || op === 0x42) return void reader.leb();
  if (op === 0x43) {
    found.add("f32");
    return reader.skip(4);
  }
  if (op === 0x44) return reader.skip(8);
  if (op === 0xd0) return reader.skip(1);
  if (op === 0xd2) return void reader.leb();
  if (op === 0xfc) {
    const sub = reader.leb();
    if (sub <= 7) {
      if (sub === 0 || sub === 1 || sub === 4 || sub === 5) found.add("f32");
      return;
    }
    if (sub === 8) {
      reader.leb();
      if (reader.leb() !== 0) found.add("multiMemory");
      return;
    }
    if (sub === 9 || sub === 13 || (sub >= 15 && sub <= 17)) return void reader.leb();
    if (sub === 10) {
      if (reader.leb() !== 0 || reader.leb() !== 0) found.add("multiMemory");
      return;
    }
    if (sub === 11) {
      if (reader.leb() !== 0) found.add("multiMemory");
      return;
    }
    if (sub === 12 || sub === 14) {
      reader.leb();
      reader.leb();
      return;
    }
    found.add("unknown");
    throw new StopScan(`0xFC ${sub}`);
  }
  if (op === 0xfd) {
    found.add("simd");
    throw new StopScan("0xFD");
  }
  if (op === 0xfe) {
    found.add("threads");
    throw new StopScan("0xFE");
  }
  if (op === 0xfb) {
    found.add("gc");
    throw new StopScan("0xFB");
  }
  if ((op >= 0x06 && op <= 0x0a) || op === 0x18 || op === 0x19 || op === 0x1f) {
    found.add("exceptions");
    throw new StopScan(`0x${op.toString(16)}`);
  }
  found.add("unknown");
  throw new StopScan(`0x${op.toString(16)}`);
}

// A refused instruction whose immediates the scan does not decode: the scan
// of that function stops there (the module is refused anyway).
class StopScan extends Error {}

function typeSection(reader, found) {
  const count = reader.leb();
  for (let index = 0; index < count; index += 1) {
    const form = reader.byte();
    if (form !== 0x60) {
      found.add(form === 0x4e || form === 0x4f || form === 0x50 || form === 0x5e || form === 0x5f ? "gc" : "unknown");
      return;
    }
    for (const part of ["params", "results"]) {
      const types = reader.leb();
      if (part === "results" && types > 1) found.add("multiValue");
      for (let entry = 0; entry < types; entry += 1) {
        const type = reader.byte();
        if (type === 0x7d) found.add("f32");
        if (type === 0x7b) found.add("simd");
        if (!VALUE_TYPES.has(type)) found.add("unknown");
      }
    }
  }
}

function limits(reader, found) {
  const flags = reader.byte();
  if (flags & 0x02) found.add("sharedMemory");
  if (flags & 0x04) found.add("memory64");
  if (flags > 0x07) found.add("unknown");
  reader.leb();
  if (flags & 0x01) reader.leb();
}

function codeSection(reader, found) {
  const count = reader.leb();
  for (let index = 0; index < count; index += 1) {
    const size = reader.leb();
    const end = reader.at + size;
    const body = new Reader(reader.bytes, reader.at, end);
    const groups = body.leb();
    for (let group = 0; group < groups; group += 1) {
      body.leb();
      const type = body.byte();
      if (type === 0x7d) found.add("f32");
      if (type === 0x7b) found.add("simd");
      if (!VALUE_TYPES.has(type)) found.add("unknown");
    }
    try {
      while (body.at < end) instruction(body, found);
    } catch (error) {
      if (!(error instanceof StopScan)) throw error;
    }
    reader.at = end;
  }
}

/**
 * The features beyond the allowed set that the module's bytes use, as
 * `[name, description]` pairs (empty when it uses none).
 */
export function forbiddenFeatures(bytes) {
  if (bytes.length < 8 || bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) throw new Error("not a WebAssembly module");
  const found = new Set();
  const outer = new Reader(bytes, 8, bytes.length);
  let memories = 0;
  while (outer.at < bytes.length) {
    const id = outer.byte();
    const size = outer.leb();
    const section = new Reader(bytes, outer.at, outer.at + size);
    if (id === 1) typeSection(section, found);
    else if (id === 5) {
      const count = section.leb();
      memories += count;
      for (let index = 0; index < count; index += 1) limits(section, found);
    } else if (id === 2) {
      const count = section.leb();
      for (let index = 0; index < count; index += 1) {
        section.skip(section.leb());
        section.skip(section.leb());
        const kind = section.byte();
        if (kind === 0x00) section.leb();
        else if (kind === 0x01) {
          section.byte();
          limits(section, found);
        } else if (kind === 0x02) {
          memories += 1;
          limits(section, found);
        } else if (kind === 0x03) section.skip(2);
        else found.add("unknown");
      }
    } else if (id === 10) codeSection(section, found);
    outer.at += size;
  }
  if (memories > 1) found.add("multiMemory");
  return [...found].sort().map((name) => [name, FEATURES[name] ?? name]);
}
