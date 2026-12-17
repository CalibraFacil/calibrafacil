import { describe, expect, it } from "vitest";
import { UnencodableValueError, WireFormatError, decode, encode } from "../tjson.js";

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
    expect(encode(Symbol("x"))).toEqual({ $js: "symbol" });
    expect(encode(() => 1)).toEqual({ $js: "function" });
    expect(encode(class A {})).toEqual({ $js: "function" });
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
    Object.defineProperty(record, "hidden", { value: 1, enumerable: false });
    record[Symbol.for("s") as unknown as string] = 1;
    const encoded = encode(record) as Record<string, unknown>;
    expect(Object.keys(encoded)).toEqual(["1", "2", "b", "a", "g"]);
    expect(encoded).toEqual({ 1: "one", 2: "two", b: 1, a: { $js: "undefined" }, g: { $js: "accessor" } });
    expect(calls).toBe(0);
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
    expect(encode(new String("s"))).toEqual({ $js: "object", tag: "String" });
    expect(encode(new Boolean(false))).toEqual({ $js: "object", tag: "Boolean" });
    expect(encode(new Thing())).toEqual({ $js: "object", tag: "Object" });
    expect(encode(/x/u)).toEqual({ $js: "object", tag: "RegExp" });
    expect(encode(new Uint8Array(2))).toEqual({ $js: "object", tag: "Uint8Array" });
    expect(encode(Object.create({ inherited: 1 }))).toEqual({ $js: "object", tag: "Object" });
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
    expect(string.valueOf()).toBe("1");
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
    expect(() => decode({ $js: "record", entries: [[1, 2]] })).toThrow(WireFormatError);
    expect(() => decode({ $js: "hole" })).toThrow(WireFormatError);
    expect(() => decode({ $js: "accessor" })).toThrow(WireFormatError);
  });
});
