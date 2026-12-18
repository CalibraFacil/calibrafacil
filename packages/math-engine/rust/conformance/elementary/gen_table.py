import math
import os
import struct
import sys

from mpmath import mp, mpf

directory = sys.argv[1]
mp.dps = 150


def to_float(h):
    return struct.unpack(">d", bytes.fromhex(h))[0]


def from_float(x):
    return struct.pack(">d", x).hex()


def load(name):
    table = {}
    for line in open(os.path.join(directory, name + ".tsv")):
        parts = line.split()
        key = tuple(parts[:-1])
        table[key] = parts[-1]
    return table


def lit(x):
    text = repr(x)
    if "e" not in text and "." not in text:
        text += ".0"
    return text


def reference(f, x):
    extra = 0
    if abs(x) > 1:
        extra = int(abs(mp.log10(abs(mpf(x))))) + 30
    old = mp.dps
    mp.dps = old + extra
    try:
        value = f(mpf(x))
    finally:
        mp.dps = old
    return +value


def ref_text(r):
    text = mp.nstr(r, 20, min_fixed=-5, max_fixed=20)
    if "e" not in text and "." not in text:
        text += ".0"
    return text


PI = math.pi
SMALL = 1e-5
big = 6381956970095103.0 * 2.0 ** 797

TRIG = [
    0.5, 1.0, 1e-5, 0.7853981633974483, 0.6743, 1.1875, 2.4375, PI / 2, PI, 3 * (PI / 2), 2 * PI,
    1048576.0 * (PI / 2), 3e7, 105414357.0, 1e10, 8.0e15, 2.0 ** 53, 2.0 ** 100, 1e22, big, 1e300,
    1.7976931348623157e308, 2.2250738585072014e-308,
]
INVERSE_DOMAIN = [
    0.5, -0.5, 0.4375, 0.6743, 0.7071067811865476, 0.975, -0.975, 1.0, -1.0, 1.0 - 2.0 ** -53,
    -(1.0 - 2.0 ** -53), 1e-5, 1e-300, 5e-324, 2.2250738585072014e-308,
    0.7853981633974483, 0.9999, -0.3,
]
ATAN = [
    0.5, 1.0, -1.0, 0.4375, 0.6743, 1.1875, 2.4375, 0.7853981633974483, 0.975, 1e-5, 1e10, 1e22,
    1e300, 1.7976931348623157e308, 2.0 ** 66, 2.0 ** 100, 5e-324, 1e-300, -2.4375, 0.7071067811865476,
]

out = []


def unary_table(name, f, args, signs=False):
    table = load(name)
    rows = []
    for x in args:
        key = (from_float(x),)
        if key not in table:
            raise SystemExit(f"{name}: {x!r} missing from the dump")
        ours = table[key]
        r = reference(f, x)
        rows.append((x, r, ours))
    out.append(f"const {name.upper()}: [Row; {len(rows)}] = [")
    for x, r, ours in rows:
        out.append(f"    ({lit(x)}, {ref_text(r)}, \"{ours}\"),")
    out.append("];\n")


unary_table("sin", mp.sin, TRIG + [-0.5, -1e22])
unary_table("cos", mp.cos, TRIG + [-0.5, -1e22])
unary_table("tan", mp.tan, TRIG + [-0.5, -1e22])
unary_table("asin", mp.asin, INVERSE_DOMAIN)
unary_table("acos", mp.acos, INVERSE_DOMAIN)
unary_table("atan", mp.atan, ATAN)

POW = [
    (2.0, 0.5), (2.0, 1.0 / 3.0), (10.0, 0.3), (10.0, -0.3), (0.1, 0.1), (3.0, 40.0), (5.0, 3.5),
    (2.0, 1023.5), (2.0, 1023.9999999999998), (2.0, -1074.0), (2.0, -1074.5), (2.0, -1073.5),
    (2.0, -1022.5), (1.0000000000000002, 4294967296.5), (1.0000000000000002, 1099511627776.0),
    (0.9999999999999999, 1099511627776.0), (1.0000000000000002, 1.0e15), (7.0, 0.1428571428571428),
    (1e10, 30.5), (123456.789, 5.5), (0.7, 1000.0), (1.4142135623730951, 2047.0),
    (1.4142135623730951, -2148.0), (-3.0, 41.0), (-2.5, 9.0), (5e-324, 0.5),
    (2.2250738585072014e-308, 0.5), (1.7976931348623157e308, 0.999),
]
table = load("pow")
rows = []
for x, y in POW:
    key = (from_float(x), from_float(y))
    if key not in table:
        raise SystemExit(f"pow: ({x!r}, {y!r}) missing from the dump")
    ours = table[key]
    odd = y == math.floor(y) and abs(y) < 2 ** 53 and int(y) % 2 == 1
    sign = -1 if (x < 0 and odd) else 1
    r = sign * mp.exp(mpf(y) * mp.log(abs(mpf(x))))
    rows.append((x, y, r, ours))
out.append(f"const POW: [PowRow; {len(rows)}] = [")
for x, y, r, ours in rows:
    out.append(f"    ({lit(x)}, {lit(y)}, {ref_text(r)}, \"{ours}\"),")
out.append("];\n")
print("\n".join(out))
