import { describe, expect, it } from "vitest";
import { UnencodableValueError, WireFormatError, decode, encode, hasLoneSurrogateEscape } from "../tjson.js";

function wire(value: unknown): unknown {
  return JSON.parse(JSON.stringify(encode(value)));
}

function through(value: unknown): unknown {
  return decode(wire(value));
}

describe("encode", () => {
  it("writes strings, booleans, null and finite numbers as themselves", () => {
    expect(encode("a")).toBe("a");
    expect(encode(true)).toBe(true);
    expect(encode(null)).toBe(null);
    expect(encode(1.5)).toBe(1.5);
    expect(encode(5e-324)).toBe(5e-324);
    expect(encode(Number.MAX_VALUE)).toBe(Number.MAX_VALUE);
  });

  it("tags what JSON cannot say", () => {
    expect(encode(-0)).toEqual({ $js: "-0" });
    expect(encode(Number.NaN)).toEqual({ $js: "NaN" });
    expect(encode(Number.POSITIVE_INFINITY)).toEqual({ $js: "Infinity" });
    expect(encode(Number.NEGATIVE_INFINITY)).toEqual({ $js: "-Infinity" });
    expect(encode(undefined)).toEqual({ $js: "undefined" });
    expect(encode(123456789012345678901234567890n)).toEqual({ $js: "bigint", text: "123456789012345678901234567890" });
    expect(encode(-5n)).toEqual({ $js: "bigint", text: "-5" });
    expect(encode(Symbol("x"))).toEqual({ $js: "symbol", description: "x" });
    expect(encode(() => 1)).toEqual({ $js: "function" });
    expect(encode(class A {})).toEqual({ $js: "function" });
  });

  it("writes the description of a symbol, and none when it has none", () => {
    expect(encode(Symbol())).toEqual({ $js: "symbol" });
    expect(Object.keys(encode(Symbol()) as object)).toEqual(["$js"]);
    expect(encode(Symbol(""))).toEqual({ $js: "symbol", description: "" });
    expect(encode(Symbol(undefined))).toEqual({ $js: "symbol" });
    expect(encode(Symbol("caf\u00e9 \u{1f600}"))).toEqual({ $js: "symbol", description: "caf\u00e9 \u{1f600}" });
    expect(encode(Symbol.for("registered"))).toEqual({ $js: "symbol", description: "registered" });
    expect(encode(Symbol.iterator)).toEqual({ $js: "symbol", description: "Symbol.iterator" });
  });

  it("writes holes and accessor elements of an array without running a getter", () => {
    let calls = 0;
    const array: unknown[] = [1, , 3];
    Object.defineProperty(array, 3, {
      get() {
        calls += 1;
        return 4;
      },
      enumerable: true,
    });
    expect(encode(array)).toEqual([1, { $js: "hole" }, 3, { $js: "accessor" }]);
    expect(calls).toBe(0);
    expect(encode([, ,])).toEqual([{ $js: "hole" }, { $js: "hole" }]);
  });

  it("writes own enumerable string keys in Object.keys order, accessors tagged and never read", () => {
    let calls = 0;
    const record: Record<string, unknown> = { b: 1, 2: "two", a: undefined, 1: "one" };
    Object.defineProperty(record, "g", {
      get() {
        calls += 1;
        return 1;
      },
      enumerable: true,
    });
    record[Symbol.for("s") as unknown as string] = 1;
    Object.defineProperty(record, Symbol.for("hidden"), { value: 1, enumerable: false });
    Object.defineProperty(record, Symbol.for("hiddenGetter"), { get: () => 1, enumerable: false });
    const encoded = encode(record) as Record<string, unknown>;
    expect(Object.keys(encoded)).toEqual(["1", "2", "b", "a", "g"]);
    expect(encoded).toEqual({ 1: "one", 2: "two", b: 1, a: { $js: "undefined" }, g: { $js: "accessor" } });
    expect(calls).toBe(0);
  });

  it("writes an own accessor property that is not enumerable in its place in Reflect.ownKeys order, never read", () => {
    let calls = 0;
    const record: Record<string, unknown> = {};
    const getter = {
      get() {
        calls += 1;
        return 1;
      },
      enumerable: false,
    };
    Object.defineProperty(record, "z", getter);
    record.b = 1;
    Object.defineProperty(record, "a", { ...getter, set() {} });
    record.c = 2;
    Object.defineProperty(record, Symbol.for("sym"), getter);
    const encoded = encode(record) as Record<string, unknown>;
    const hidden = { $js: "accessor", enumerable: false };
    expect(Object.keys(encoded)).toEqual(["z", "b", "a", "c"]);
    expect(encoded).toEqual({ b: 1, c: 2, z: hidden, a: hidden });
    expect(JSON.stringify(encoded)).toBe(`{"z":${JSON.stringify(hidden)},"b":1,"a":${JSON.stringify(hidden)},"c":2}`);
    expect(calls).toBe(0);
  });

  it("writes the record form when a non-enumerable accessor is named $js", () => {
    const record: Record<string, unknown> = { a: 1 };
    Object.defineProperty(record, "$js", { get: () => 1, enumerable: false });
    expect(encode(record)).toEqual({
      $js: "record",
      entries: [
        ["a", 1],
        ["$js", { $js: "accessor", enumerable: false }],
      ],
    });
  });

  it("refuses a plain object with an own non-enumerable data property", () => {
    const record: Record<string, unknown> = { a: 1 };
    Object.defineProperty(record, "hidden", { value: 1, enumerable: false });
    expect(() => encode(record)).toThrow(UnencodableValueError);
    expect(() => encode({ nested: [record] })).toThrow(UnencodableValueError);
    const bare = Object.create(null) as Record<string, unknown>;
    Object.defineProperty(bare, "hidden", { value: 1, enumerable: false });
    expect(() => encode(bare)).toThrow(UnencodableValueError);
    expect(() => encode(Object.freeze({ a: 1 }))).not.toThrow();
  });

  it("refuses an array with an own property besides its elements and length, and an element that is not enumerable", () => {
    const named: unknown[] = [1, 2];
    Object.defineProperty(named, "extra", { value: 1, enumerable: false });
    expect(() => encode(named)).toThrow(UnencodableValueError);
    const enumerable: unknown[] & { extra?: number } = [1];
    enumerable.extra = 1;
    expect(() => encode(enumerable)).toThrow(UnencodableValueError);
    const getter: unknown[] = [1];
    Object.defineProperty(getter, "extra", { get: () => 1, enumerable: false });
    expect(() => encode(getter)).toThrow(UnencodableValueError);
    const quiet: unknown[] = [1, 2];
    Object.defineProperty(quiet, 1, { value: 2, enumerable: false });
    expect(() => encode(quiet)).toThrow(UnencodableValueError);
    expect(() => encode(Object.freeze([1, 2]))).not.toThrow();
    const symbolKeyed: unknown[] = [1];
    Object.defineProperty(symbolKeyed, Symbol.for("k"), { value: 1, enumerable: false });
    expect(encode(symbolKeyed)).toEqual([1]);
    expect(encode(new Array(3))).toEqual([{ $js: "hole" }, { $js: "hole" }, { $js: "hole" }]);
  });

  it("treats an object without a prototype as a plain object", () => {
    const bare = Object.create(null) as Record<string, unknown>;
    bare.x = 1;
    expect(encode(bare)).toEqual({ x: 1 });
  });

  it("escapes an own key $js as a record", () => {
    expect(encode({ $js: "NaN", a: 1 })).toEqual({
      $js: "record",
      entries: [
        ["$js", "NaN"],
        ["a", 1],
      ],
    });
    expect(encode({ $js: { $js: 1 } })).toEqual({ $js: "record", entries: [["$js", { $js: "record", entries: [["$js", 1]] }]] });
  });

  it("keeps an own __proto__ key as a key", () => {
    const record = JSON.parse('{"__proto__":{"x":1},"y":2}') as object;
    const encoded = encode(record) as object;
    expect(Object.keys(encoded)).toEqual(["__proto__", "y"]);
    expect(JSON.stringify(encoded)).toBe('{"__proto__":{"x":1},"y":2}');
  });

  it("tags any other object by its Object.prototype.toString tag", () => {
    class Thing {
      x = 1;
    }
    expect(encode(new Date(5))).toEqual({ $js: "object", tag: "Date" });
    expect(encode(new Map())).toEqual({ $js: "object", tag: "Map" });
    expect(encode(new Set())).toEqual({ $js: "object", tag: "Set" });
    expect(encode(new Number(3))).toEqual({ $js: "object", tag: "Number" });
    expect(encode(new Boolean(false))).toEqual({ $js: "object", tag: "Boolean" });
    expect(encode(new Thing())).toEqual({ $js: "object", tag: "Object", entries: [["x", 1]] });
    expect(encode(/x/u)).toEqual({ $js: "object", tag: "RegExp" });
    expect(encode(new Error("e"))).toEqual({ $js: "object", tag: "Error" });
    expect(encode(Object.create({ inherited: 1 }))).toEqual({ $js: "object", tag: "Object" });
    expect(Object.keys(encode(new Date(5)) as object)).toEqual(["$js", "tag"]);
  });

  it("keeps the own enumerable string-keyed properties of a non-plain object as entries, in Object.keys order", () => {
    class Thing {
      b = 1;
      a = "x";
      method(): number {
        return 1;
      }
    }
    const thing = new Thing();
    Object.defineProperty(thing, Symbol.for("s"), { value: 1, enumerable: true });
    Object.defineProperty(thing, "hidden", { value: 1, enumerable: false });
    Object.defineProperty(thing, "10", { value: "ten", enumerable: true });
    expect(encode(thing)).toEqual({
      $js: "object",
      tag: "Object",
      entries: [
        ["10", "ten"],
        ["b", 1],
        ["a", "x"],
      ],
    });
    expect(Object.keys(encode(thing) as object)).toEqual(["$js", "tag", "entries"]);
    const date = new Date(5) as Date & { x?: unknown };
    date.x = { y: [undefined, -0] };
    expect(encode(date)).toEqual({ $js: "object", tag: "Date", entries: [["x", { y: [{ $js: "undefined" }, { $js: "-0" }] }]] });
    const nested = new Thing() as Thing & { inner?: unknown };
    nested.inner = new Thing();
    expect(encode(nested)).toEqual({
      $js: "object",
      tag: "Object",
      entries: [
        ["b", 1],
        ["a", "x"],
        ["inner", { $js: "object", tag: "Object", entries: [["b", 1], ["a", "x"]] }],
      ],
    });
    expect(encode(new (class Empty {})())).toEqual({ $js: "object", tag: "Object" });
    expect(encode(Object.create({ inherited: 1 }, { own: { value: 1, enumerable: true } }))).toEqual({ $js: "object", tag: "Object", entries: [["own", 1]] });
    expect(encode(new String("ab"))).toEqual({
      $js: "object",
      tag: "String",
      entries: [
        ["0", "a"],
        ["1", "b"],
      ],
    });
    expect(encode(new Uint8Array(2))).toEqual({
      $js: "object",
      tag: "Uint8Array",
      entries: [
        ["0", 0],
        ["1", 0],
      ],
    });
    expect(encode(new String(""))).toEqual({ $js: "object", tag: "String" });
  });

  it("writes an accessor property of a non-plain object as a tag, never read", () => {
    let calls = 0;
    class Thing {}
    const thing = new Thing();
    Object.defineProperty(thing, "g", {
      get() {
        calls += 1;
        return 1;
      },
      enumerable: true,
    });
    Object.defineProperty(thing, "h", {
      get() {
        calls += 1;
        return 1;
      },
      enumerable: false,
    });
    expect(encode(thing)).toEqual({ $js: "object", tag: "Object", entries: [["g", { $js: "accessor" }]] });
    expect(calls).toBe(0);
  });

  it("keeps the key $js of a non-plain object as an entry, with no escape needed", () => {
    class Thing {
      $js = "x";
    }
    expect(encode(new Thing())).toEqual({ $js: "object", tag: "Object", entries: [["$js", "x"]] });
  });

  it("refuses a Proxy, a cycle and a structure too deep", () => {
    expect(() => encode(new Proxy({}, {}))).toThrow(UnencodableValueError);
    expect(() => encode(new Proxy([], {}))).toThrow(UnencodableValueError);
    expect(() => encode({ nested: [new Proxy({}, {})] })).toThrow(UnencodableValueError);
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => encode(cyclic)).toThrow(UnencodableValueError);
    const loop: unknown[] = [];
    loop.push([loop]);
    expect(() => encode(loop)).toThrow(UnencodableValueError);
    let deep: unknown = 1;
    for (let i = 0; i < 2500; i += 1) deep = [deep];
    expect(() => encode(deep)).toThrow(UnencodableValueError);
    expect(() => encode(new Array(2_000_000))).toThrow(UnencodableValueError);
  });

  it("accepts a shared reference that is not a cycle", () => {
    const shared = { a: 1 };
    expect(encode({ x: shared, y: [shared, shared] })).toEqual({ x: { a: 1 }, y: [{ a: 1 }, { a: 1 }] });
  });

  it("does not run a toString or a toJSON of the value", () => {
    let calls = 0;
    const record = {
      toString() {
        calls += 1;
        return "x";
      },
      toJSON() {
        calls += 1;
        return 1;
      },
    };
    encode(record);
    expect(calls).toBe(0);
  });
});

describe("decode(encode(x))", () => {
  it("returns numbers with the same bits", () => {
    for (const value of [0, -0, 1, -1, 0.1, 5e-324, Number.MAX_VALUE, 2 ** 53, 1e21, 1e-7, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(Object.is(through(value), value)).toBe(true);
    }
  });

  it("returns undefined, bigint, symbol and function as values of those types", () => {
    expect(through(undefined)).toBeUndefined();
    expect(through(-12345678901234567890n)).toBe(-12345678901234567890n);
    expect(typeof through(Symbol("a"))).toBe("symbol");
    expect(typeof through(() => 1)).toBe("function");
  });

  it("returns an accessor property as a real getter that returns 1, and a hole as a real hole", () => {
    const record: Record<string, unknown> = {};
    Object.defineProperty(record, "g", { get: () => 7, enumerable: true });
    const decoded = through(record) as Record<string, unknown>;
    const descriptor = Object.getOwnPropertyDescriptor(decoded, "g");
    expect(descriptor?.get).toBeTypeOf("function");
    expect(descriptor?.value).toBeUndefined();
    expect(descriptor?.enumerable).toBe(true);
    expect(decoded.g).toBe(1);

    const array: unknown[] = [1, , 3];
    Object.defineProperty(array, 3, { get: () => 9, enumerable: true });
    const decodedArray = through(array) as unknown[];
    expect(decodedArray.length).toBe(4);
    expect(1 in decodedArray).toBe(false);
    expect(Object.getOwnPropertyDescriptor(decodedArray, 3)?.get).toBeTypeOf("function");
    expect(decodedArray[0]).toBe(1);
    expect(decodedArray[2]).toBe(3);
    expect(Array.isArray(decodedArray)).toBe(true);
  });

  it("returns a symbol with its description, or without one", () => {
    const describe = (value: unknown): string => String(value);
    expect(describe(through(Symbol("desc")))).toBe("Symbol(desc)");
    expect(describe(through(Symbol("")))).toBe("Symbol()");
    expect((through(Symbol("")) as symbol).description).toBe("");
    expect((through(Symbol()) as symbol).description).toBeUndefined();
    expect(describe(through(Symbol()))).toBe("Symbol()");
    expect((through(Symbol("caf\u00e9 \u{1f600}")) as symbol).description).toBe("caf\u00e9 \u{1f600}");
    expect(through(Symbol("a"))).not.toBe(through(Symbol("a")));
  });

  it("returns a class instance with its own enumerable properties, and its tag", () => {
    class Thing {
      b = 1;
      a = { n: [1, undefined] };
    }
    const decoded = through(new Thing()) as Record<string, unknown>;
    expect(Object.getPrototypeOf(decoded)).not.toBe(Object.prototype);
    expect(Object.prototype.toString.call(decoded)).toBe("[object Object]");
    expect(Object.keys(decoded)).toEqual(["b", "a"]);
    expect(decoded.b).toBe(1);
    expect(decoded.a).toEqual({ n: [1, undefined] });
    expect(Object.getOwnPropertyDescriptor(decoded, "b")).toMatchObject({ enumerable: true, writable: true, configurable: true });
    expect(wire(decoded)).toEqual(wire(new Thing()));

    const date = new Date(5) as Date & { x?: number };
    date.x = 3;
    const decodedDate = through(date) as Date & { x?: number };
    expect(decodedDate).toBeInstanceOf(Date);
    expect(Object.keys(decodedDate)).toEqual(["x"]);
    expect(decodedDate.x).toBe(3);

    const string = through(new String("ab")) as String;
    expect(string).toBeInstanceOf(String);
    expect(Object.prototype.toString.call(string)).toBe("[object String]");

    const typed = through(new Uint8Array(2)) as Record<string, unknown>;
    expect(Object.prototype.toString.call(typed)).toBe("[object Uint8Array]");
    expect(Object.keys(typed)).toEqual(["0", "1"]);
  });

  it("returns a getter on a class instance for an accessor property, and a key $js as a key", () => {
    class Thing {
      $js = "x";
    }
    const instance = new Thing();
    Object.defineProperty(instance, "g", { get: () => 5, enumerable: true });
    const decoded = through(instance) as Record<string, unknown>;
    expect(Object.keys(decoded)).toEqual(["$js", "g"]);
    expect(decoded.$js).toBe("x");
    expect(Object.getOwnPropertyDescriptor(decoded, "g")?.get).toBeTypeOf("function");
    expect(decoded.g).toBe(1);
  });

  it("returns a non-enumerable accessor as a real non-enumerable getter, in its place", () => {
    const record: Record<string, unknown> = {};
    Object.defineProperty(record, "h", { get: () => 7, enumerable: false });
    record.a = 1;
    Object.defineProperty(record, "$js", { get: () => 7, enumerable: false });
    const decoded = through(record) as Record<string, unknown>;
    expect(Object.keys(decoded)).toEqual(["a"]);
    expect(Reflect.ownKeys(decoded)).toEqual(["h", "a", "$js"]);
    for (const key of ["h", "$js"]) {
      const descriptor = Object.getOwnPropertyDescriptor(decoded, key);
      expect(descriptor?.get).toBeTypeOf("function");
      expect(descriptor?.value).toBeUndefined();
      expect(descriptor?.enumerable).toBe(false);
    }
    expect(decoded.h).toBe(1);
    const descriptors = Object.getOwnPropertyDescriptors(decoded);
    expect(Object.entries(descriptors).filter(([, d]) => "get" in d).map(([key]) => key)).toEqual(["h", "$js"]);
  });

  it("keeps a trailing hole in the length", () => {
    const decoded = through([1, , ,]) as unknown[];
    expect(decoded.length).toBe(3);
    expect(1 in decoded).toBe(false);
    expect(2 in decoded).toBe(false);
  });

  it("returns key order, an undefined property as present, and the $js escape", () => {
    const decoded = through({ b: 1, a: undefined, $js: "x", c: { $js: 1 } }) as Record<string, unknown>;
    expect(Object.keys(decoded)).toEqual(["b", "a", "$js", "c"]);
    expect("a" in decoded && decoded.a === undefined).toBe(true);
    expect(decoded.$js).toBe("x");
    expect((decoded.c as Record<string, unknown>).$js).toBe(1);
  });

  it("returns an own __proto__ key as an own data property", () => {
    const decoded = through(JSON.parse('{"__proto__":{"x":1}}')) as object;
    expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype);
    expect(Object.keys(decoded)).toEqual(["__proto__"]);
    expect(Object.prototype.hasOwnProperty.call(decoded, "__proto__")).toBe(true);
  });

  it("returns a plain object from an object without a prototype", () => {
    const bare = Object.create(null) as Record<string, unknown>;
    bare.k = 1;
    const decoded = through(bare) as object;
    expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype);
  });

  it("returns non-plain objects by their tag", () => {
    const tagOf = (value: unknown): string => Object.prototype.toString.call(value).slice(8, -1);
    expect(through(new Date(99))).toBeInstanceOf(Date);
    expect((through(new Date(99)) as Date).getTime()).toBe(0);
    expect(through(new Map([[1, 2]]))).toBeInstanceOf(Map);
    expect((through(new Map([[1, 2]])) as Map<unknown, unknown>).size).toBe(0);
    const number = through(new Number(7)) as Number;
    expect(number).toBeInstanceOf(Number);
    expect(number.valueOf()).toBe(1);
    const string = through(new String("seven")) as String;
    expect(string).toBeInstanceOf(String);
    expect(string.valueOf()).toBe("");
    expect(Object.keys(string)).toEqual(["0", "1", "2", "3", "4"]);
    const bare = decode({ $js: "object", tag: "String" }) as String;
    expect(Object.keys(bare)).toEqual([]);
    expect(encode(bare)).toEqual({ $js: "object", tag: "String" });
    class Thing {}
    const instance = through(new Thing()) as object;
    expect(Object.getPrototypeOf(instance)).not.toBe(Object.prototype);
    expect(tagOf(instance)).toBe("Object");
    for (const sample of [new Set(), new Boolean(true), /x/u, new Uint8Array(1), Promise.resolve(), new Error("e")]) {
      const decoded = through(sample);
      expect(typeof decoded).toBe("object");
      expect(Array.isArray(decoded)).toBe(false);
      expect(Object.getPrototypeOf(decoded)).not.toBe(Object.prototype);
      expect(tagOf(decoded)).toBe(tagOf(sample));
    }
  });

  it("decodes every wire form encode writes from random nested values", () => {
    const sample = {
      list: [1, "a", null, true, [undefined, -0, [Number.NaN]]],
      deep: { a: { b: { c: [{ d: 1n }] } } },
      weird: { $js: "undefined", "": 1, "constructor": 2 },
    };
    const decoded = through(sample) as typeof sample;
    expect(decoded.list[4]).toEqual([undefined, -0, [Number.NaN]]);
    expect(Object.is((decoded.list[4] as unknown[])[1], -0)).toBe(true);
    expect(decoded.deep.a.b.c[0]?.d).toBe(1n);
    expect(Object.keys(decoded.weird)).toEqual(["$js", "", "constructor"]);
  });

  it("refuses wire values encode does not write", () => {
    expect(() => decode({ $js: "bogus" })).toThrow(WireFormatError);
    expect(() => decode({ $js: "NaN", extra: 1 })).toThrow(WireFormatError);
    expect(() => decode({ $js: "bigint", text: "1.5" })).toThrow(WireFormatError);
    expect(() => decode({ $js: "object" })).toThrow(WireFormatError);
    expect(() => decode({ $js: "object", tag: "Object", entries: [] })).toThrow(WireFormatError);
    expect(() => decode({ $js: "object", tag: "Object", entries: {} })).toThrow(WireFormatError);
    expect(() => decode({ $js: "object", tag: "Object", entries: [["a"]] })).toThrow(WireFormatError);
    expect(() => decode({ $js: "object", tag: "Object", entries: [[1, 2]] })).toThrow(WireFormatError);
    expect(() => decode({ $js: "object", tag: "Object", entries: [["a", 1]], extra: 1 })).toThrow(WireFormatError);
    expect(() => decode({ $js: "symbol", description: 5 })).toThrow(WireFormatError);
    expect(() => decode({ $js: "symbol", description: "a", extra: 1 })).toThrow(WireFormatError);
    expect(() => decode({ $js: "symbol", extra: 1 })).toThrow(WireFormatError);
    expect(() => decode({ a: { $js: "accessor", enumerable: true } })).toThrow(WireFormatError);
    expect(() => decode({ a: { $js: "accessor", enumerable: false, extra: 1 } })).toThrow(WireFormatError);
    expect(() => decode({ $js: "accessor", enumerable: false })).toThrow(WireFormatError);
    expect(() => decode([{ $js: "accessor", enumerable: false }])).toThrow(WireFormatError);
    expect(() => decode({ $js: "record", entries: [[1, 2]] })).toThrow(WireFormatError);
    expect(() => decode({ $js: "hole" })).toThrow(WireFormatError);
    expect(() => decode({ $js: "accessor" })).toThrow(WireFormatError);
  });
});

describe("hasLoneSurrogateEscape", () => {
  it("finds what JSON.stringify writes for a lone surrogate, wherever it is", () => {
    for (const text of ["\ud800", "\udc00", "a\ud83d", "\ude00b", "\ude00\ud83d", "\ud83d\ud83d\ude00", "\ud83d\ude00\ude00", "\ud83dx\ude00"]) {
      expect(hasLoneSurrogateEscape(JSON.stringify({ k: text })), JSON.stringify(text)).toBe(true);
      expect(hasLoneSurrogateEscape(JSON.stringify({ [text]: 1 })), JSON.stringify(text)).toBe(true);
    }
  });

  it("leaves a pair, other escapes and the text of an escape alone", () => {
    for (const text of ["\ud83d\ude00", "😀", "a\u0001b\n\\", "\\ud800", "\\\\ud800", "\\u d800", "ud800", "\ud83d\ude00\ud83d\ude00"]) {
      expect(hasLoneSurrogateEscape(JSON.stringify({ k: text })), JSON.stringify(text)).toBe(false);
    }
    expect(hasLoneSurrogateEscape('{"k":"\\\\ud800"}')).toBe(false);
    expect(hasLoneSurrogateEscape('{"k":"\\\\\\ud800"}')).toBe(true);
  });
});
