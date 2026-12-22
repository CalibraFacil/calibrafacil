import json
import math
import multiprocessing
import random
import sys
import time
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

import mpmath
from mpmath import mp, mpf

import formula as F
import rn34
import wire

SEED = 20261217
HERE = Path(__file__).resolve().parent
COUNT = 2000
HARD = 400

FUNCTIONS = ["sqrt", "exp", "log", "log10", "sin", "cos", "tan", "asin", "acos", "atan", "pow", "coverageFactor", "pi", "student_t_inverse_2t"]



def worker_count():
    """The worker processes: ORACLE_JOBS, 6 by default (the machine is shared
    with other suites; the answers do not depend on it)."""
    import os

    return max(1, int(os.environ.get("ORACLE_JOBS", "6")))

def dec(x, digits):
    with mp.workdps(digits + 30):
        s = mpmath.nstr(x, digits + 5, min_fixed=-10**9, max_fixed=10**9)
    d = Decimal(s)
    ctx = rn34.decimal.Context(prec=digits, rounding=rn34.decimal.ROUND_HALF_EVEN, Emin=rn34.decimal.MIN_EMIN, Emax=rn34.decimal.MAX_EMAX)
    return format(ctx.plus(d), "f") if abs(d.adjusted()) < 60 else str(ctx.plus(d))


def random_digits(rng, ndig, lo_exp, hi_exp, signed=False):
    mant = rng.randrange(10 ** (ndig - 1), 10**ndig) if ndig > 1 else rng.randrange(1, 10)
    exp = rng.randrange(lo_exp, hi_exp + 1)
    s = f"{mant}e{exp - ndig + 1}"
    if signed and rng.random() < 0.5:
        s = "-" + s
    return s


def plain(s):
    d = Decimal(s)
    return format(d, "f") if abs(d.adjusted()) < 400 else str(d)


def midpoint34(rng, lo, hi):
    with mp.workdps(220):
        v = mpf(rng.random()) * (mpf(hi) - mpf(lo)) + mpf(lo)
        e = int(mpmath.floor(mpmath.log10(abs(v))))
        scale = mpf(10) ** (e - 33)
        n = int(mpmath.floor(v / scale))
        return (mpf(n) + mpf(1) / 2) * scale, mpf(n) * scale, e


def hardness(fn, args):
    with mp.workdps(260):
        a = [mpf(Decimal(x)) if False else mpf(Fraction(Decimal(x)).numerator) / mpf(Fraction(Decimal(x)).denominator) for x in args]
        if fn == "sqrt":
            v = mpmath.sqrt(a[0])
        elif fn == "exp":
            v = mpmath.exp(a[0])
        elif fn == "log":
            v = mpmath.log(a[0])
        elif fn == "log10":
            v = mpmath.log10(a[0])
        elif fn == "sin":
            v = mpmath.sin(a[0])
        elif fn == "cos":
            v = mpmath.cos(a[0])
        elif fn == "tan":
            v = mpmath.tan(a[0])
        elif fn == "asin":
            v = mpmath.asin(a[0])
        elif fn == "acos":
            v = mpmath.acos(a[0])
        elif fn == "atan":
            v = mpmath.atan(a[0])
        elif fn == "pow":
            v = mpmath.power(a[0], a[1])
        else:
            return None
        if v == 0:
            return None
        e = int(mpmath.floor(mpmath.log10(abs(v))))
        scaled = abs(v) / mpf(10) ** (e - 33)
        frac = scaled - mpmath.floor(scaled)
        dist = min(abs(frac - mpf(1) / 2), frac, 1 - frac)
        if dist == 0:
            return 200
        return max(0, int(-mpmath.log10(dist)))


def inverse(fn, m, rng):
    if fn == "sqrt":
        return m * m
    if fn == "exp":
        return mpmath.log(m)
    if fn == "log":
        return mpmath.exp(m)
    if fn == "log10":
        return mpf(10) ** m
    if fn == "sin":
        return mpmath.asin(m) + 2 * mp.pi * rng.randrange(0, 50) if abs(m) < 1 else None
    if fn == "cos":
        return mpmath.acos(m) + 2 * mp.pi * rng.randrange(0, 50) if abs(m) < 1 else None
    if fn == "tan":
        return mpmath.atan(m) + mp.pi * rng.randrange(0, 50)
    if fn == "asin":
        return mpmath.sin(m) if abs(m) < mp.pi / 2 else None
    if fn == "acos":
        return mpmath.cos(m) if 0 < m < mp.pi else None
    if fn == "atan":
        return mpmath.tan(m) if abs(m) < mp.pi / 2 else None
    return None


RANGES = {
    "sqrt": (1e-3, 1e6),
    "exp": (1e-3, 1e6),
    "log": (-60, 60),
    "log10": (-30, 30),
    "sin": (-0.99, 0.99),
    "cos": (-0.99, 0.99),
    "tan": (-30, 30),
    "asin": (-1.5, 1.5),
    "acos": (0.01, 3.1),
    "atan": (-1.5, 1.5),
}


def random_args(fn, rng):
    nd = rng.choice([1, 2, 3, 4, 6, 8, 12, 16, 20, 25, 30, 34])
    if fn == "sqrt":
        return [random_digits(rng, nd, -20, 40)]
    if fn == "exp":
        return [random_digits(rng, nd, -15, 3, signed=True)]
    if fn in ("log", "log10"):
        return [random_digits(rng, nd, -30, 30)]
    if fn in ("sin", "cos", "tan"):
        return [random_digits(rng, nd, -12, rng.choice([1, 2, 5, 12, 30]), signed=True)]
    if fn in ("asin", "acos"):
        return [random_digits(rng, nd, -12, -1, signed=True) if rng.random() < 0.5 else plain(str(rng.randrange(-10**nd, 10**nd + 1)) + f"e-{nd}")]
    if fn == "atan":
        return [random_digits(rng, nd, -15, 20, signed=True)]
    if fn == "pow":
        y = rng.choice(["0.5", "1.5", "2.5", "0.25", "(1/3)", "0.1", "-0.5", "-1.5", "0.3333333333", "1.0000001", "3.14159", "7.25", "100.5", "-2.75", "0.01"])
        if y == "(1/3)":
            y = "0.3333333333333333333333333333333333"
        return [random_digits(rng, nd, -6, 8), y]
    if fn == "student_t_inverse_2t":
        a = rng.choice(["0.05", "0.01", "0.3173", "0.0455", "0.5", "0.1", "0.2", "0.9", "0.0027"]) if rng.random() < 0.4 else plain(f"0.{rng.randrange(1, 10**rng.choice([2, 3, 4, 6, 10]))}")
        n = rng.choice(["1", "2", "3", "5", "9", "10", "17", "30", "100", "1000", "10.9", "0.3", "2.5", "1.9999", "7.5", "250.99", "0", "1e6"])
        return [a, n]
    if fn == "coverageFactor":
        p = rng.choice(["0.95", "0.9545", "0.99", "0.6827", "0.9973", "0.9", "0.5", "0.8", "0.999", "0.9999", "0.68", "0.9987"]) if rng.random() < 0.5 else plain(f"0.{rng.randrange(1, 10**rng.choice([2, 3, 4, 5, 8, 12]))}")
        r = rng.random()
        if r < 0.45:
            nu = [str(rng.choice([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 20, 25, 30, 40, 50, 100, 200, 1000, 10000, 100000]))] if rng.random() < 0.6 else [str(rng.randrange(1, 300))]
        elif r < 0.9:
            nu = [plain(f"{rng.randrange(5, 10**rng.choice([2, 3, 5, 8]))}e-{rng.choice([1, 2, 3, 4])}")]
        else:
            nu = []
        return [p] + nu
    return []


def exact_args(fn, rng):
    out = []
    if fn == "sqrt":
        for _ in range(30):
            a, b = rng.randrange(0, 10**rng.choice([1, 3, 8, 15])), rng.randrange(1, 10**rng.choice([1, 3, 8]))
            out.append([plain(f"{a * a}e-{rng.choice([0, 2, 4, 6])}")])
        out += [["0"], ["1"], ["4"], ["0.25"], ["1e100"], ["1e-100"], ["2.25e-30"]]
    if fn == "exp":
        out += [["0"], ["0.0"], ["-0"]]
    if fn == "log":
        out += [["1"], ["1.0"], ["1.00"]]
    if fn == "log10":
        out += [[plain(f"1e{n}")] for n in (-30, -3, -1, 0, 1, 2, 5, 30, 100)]
    if fn in ("sin", "tan", "asin", "atan"):
        out += [["0"], ["0.0"]]
    if fn == "cos":
        out += [["0"]]
    if fn == "acos":
        out += [["1"], ["1.000"]]
    if fn == "pow":
        for _ in range(40):
            q = rng.choice([2, 3, 4, 5, 7, 10])
            p = rng.choice([1, 2, 3, -1, -2, 5])
            r = Fraction(rng.randrange(1, 40), rng.randrange(1, 12))
            x = r**q
            y = Fraction(p, q)
            out.append([plain(Decimal(x.numerator) / Decimal(x.denominator)) if x.denominator in (1, 2, 4, 5, 8, 10, 16, 20, 25) else str(x.numerator), str(Decimal(y.numerator) / Decimal(y.denominator)) if y.denominator in (1, 2, 4, 5, 8, 10) else "0.5"])
        out += [["0", "0.5"], ["1", "0.3333333333333333333333333333333333"], ["8", "0.6666666666666666666666666666666667"], ["16", "0.25"], ["0.0625", "-0.25"], ["1e6", "0.5"]]
    if fn == "coverageFactor":
        out += [["0.5", "1"], ["0.95", "1"], ["0.9545", "2"], ["0.99", "2"], ["0.9", "2"], ["0.5", "2"], ["0.9999", "1"]]
    return out


def near_exact_args(fn, rng):
    out = []
    for d in (20, 33, 34, 35, 40, 60):
        if fn == "sqrt":
            out += [[plain(f"4e0") if False else str(Decimal(4) + Decimal(1).scaleb(-d))], [str(Decimal(2) ** 2 - Decimal(1).scaleb(-d))], [str(Decimal(10) ** 40 + 1)]]
        if fn == "exp":
            out += [[str(Decimal(1).scaleb(-d))], [str(-Decimal(1).scaleb(-d))]]
        if fn == "log":
            out += [[str(Decimal(1) + Decimal(1).scaleb(-d))], [str(Decimal(1) - Decimal(1).scaleb(-d))]]
        if fn == "log10":
            out += [[str(Decimal(10) + Decimal(1).scaleb(-d))], [str(Decimal(1) + Decimal(1).scaleb(-d))]]
        if fn in ("sin", "tan", "asin", "atan"):
            out += [[str(Decimal(1).scaleb(-d))], [str(-Decimal(1).scaleb(-d))]]
        if fn in ("cos",):
            out += [[str(Decimal(1).scaleb(-d))]]
        if fn == "acos":
            out += [[str(Decimal(1) - Decimal(1).scaleb(-d))], [str(Decimal(1).scaleb(-d))]]
        if fn == "asin":
            out += [[str(Decimal(1) - Decimal(1).scaleb(-d))]]
        if fn == "pow":
            out += [[str(Decimal(4) + Decimal(1).scaleb(-d)), "0.5"], [str(Decimal(1) + Decimal(1).scaleb(-d)), "0.3333333333333333333333333333333333"]]
    return out


def extreme_args(fn, rng):
    out = []
    if fn == "sqrt":
        out += [["1e-1000"], ["1e1000"], ["1.2345678901234567890123456789e-500"], ["123456789012345678901234567890e300"]]
    if fn == "exp":
        out += [["1000.5"], ["-1000.5"], ["11000.123456789"], ["-11000.123456789"], ["1e-30"], ["-1e-30"], ["13218"], ["-13218"], ["123456.789"], ["0.0000000001"]]
    if fn == "log":
        out += [["1e-1000"], ["1e1000"], ["1.0000000000000000000000000000000001"], ["0.9999999999999999999999999999999999"], ["1e300"]]
    if fn == "log10":
        out += [["1e-1000"], ["1e1000"], ["9.999999999999999999999999999999999e99"], ["1.0000000000000000000000000000000001e50"]]
    if fn in ("sin", "cos", "tan"):
        out += [["1e30"], ["1e100"], ["-1e100"], ["1e300"], ["1e4000"], ["-1e4500"], ["3.141592653589793238462643383279503"], ["6.283185307179586476925286766559006"], ["1.570796326794896619231321691639751"], ["355"], ["103993"], ["104348"], ["1e-100"], ["4.712388980384689857693965074919254"]]
    if fn in ("asin", "acos"):
        out += [["0.9999999999999999999999999999999999"], ["-0.9999999999999999999999999999999999"], ["1e-100"], ["0.5"], ["-0.5"], ["0.5000000000000000000000000000000001"]]
    if fn == "atan":
        out += [["1e100"], ["-1e100"], ["1e-100"], ["1e300"], ["1"], ["-1"]]
    if fn == "pow":
        out += [["2", "1000.5"], ["10", "-300.5"], ["1e-3", "1583.9"], ["1e-3", "1600.5"], ["0.5", "15000.5"], ["3", "10000.5"], ["3", "10100.5"], ["1e100", "47.9"], ["1e100", "48.1"], ["1.0000000000000000000000000000000001", "1e30"], ["0.5", "1e5"], ["1e-100", "0.5"], ["1e100", "1.5"]]
    if fn == "coverageFactor":
        out += [["0.95", "1e9"], ["0.95", "1e15"], ["0.95", "1e30"], ["0.95", "0.1"], ["0.95", "0.05"], ["0.999999999999", "5"], ["0.000000000001", "5"], ["0.1", "3.5"], ["0.95", "123456.789"], ["0.9999999999999999999999999999", "30"]] + [[p, nu] for nu in ("1e-6", "1e-5", "1e-4", "1e-3", "3e-3", "1e-2") for p in ("0.5", "0.8", "0.9", "0.95", "0.99", "0.999")]
    return out


def hard_args(fn, rng, boundary):
    if fn in ("pi", "coverageFactor", "pow", "student_t_inverse_2t"):
        return None
    lo, hi = RANGES[fn]
    for _ in range(50):
        mid, edge, e = midpoint34(rng, lo, hi) if fn not in ("log", "log10", "tan", "asin", "atan", "acos", "sin", "cos") else midpoint_signed(rng, lo, hi)
        m = mid if boundary == "mid" else edge
        with mp.workdps(230):
            x = inverse(fn, m, rng)
            if x is None:
                continue
            ndig = rng.choice([36, 38, 40, 44, 50, 60, 80])
            xs = dec(x, ndig)
        if fn in ("asin", "acos") and abs(Decimal(xs)) > 1:
            continue
        return [xs]
    return None


def midpoint_signed(rng, lo, hi):
    with mp.workdps(220):
        v = mpf(rng.random()) * (mpf(hi) - mpf(lo)) + mpf(lo)
        if v == 0:
            v = mpf(1) / 3
        e = int(mpmath.floor(mpmath.log10(abs(v))))
        scale = mpf(10) ** (e - 33)
        n = int(mpmath.floor(v / scale))
        return (mpf(n) + mpf(1) / 2) * scale, mpf(n) * scale, e


def hard_pow(rng, boundary):
    for _ in range(30):
        mid, edge, e = midpoint34(rng, 0.01, 1e5)
        m = mid if boundary == "mid" else edge
        y = rng.choice(["0.5", "1.5", "2.5", "0.25", "-0.5", "0.3333333333333333333333333333333333", "1.1", "7.25"])
        with mp.workdps(230):
            yy = mpf(Fraction(Decimal(y)).numerator) / mpf(Fraction(Decimal(y)).denominator)
            x = m ** (1 / yy)
            xs = dec(x, rng.choice([36, 40, 45, 60]))
        return [xs, y]
    return None


def hard_coverage(rng, boundary):
    for _ in range(20):
        nu = rng.choice([1, 2, 3, 5, 10, 17, 30, 60, 250])
        kmid, kedge, e = midpoint34(rng, 0.2, 8)
        k = kmid if boundary == "mid" else kedge
        with mp.workdps(230):
            n = mpf(nu)
            x = n / (n + k * k)
            alpha = mpmath.betainc(n / 2, mpf(1) / 2, 0, x, regularized=True)
            ps = dec(1 - alpha, rng.choice([38, 42, 50, 60]))
        if Decimal(ps) < 1:
            return [ps, str(nu)]
    return None


def build_function(fn):
    rng = random.Random(f"{SEED}-{fn}")
    cases = []

    def add(args, tag, extra=None):
        d = {"id": f"{fn}-{len(cases):05d}", "fn": fn, "args": args, "class": tag}
        if extra is not None:
            d["hardness"] = extra
        cases.append(d)

    if fn == "pi":
        add([], "constant")
        return cases
    for args in exact_args(fn, rng):
        add(args, "exact")
    for args in near_exact_args(fn, rng):
        add(args, "near-exact")
    for args in extreme_args(fn, rng):
        add(args, "extreme")
    target = 300 if fn in ("coverageFactor", "student_t_inverse_2t") else COUNT
    n = len(cases)
    for _ in range(target):
        add(random_args(fn, rng), "random")
    hard = HARD if fn != "coverageFactor" else 120
    if fn == "student_t_inverse_2t":
        hard = 0
    for i in range(hard):
        boundary = "mid" if i % 2 == 0 else "edge"
        if fn == "pow":
            a = hard_pow(rng, boundary)
        elif fn == "coverageFactor":
            a = hard_coverage(rng, boundary)
        else:
            a = hard_args(fn, rng, boundary)
        if a is None:
            continue
        h = None
        try:
            h = hardness(fn, a)
        except Exception:
            pass
        add(a, "hard-midpoint" if boundary == "mid" else "hard-near-representable", h)
    return cases


def request_for(case):
    fn, a = case["fn"], case["args"]
    if fn == "coverageFactor":
        inp = {"coverageProbability": a[0]}
        if len(a) > 1:
            inp["degreesOfFreedom"] = a[1]
        # The quantile at the degrees of freedom as given, fraction kept: the
        # truncated rule's integers are among them.
        inp["degreesOfFreedomRule"] = "fractional"
        return {"op": "statistics.coverageFactor", "input": inp}
    if fn == "pow":
        return wire.formula_request("x ^ y", {"x": a[0], "y": a[1]})
    if fn == "pi":
        return wire.formula_request("pi()", {})
    if fn == "student_t_inverse_2t":
        return wire.formula_request("student_t_inverse_2t(a, n)", {"a": a[0], "n": a[1]})
    return wire.formula_request(f"{fn}(x)", {"x": a[0]})


def do_function(fn):
    cases = build_function(fn)
    rows = []
    for c in cases:
        line = wire.dumps_request(request_for(c))
        out = wire.handle_text(line)
        meta = {"id": c["id"], "class": c["class"]}
        if c.get("hardness") is not None:
            meta["hardness"] = c["hardness"]
        rows.append((line, dict(meta, **out)))
    return fn, rows


def main():
    t0 = time.time()
    (HERE / "cases" / "functions").mkdir(parents=True, exist_ok=True)
    (HERE / "expected" / "functions").mkdir(parents=True, exist_ok=True)
    names = sys.argv[1:] or FUNCTIONS
    with multiprocessing.Pool(min(worker_count(), len(names))) as pool:
        results = pool.map(do_function, names, chunksize=1)
    for fn, rows in results:
        with open(HERE / "cases" / "functions" / f"{fn}.jsonl", "w") as f, open(HERE / "expected" / "functions" / f"{fn}.jsonl", "w") as g:
            for line, out in rows:
                f.write(line + "\n")
                g.write(json.dumps(out, separators=(",", ":")) + "\n")
        bad = [o for _, o in rows if not o["ok"]]
        hard = [o["hardness"] for _, o in rows if o.get("hardness") is not None]
        print(fn, len(rows), "cases", len(bad), "refused", ("hardness min/median/max %d/%d/%d" % (min(hard), sorted(hard)[len(hard) // 2], max(hard))) if hard else "")
    print(f"{time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
