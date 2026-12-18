import math
import os
import struct
import sys

from mpmath import mp, mpf

directory = sys.argv[1]
mp.dps = 120


def to_float(h):
    return struct.unpack(">d", bytes.fromhex(h))[0]


def ulp_of(r):
    m, e = mp.frexp(abs(r))
    exponent = max(e - 1, -1022)
    return mpf(2) ** (exponent - 52)


OVERFLOW = mpf(2) ** 1024 - mpf(2) ** 970


def error_in_ulps(ours, r):
    if r == 0:
        return mpf(0) if ours == 0 else mpf("inf")
    if abs(r) >= OVERFLOW:
        return mpf(0) if math.isinf(ours) and (ours > 0) == (r > 0) else mpf("inf")
    if math.isinf(ours) or math.isnan(ours):
        return mpf("inf")
    return abs(mpf(ours) - r) / ulp_of(r)


def with_enough_digits(x, f):
    extra = 0
    if abs(x) > 1 and not math.isinf(x):
        extra = int(abs(mp.log10(abs(x)))) + 30
    old = mp.dps
    mp.dps = old + extra
    try:
        value = f(mpf(x))
    finally:
        mp.dps = old
    return +value


FUNCTIONS = {
    "sin": mp.sin,
    "cos": mp.cos,
    "tan": mp.tan,
    "asin": mp.asin,
    "acos": mp.acos,
    "atan": mp.atan,
}

report = []
for name, f in FUNCTIONS.items():
    worst = (mpf(0), None)
    over_half = 0
    over_one = 0
    count = 0
    nan_expected = 0
    for line in open(os.path.join(directory, name + ".tsv")):
        arg_hex, result_hex = line.split()
        x = to_float(arg_hex)
        ours = to_float(result_hex)
        if name in ("asin", "acos") and abs(x) > 1:
            if not math.isnan(ours):
                raise SystemExit(f"{name}({x}) should be NaN, got {ours}")
            nan_expected += 1
            continue
        if math.isinf(x) and name != "atan":
            if not math.isnan(ours):
                raise SystemExit(f"{name}({x}) should be NaN, got {ours}")
            nan_expected += 1
            continue
        r = with_enough_digits(x, f)
        err = error_in_ulps(ours, r)
        count += 1
        if err > 0.5:
            over_half += 1
        if err > 1:
            over_one += 1
        if err > worst[0]:
            worst = (err, x)
    report.append((name, count, worst, over_half, over_one, nan_expected))

print(f"{'function':9} {'args':>6} {'max error (ulp)':>16} {'> 0.5':>6} {'> 1':>5}  at")
for name, count, worst, over_half, over_one, nan_expected in report:
    print(
        f"{name:9} {count:6d} {float(worst[0]):16.4f} {over_half:6d} {over_one:5d}  "
        f"{worst[1]!r} ({nan_expected} NaN as required)"
    )

worst = (mpf(0), None)
over_one = 0
over_half = 0
count = 0
classes = 0
for line in open(os.path.join(directory, "pow.tsv")):
    xh, yh, rh = line.split()
    x, y, ours = to_float(xh), to_float(yh), to_float(rh)
    if x == 0 or math.isinf(x) or math.isinf(y) or y == 0:
        continue
    y_integer = y == math.floor(y)
    if x < 0 and not y_integer:
        if not math.isnan(ours):
            raise SystemExit(f"pow({x}, {y}) should be NaN, got {ours}")
        classes += 1
        continue
    odd = y_integer and (abs(y) < 2 ** 53) and (int(y) % 2 == 1)
    sign = -1 if (x < 0 and odd) else 1
    t = mpf(y) * mp.log(abs(mpf(x)))
    if t > 800:
        if not (math.isinf(ours) and (ours > 0) == (sign > 0)):
            raise SystemExit(f"pow({x}, {y}) should overflow, got {ours}")
        classes += 1
        continue
    if t < -800:
        if ours != 0 or math.copysign(1, ours) != sign:
            raise SystemExit(f"pow({x}, {y}) should underflow, got {ours}")
        classes += 1
        continue
    r = sign * mp.exp(t)
    err = error_in_ulps(ours, r)
    count += 1
    if err > 0.5:
        over_half += 1
    if err > 1:
        over_one += 1
    if err > worst[0]:
        worst = (err, (x, y))
print(
    f"{'pow':9} {count:6d} {float(worst[0]):16.4f} {over_half:6d} {over_one:5d}  "
    f"{worst[1]!r} ({classes} overflow/underflow/NaN classes as required)"
)

mp.dps = 450
pi_2 = mp.pi / 2
rows = {0: [], 1: [], 2: [], 3: []}
for line in open(os.path.join(directory, "rem_pio2_large.tsv")):
    parts = line.split()
    x = to_float(parts[0])
    prec = int(parts[1])
    n = int(parts[2])
    y = [to_float(h) for h in parts[3:6]]
    s = mpf(0)
    for v in y[: {0: 1, 1: 2, 2: 2, 3: 3}[prec]]:
        s += mpf(v)
    q = (mpf(x) - s) / pi_2
    big_n = int(mp.nint(q))
    residual = abs(q - big_n) * pi_2
    ok_quadrant = (big_n % 8) == (n % 8)
    rows[prec].append((residual, ok_quadrant, abs(s)))
print()
print(f"{'rem_pio2_large':16} {'args':>6} {'max abs error':>14} {'log2':>8} {'quadrant':>9} {'max |y|':>9}")
for prec, label in ((0, "prec 0 (24 bit)"), (1, "prec 1 (53 bit)"), (2, "prec 2 (64 bit)"), (3, "prec 3 (113 bit)")):
    data = rows[prec]
    worst = max(r[0] for r in data)
    print(
        f"{label:16} {len(data):6d} {float(worst):14.3e} {float(mp.log(worst, 2)) if worst > 0 else float('-inf'):8.1f} "
        f"{'all ok' if all(r[1] for r in data) else 'WRONG':>9} {float(max(r[2] for r in data)):9.4f}"
    )
