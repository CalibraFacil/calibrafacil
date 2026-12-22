"""Reference values for `real`: RN34 of each function at exact arguments.

Run with mpmath, which is not installed system-wide:

    uv run --with mpmath python oracle/real_sweep.py sweep exp 100000 1 /path/exp.tsv
    uv run --with mpmath python oracle/real_sweep.py rn34 100000 1 /path/rn34.tsv
    uv run --with mpmath python oracle/real_sweep.py search exp 300000 1 /path/exp-search.tsv
    uv run --with mpmath python oracle/real_sweep.py constants
    uv run --with mpmath python oracle/real_sweep.py maxhard all 16383 9 /path/maxhard.tsv
    uv run --with mpmath python oracle/real_sweep.py extreme all 300 1 /path/extreme.tsv
    uv run --with mpmath python oracle/real_sweep.py extreme-deep all 6 1 /path/extreme-deep.tsv
    uv run --with mpmath python oracle/real_sweep.py table exp $DIR/exp.tsv $DIR/search-exp.tsv > crates/engine/src/real/tables/exp.tsv

Each output line is `function <TAB> arguments <TAB> expected <TAB> exact <TAB> kind
<TAB> hardness`: the arguments as decimal text or `n/d` separated by a space,
the expected text (or an error code), 1 when the value is an exact case, the
generator that made the case, and the number of decimal digits after the 34th
that sit next to a rounding boundary (`-log10` of the distance, in units of
the 34th digit, to the nearest midpoint or representable value).

Two independent references:

- mpmath at adaptive precision. A value is accepted when two evaluations, at
  `d` and `2d + 20` digits, round to the same 34 digits, lie on the same side
  of the rounded value, and the finer one lies farther from the nearest
  rounding boundary than twice their difference plus `10^-(2d+15)` of its
  magnitude; otherwise `d` doubles, up to 40 000 digits. This is what made
  mpmath at a fixed 90 digits wrong for `sin` near a multiple of pi.
- Python's `decimal` for `sqrt`, `exp`, `ln`, `log10` at decimal arguments:
  its results are correctly rounded under ROUND_HALF_EVEN, with the argument
  taken exactly. Both references must agree, or the case is reported.

Exact cases are computed with integers and fractions, never approximated.
"""

import math
import multiprocessing
import random
import sys
from decimal import ROUND_HALF_EVEN, Context, Decimal
from fractions import Fraction

import mpmath as mp

# At import, not in main(): the pool's workers import this module, and from
# Python 3.14 they are started by forkserver rather than forked, so a limit
# set in main() would not reach them, and every argument or value of more
# than 4300 digits would fail in the reference ("oracle failed").
sys.set_int_max_str_digits(0)

CTX = Context(prec=34, rounding=ROUND_HALF_EVEN, Emax=999999999, Emin=-999999999)
EXP_MAX = 4800
EXP_MIN = -4800
FUNCTIONS = ["sqrt", "exp", "ln", "log10", "sin", "cos", "tan", "asin", "acos", "atan", "pow"]


class Undecided(Exception):
    pass


# --- exact helpers ------------------------------------------------------------------



def worker_count():
    """The worker processes: ORACLE_JOBS, 6 by default (the machine is shared
    with other suites; the answers do not depend on it)."""
    import os

    return max(1, int(os.environ.get("ORACLE_JOBS", "6")))

def frac_of(text):
    if "/" in text:
        n, d = text.split("/")
        return Fraction(int(n), int(d))
    return Fraction(Decimal(text))


def rn34_fraction(q):
    """RN34 of a Fraction, as a Decimal (exact division under the context)."""
    if q == 0:
        return Decimal(0)
    return CTX.divide(Decimal(q.numerator), Decimal(q.denominator))


def text_of(d):
    # SPEC 2.3: to-scientific-string, but an integer of at most 34 digits in full.
    d = d.normalize(CTX)
    if d.as_tuple().exponent > 0 and d.adjusted() < 34:
        d = d.quantize(Decimal(1), context=CTX)
    return str(d)


def adjusted(d):
    return d.adjusted()


def iroot(n, k):
    """The integer k-th root of n >= 0 if exact, else None."""
    if n < 2:
        return n
    lo, hi = 0, 1 << (n.bit_length() // k + 1)
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if mid**k <= n:
            lo = mid
        else:
            hi = mid - 1
    return lo if lo**k == n else None


def isqrt_exact(n):
    r = math.isqrt(n)
    return r if r * r == n else None


# --- mpmath at adaptive precision ------------------------------------------------------


def mp_eval(fn, args, dps):
    mp.mp.dps = dps
    xs = []
    for a in args:
        if "/" in a:
            n, d = a.split("/")
            xs.append(mp.mpf(int(n)) / mp.mpf(int(d)))
        else:
            xs.append(mp.mpf(a))
    x = xs[0]
    f = {
        "sqrt": mp.sqrt,
        "exp": mp.exp,
        "ln": mp.log,
        "log10": mp.log10,
        "sin": mp.sin,
        "cos": mp.cos,
        "tan": mp.tan,
        "asin": mp.asin,
        "acos": mp.acos,
        "atan": mp.atan,
    }
    if fn == "pow":
        return mp.power(x, xs[1])
    if fn == "pi":
        return +mp.pi
    return f[fn](x)


def mpf_fraction(v):
    sign, man, exp, _ = mp.mpf(v)._mpf_
    man = -int(man) if sign else int(man)
    if exp >= 0:
        return Fraction(man << exp)
    return Fraction(man, 1 << -exp)


def neighbours(d):
    """The rounding boundaries around the 34-digit decimal d (nonzero)."""
    up = CTX.next_plus(d)
    down = CTX.next_minus(d)
    fd = Fraction(d)
    return (Fraction(down) + fd) / 2, (fd + Fraction(up)) / 2


def hardness_of(value, d):
    """Digits after the 34th next to a midpoint or to d itself."""
    fd = Fraction(d)
    lo, hi = neighbours(d)
    ulp = hi - lo
    dist = min(abs(value - lo), abs(hi - value), abs(value - fd))
    if dist == 0:
        return 99
    ratio = ulp / dist
    return max(0, len(str(ratio.numerator // ratio.denominator)) - 1)


class OutOfRange(Exception):
    pass


def check_magnitude(v):
    """Refuses, before any exact conversion, a value far outside the result
    range: its binary exponent says so with a wide margin."""
    if v == 0:
        return
    sign, man, exp, bc = mp.mpf(v)._mpf_
    bits = exp + bc
    if bits > 16100 or bits < -16100:
        raise OutOfRange()


def start_digits(fn, args):
    """Trigonometric functions of a huge argument need the argument's own
    digits before any digit of the result: start there."""
    if fn not in ("sin", "cos", "tan"):
        return 60
    q = frac_of(args[0])
    if q == 0:
        return 60
    magnitude = len(str(abs(q.numerator) // q.denominator))
    return 60 + magnitude


def mp_reference(fn, args):
    dps = start_digits(fn, args)
    while dps <= 80000:
        raw = mp_eval(fn, args, dps)
        check_magnitude(raw)
        v1 = mpf_fraction(raw)
        fine = 2 * dps + 20
        v2 = mpf_fraction(mp_eval(fn, args, fine))
        d1, d2 = rn34_fraction(v1), rn34_fraction(v2)
        if d1 == d2 and d2 != 0:
            fd = Fraction(d2)
            side1 = (v1 > fd) - (v1 < fd)
            side2 = (v2 > fd) - (v2 < fd)
            lo, hi = neighbours(d2)
            margin = min(v2 - lo, hi - v2)
            slack = 2 * abs(v1 - v2) + abs(v2) / Fraction(10) ** (fine - 5)
            if side1 == side2 and margin > slack:
                return d2, v2
        dps *= 2
    raise Undecided((fn, args))


def decimal_reference(fn, arg):
    x = Decimal(arg)
    if fn == "sqrt":
        return CTX.sqrt(x)
    if fn == "exp":
        return CTX.exp(x)
    if fn == "ln":
        return CTX.ln(x)
    if fn == "log10":
        return CTX.log10(x)
    return None


# --- the specification's exact cases and errors ---------------------------------------


def exact_case(fn, args):
    """(Fraction value, True) for an exact case, ('ERR_…', False) for an
    error the specification decides without evaluating, None otherwise."""
    x = frac_of(args[0])
    if fn == "sqrt":
        if x < 0:
            return ("ERR_DOMAIN", False)
        if x == 0:
            return (Fraction(0), True)
        a, b = isqrt_exact(x.numerator), isqrt_exact(x.denominator)
        if a is not None and b is not None:
            return (Fraction(a, b), True)
        return None
    if fn == "exp":
        if x == 0:
            return (Fraction(1), True)
        if abs(x) >= 2**14:
            return ("ERR_RESULT_RANGE", False)
        return None
    if fn in ("ln", "log10"):
        if x <= 0:
            return ("ERR_DOMAIN", False)
        if x == 1:
            return (Fraction(0), True)
        if fn == "log10":
            for part, sign in ((x.numerator, 1), (x.denominator, -1)):
                other = x.denominator if sign == 1 else x.numerator
                s = str(part)
                if other == 1 and s[0] == "1" and set(s[1:]) <= {"0"}:
                    return (Fraction(sign * (len(s) - 1)), True)
        return None
    if fn in ("sin", "cos", "tan"):
        if x == 0:
            return (Fraction(1 if fn == "cos" else 0), True)
        return None
    if fn in ("asin", "acos"):
        if abs(x) > 1:
            return ("ERR_DOMAIN", False)
        if fn == "asin" and x == 0:
            return (Fraction(0), True)
        if fn == "acos" and x == 1:
            return (Fraction(0), True)
        return None
    if fn == "atan":
        if x == 0:
            return (Fraction(0), True)
        return None
    if fn == "pow":
        y = frac_of(args[1])
        if y.denominator == 1:
            n = y.numerator
            if x == 0 and n < 0:
                return ("ERR_DIVISION_BY_ZERO", False)
            if x == 0:
                return (Fraction(1 if n == 0 else 0), True)
            return (x**n, True)
        if x < 0:
            return ("ERR_DOMAIN", False)
        if x == 0:
            return ("ERR_DIVISION_BY_ZERO", False) if y < 0 else (Fraction(0), True)
        if x == 1:
            return (Fraction(1), True)
        b = y.denominator
        if b <= 16384:
            a = iroot(x.numerator, b) if x.numerator.bit_length() >= b or x.numerator == 1 else None
            c = iroot(x.denominator, b) if x.denominator.bit_length() >= b or x.denominator == 1 else None
            if a is not None and c is not None:
                return (Fraction(a, c) ** y.numerator, True)
        return None
    return None


def reference(fn, args):
    """(expected text, exact flag, hardness)."""
    for a in args:
        q = frac_of(a)
        if max(abs(q.numerator), q.denominator).bit_length() > 16384:
            return "ERR_RESULT_RANGE", 0, 0
    special = exact_case(fn, args)
    if special is not None:
        value, exact = special
        if isinstance(value, str):
            return value, 0, 0
        if max(abs(value.numerator), value.denominator).bit_length() > 16384:
            return "ERR_RESULT_RANGE", 0, 0
        return text_of(rn34_fraction(value)), 1, 0
    try:
        d, v = mp_reference(fn, args)
    except Undecided:
        return "UNDECIDED", 0, 0
    except OutOfRange:
        return "ERR_RESULT_RANGE", 0, 0
    if not (EXP_MIN <= adjusted(d) <= EXP_MAX):
        return "ERR_RESULT_RANGE", 0, 0
    if fn in ("sqrt", "exp", "ln", "log10") and "/" not in args[0]:
        second = decimal_reference(fn, args[0])
        if second is not None and second != d:
            return f"DISAGREE:{text_of(d)}:{text_of(second)}", 0, 0
    return text_of(d), 0, hardness_of(v, d)


# --- argument generators ---------------------------------------------------------------


def rdigits(rng, n):
    if n <= 0:
        return "0"
    return str(rng.randint(1, 9)) + "".join(str(rng.randint(0, 9)) for _ in range(n - 1))


def rdec(rng, digits, exp10, negative=False):
    """A decimal text with `digits` significant digits and leading digit at 10^exp10."""
    m = rdigits(rng, digits)
    s = (m[0] + "." + m[1:]) if digits > 1 else m
    return ("-" if negative else "") + f"{s}e{exp10}"


def ndigits(rng):
    return rng.choice([1, 2, 3, 5, 8, 12, 16, 20, 25, 30, 34, 35, 40, rng.randint(1, 40)])


def as_text(value_mp, digits):
    return mp.nstr(value_mp, digits, strip_zeros=False, min_fixed=1, max_fixed=0).replace("e+", "e")


def near(rng, center_frac, digits, rel_exp):
    """center·(1 + δ) with |δ| ~ 10^rel_exp, written with enough digits."""
    mp.mp.dps = max(digits, -rel_exp) + 30
    c = mp.mpf(center_frac.numerator) / center_frac.denominator
    delta = mp.mpf(rng.choice([-1, 1]) * rng.randint(1, 999)) * mp.mpf(10) ** (rel_exp - 3)
    return as_text(c * (1 + delta), max(digits, -rel_exp + 4))


def constructed(rng, fn, inverse, ylo, yhi, midpoint=True, extra=None):
    """An argument rounded to D digits whose image sits next to a boundary:
    the inverse image of a 35-digit midpoint (or a 34-digit value)."""
    mp.mp.dps = 200
    e = rng.randint(ylo, yhi)
    c = rng.randint(10**33, 10**34 - 1)
    target = (mp.mpf(c) + (mp.mpf("0.5") if midpoint else 0)) * mp.mpf(10) ** (e - 33)
    if rng.random() < 0.5 and fn not in ("sqrt", "exp", "log10", "ln", "acos"):
        target = -target
    x = inverse(target)
    if x is None or not mp.isfinite(x) or x == 0:
        return None
    digits = rng.choice([rng.randint(36, 70), rng.randint(70, 120)]) if extra is None else extra
    return as_text(x, digits)


def reduction_hard(rng, exponent, digits):
    """A decimal of at most `digits` digits with its leading digit near
    10^exponent that lies close to a multiple of π/2: x = m·10^s with m/k a
    convergent of (π/2)·10^−s, so that |x − k·π/2| = 10^s·|m − k·(π/2)·10^−s|
    is about 10^s/k' (k' the next convergent's denominator) — the classic
    worst cases of argument reduction, at every size."""
    s = exponent - digits + 1
    mp.mp.dps = abs(s) + 3 * digits + 60
    c = mp.pi / 2 * mp.mpf(10) ** (-s)
    limit = 10**digits
    p0, q0, p1, q1 = 1, 0, int(mp.floor(c)), 1
    x = c - mp.floor(c)
    best = (p1, q1)
    for _ in range(400):
        if x == 0:
            break
        x = 1 / x
        a = int(mp.floor(x))
        x -= a
        p0, q0, p1, q1 = p1, q1, a * p1 + p0, a * q1 + q0
        if p1 >= limit:
            break
        best = (p1, q1)
    m, _ = best
    if m <= 0:
        return None
    return f"{m}e{s}"


def cases(fn, count, seed):
    rng = random.Random(f"{fn}:{seed}")
    out = []

    def add(kind, *args):
        out.append((kind, list(args)))

    pi_half = None
    while len(out) < count:
        r = rng.random()
        d = ndigits(rng)
        neg = rng.random() < 0.5
        if fn == "sqrt":
            if r < 0.45:
                add("random", rdec(rng, d, rng.randint(-4000, 4000)))
            elif r < 0.6:
                c = int(rdigits(rng, rng.randint(1, 30)))
                k = rng.randint(-60, 60)
                sq = Fraction(c * c) * Fraction(10) ** (2 * k)
                add("near-exact", near(rng, sq, 70, -rng.randint(30, 70)))
            elif r < 0.7:
                c = int(rdigits(rng, rng.randint(1, 36)))
                add("exact", f"{c * c}e{2 * rng.randint(-40, 40)}")
            elif r < 0.8:
                tie = int(rdigits(rng, 34)) * 10 + 5
                sq = tie * tie
                add("tie-square", f"{sq}e{2 * rng.randint(-30, 30)}")
                add("near-tie", f"{sq + rng.choice([-1, 1])}e{2 * rng.randint(-30, 30)}")
            elif r < 0.9:
                add("rational", f"{rng.randint(1, 10**rng.randint(1, 40))}/{rng.randint(1, 10**rng.randint(1, 40))}")
            else:
                a = constructed(rng, fn, lambda t: t * t, -50, 50, rng.random() < 0.7)
                if a:
                    add("hard", a)
        elif fn == "exp":
            if r < 0.35:
                add("random", rdec(rng, d, rng.randint(-3, 3), neg))
            elif r < 0.5:
                add("random-wide", rdec(rng, d, rng.randint(-60, 3), neg))
            elif r < 0.6:
                add("range", rdec(rng, d, 4, neg))
            elif r < 0.65:
                add("range-edge", near(rng, Fraction(rng.choice([11052, 11053, -11052, -11053, 11000, -11060])), 30, -rng.randint(3, 12)))
            elif r < 0.75:
                add("rational", f"{rng.randint(-10**12, 10**12)}/{rng.randint(1, 10**rng.randint(1, 12))}")
            else:
                a = constructed(rng, fn, lambda t: mp.log(t) if t > 0 else None, -300, 300, rng.random() < 0.7)
                if a:
                    add("hard", a)
        elif fn in ("ln", "log10"):
            base = mp.log if fn == "ln" else mp.log10
            inv = (lambda t: mp.exp(t)) if fn == "ln" else (lambda t: mp.power(10, t))
            if r < 0.4:
                add("random", rdec(rng, d, rng.randint(-4000, 4000)))
            elif r < 0.5:
                add("random-unit", rdec(rng, d, rng.randint(-2, 2)))
            elif r < 0.65:
                add("near-one", near(rng, Fraction(1), 40, -rng.randint(1, 80)))
            elif r < 0.72 and fn == "log10":
                add("near-power", near(rng, Fraction(10) ** rng.randint(-50, 50), 40, -rng.randint(10, 60)))
            elif r < 0.75:
                add("exact-power", f"1e{rng.randint(-300, 300)}")
            elif r < 0.85:
                add("rational", f"{rng.randint(1, 10**rng.randint(1, 30))}/{rng.randint(1, 10**rng.randint(1, 30))}")
            elif r < 0.88:
                add("domain", rdec(rng, d, rng.randint(-10, 10), True))
            else:
                a = constructed(rng, fn, lambda t: inv(t), -3, 3 if fn == "ln" else 2, rng.random() < 0.7)
                if a:
                    add("hard", a)
        elif fn in ("sin", "cos", "tan"):
            mp.mp.dps = 400
            if r < 0.35:
                add("random", rdec(rng, d, rng.randint(-3, 3), neg))
            elif r < 0.45:
                add("random-large", rdec(rng, d, rng.randint(3, 300), neg))
            elif r < 0.5:
                add("tiny", rdec(rng, d, rng.randint(-200, -4), neg))
            elif r < 0.7:
                k = rng.choice([rng.randint(1, 12), rng.randint(1, 10**6), rng.randint(1, 10**20)])
                v = mp.mpf(k) * mp.pi / 2
                digits = rng.randint(3, 60) + len(str(k))
                add("near-half-pi", as_text(-v if neg else v, digits))
            elif r < 0.75:
                add("huge", rdec(rng, d, rng.randint(300, 4800), neg))
            elif r < 0.78:
                a = reduction_hard(rng, rng.randint(20, 4800), rng.randint(1, 40))
                if a:
                    add("reduction-hard", ("-" + a) if neg else a)
            elif r < 0.82:
                add("rational", f"{rng.randint(-10**15, 10**15)}/{rng.randint(1, 10**rng.randint(1, 15))}")
            else:
                inv = {
                    "sin": lambda t: (mp.asin(t) + 2 * mp.pi * rng.randint(-3, 3)) if abs(t) <= 1 else None,
                    "cos": lambda t: (mp.acos(t) + 2 * mp.pi * rng.randint(-3, 3)) if abs(t) <= 1 else None,
                    "tan": lambda t: mp.atan(t) + mp.pi * rng.randint(-3, 3),
                }[fn]
                a = constructed(rng, fn, inv, -6, 0 if fn != "tan" else 6, rng.random() < 0.7)
                if a:
                    add("hard", a)
        elif fn in ("asin", "acos"):
            if r < 0.4:
                add("random", rdec(rng, d, rng.randint(-3, -1), neg))
            elif r < 0.5:
                add("tiny", rdec(rng, d, rng.randint(-300, -4), neg))
            elif r < 0.65:
                one = Fraction(-1 if neg else 1)
                add("near-one", near(rng, one, 40, -rng.randint(1, 80)))
            elif r < 0.68:
                add("edge", "-1" if neg else "1")
            elif r < 0.72:
                add("domain", rdec(rng, d, rng.randint(0, 5), neg))
            elif r < 0.8:
                q = rng.randint(1, 10**rng.randint(1, 20))
                add("rational", f"{rng.randint(-q, q)}/{q}")
            else:
                inv = mp.sin if fn == "asin" else mp.cos
                lim = (lambda t: inv(t) if (fn == "asin" and abs(t) <= mp.pi / 2) or (fn == "acos" and 0 <= t <= mp.pi) else None)
                a = constructed(rng, fn, lim, -5, 0, rng.random() < 0.7)
                if a:
                    add("hard", a)
        elif fn == "atan":
            if r < 0.4:
                add("random", rdec(rng, d, rng.randint(-3, 3), neg))
            elif r < 0.55:
                add("random-wide", rdec(rng, d, rng.randint(-4000, 4000), neg))
            elif r < 0.65:
                add("near-one", near(rng, Fraction(-1 if neg else 1), 40, -rng.randint(1, 60)))
            elif r < 0.75:
                add("rational", f"{rng.randint(-10**20, 10**20)}/{rng.randint(1, 10**rng.randint(1, 20))}")
            else:
                a = constructed(rng, fn, lambda t: mp.tan(t) if abs(t) < mp.pi / 2 else None, -6, 0, rng.random() < 0.7)
                if a:
                    add("hard", a)
        elif fn == "pow":
            ys = ["0.5", "1/3", "2/3", "-0.5", "1.5", "0.25", "2.75", "-1.25", "1/7", "-3/5", "0.37", "1e-20", "123.456"]
            if r < 0.35:
                add("random", rdec(rng, d, rng.randint(-50, 50)), rng.choice(ys + [rdec(rng, rng.randint(1, 12), rng.randint(-5, 1), rng.random() < 0.3)]))
            elif r < 0.45:
                add("random-wide", rdec(rng, d, rng.randint(-300, 300)), rdec(rng, rng.randint(1, 20), rng.randint(-5, 2), rng.random() < 0.5))
            elif r < 0.55:
                b = rng.choice([2, 3, 4, 5, 7, 12])
                a = rng.choice([1, -1, 2, 3, -5, 7])
                c = Fraction(rng.randint(1, 10**8), rng.randint(1, 10**6))
                if math.gcd(a, b) != 1:
                    a = 1
                add("exact", f"{(c**b).numerator}/{(c**b).denominator}", f"{a}/{b}")
            elif r < 0.62:
                b = rng.choice([2, 3, 5])
                c = rng.randint(2, 10**6)
                add("near-exact", near(rng, Fraction(c**b), 40, -rng.randint(10, 50)), f"1/{b}")
            elif r < 0.66:
                add("range", rdec(rng, d, rng.randint(100, 300)), rdec(rng, rng.randint(1, 6), rng.randint(1, 3), rng.random() < 0.5))
            elif r < 0.7:
                add("domain", rdec(rng, d, rng.randint(-5, 5), True), rng.choice(ys))
            elif r < 0.72:
                add("zero", "0", rng.choice(ys))
            elif r < 0.75:
                add("integer", rdec(rng, rng.randint(1, 8), rng.randint(-5, 5), neg), str(rng.randint(-30, 30)))
            elif r < 0.8:
                add("rational", f"{rng.randint(1, 10**15)}/{rng.randint(1, 10**15)}", f"{rng.randint(-10**6, 10**6)}/{rng.randint(2, 10**6)}")
            else:
                y = rng.choice(["0.5", "1/3", "0.37", "-0.25", "1.5", "2.75"])
                yf = frac_of(y)
                a = constructed(rng, fn, lambda t: mp.power(t, 1 / (mp.mpf(yf.numerator) / yf.denominator)) if t > 0 else None, -20, 20, rng.random() < 0.7)
                if a:
                    add("hard", a, y)
    return out[:count]


# --- search for naturally hard short arguments ------------------------------------------


def search_chunk(job):
    fn, seed, count = job
    rng = random.Random(f"search:{fn}:{seed}")
    best = []
    mp.mp.dps = 70
    for _ in range(count):
        digits = rng.randint(4, 12)
        if fn in ("asin", "acos"):
            a = rdec(rng, digits, rng.randint(-3, -1), rng.random() < 0.5)
        elif fn == "exp":
            a = rdec(rng, digits, rng.randint(-2, 2), rng.random() < 0.5)
        elif fn in ("sin", "cos", "tan", "atan"):
            a = rdec(rng, digits, rng.randint(-2, 2), rng.random() < 0.5)
        else:
            a = rdec(rng, digits, rng.randint(-5, 5))
        args = [a, rng.choice(["0.37", "1/3", "1.5"])] if fn == "pow" else [a]
        try:
            v = mpf_fraction(mp_eval(fn, args, 70))
        except Exception:
            continue
        if v == 0:
            continue
        dv = rn34_fraction(v)
        h = hardness_of(v, dv)
        if h >= 6:
            best.append((h, args))
    return best


# --- RN34 and text against decimal ------------------------------------------------------


def rn34_cases(count, seed):
    rng = random.Random(f"rn34:{seed}")
    out = []
    while len(out) < count:
        r = rng.random()
        if r < 0.3:
            n = rng.randint(-10**rng.randint(1, 80), 10**rng.randint(1, 80))
            d = rng.randint(1, 10**rng.randint(1, 80))
        elif r < 0.4:
            n = rng.randint(-2**rng.randint(1, 16000), 2**rng.randint(1, 16000))
            d = rng.randint(1, 2**rng.randint(1, 16000))
        elif r < 0.55:
            c = int(rdigits(rng, 35))
            c = c - c % 10 + 5
            k = rng.randint(-60, 60)
            q = Fraction(c) * Fraction(10) ** k
            n, d = q.numerator, q.denominator
            if rng.random() < 0.5:
                n = -n
        elif r < 0.65:
            c = int("9" * rng.randint(34, 40) + str(rng.randint(5, 9)))
            q = Fraction(c) * Fraction(10) ** rng.randint(-50, 50)
            n, d = q.numerator, q.denominator
        elif r < 0.75:
            c = int(rdigits(rng, rng.choice([33, 34, 35, 36])))
            q = Fraction(c) * Fraction(10) ** rng.randint(-45, 10)
            n, d = q.numerator, q.denominator
        elif r < 0.85:
            c = int(rdigits(rng, rng.randint(1, 34)))
            q = Fraction(c) * Fraction(10) ** rng.randint(-12, 3)
            n, d = q.numerator, q.denominator
        else:
            c = int(rdigits(rng, rng.randint(1, 40)))
            e = rng.choice([-4932, -4900, -1000, 1000, 4900, 4931])
            q = Fraction(c) * Fraction(10) ** e
            n, d = q.numerator, q.denominator
        if max(abs(n), d).bit_length() > 16384:
            continue
        expected = text_of(rn34_fraction(Fraction(n, d)))
        out.append(f"rn34\t{n}/{d}\t{expected}\t0\trn34\t0")
    return out


# --- main ---------------------------------------------------------------------------------


def ref_job(item):
    fn, (kind, args) = item
    try:
        text, exact, hard = reference(fn, args)
    except Exception as error:
        text, exact, hard = f"DISAGREE:oracle failed: {error!r}", 0, 0
    return f"{fn}\t{' '.join(args)}\t{text}\t{exact}\t{kind}\t{hard}"


def constants():
    """`crates/engine/src/real/consts/limbs.rs`: floor(C · 2^(64·n − 8))
    of π, ln 2 and ln 10 as 64-bit limbs, most significant first, with
    n = 1 300 (83 192 bits: more than any precision the engine asks for)."""
    n = 1300
    mp.mp.dps = 26000
    print("//! `floor(C · 2^(64·1300 − 8))` of π, ln 2 and ln 10, as 64-bit limbs, most")
    print("//! significant first: the output of `oracle/real_sweep.py constants` (mpmath")
    print("//! at 26 000 digits). `tests/properties.rs` recomputes every limb by the")
    print("//! series of `consts.rs`.")
    print()
    print("/// The limbs stored of each constant.")
    print(f"pub const LIMBS: usize = {n};")
    for name, v in (("PI", mp.pi), ("LN2", mp.log(2)), ("LN10", mp.log(10))):
        shift = 64 * n - 8
        t = int(mp.floor(v * mp.mpf(2) ** shift))
        limbs = [(t >> (64 * (n - 1 - i))) & ((1 << 64) - 1) for i in range(n)]
        print()
        print(f"pub const {name}: [u64; LIMBS] = [")
        for i in range(0, n, 4):
            print("    " + ", ".join(f"0x{l:016x}" for l in limbs[i : i + 4]) + ",")
        print("];")


def table(paths, rows=300):
    """A compact table from sweep files: the hardest decided cases, every
    kind, every error and exact case, chosen by a fixed rule (no randomness
    beyond the sweep's own); only three with an argument so tiny, or so long,
    that a debug build is slow."""
    lines = []
    for path in paths:
        with open(path) as f:
            lines += [l.rstrip("\n") for l in f if l.strip()]

    def fields(l):
        return l.split("\t")

    def tiny(l):
        args = fields(l)[1]
        if len(args) > 400:
            return True
        return any(("e-" in a and int(a.split("e-")[1]) > 1000) for a in args.split(" "))

    chosen = []
    seen = set()

    def take(candidates, n):
        for l in candidates[:n]:
            if l not in seen:
                seen.add(l)
                chosen.append(l)

    decided = [l for l in lines if not fields(l)[2].startswith(("ERR", "UNDECIDED", "DISAGREE"))]
    hard = sorted(decided, key=lambda l: -int(fields(l)[5]))
    take([l for l in hard if not tiny(l)], 80)
    take([l for l in hard if tiny(l)], 3)
    kinds = sorted({fields(l)[4] for l in lines})
    for kind in kinds:
        take([l for l in lines if fields(l)[4] == kind and not tiny(l)][::97], 15)
    for code in sorted({fields(l)[2] for l in lines if fields(l)[2].startswith("ERR")}):
        take([l for l in lines if fields(l)[2] == code][::53], 10)
    take([l for l in lines if fields(l)[3] == "1"][::41], 25)
    take([l for l in decided if not tiny(l)][::211], rows - len(chosen))
    return chosen[:rows]


def best_convergent(v, maxbits):
    """The last continued-fraction convergent of v whose numerator and
    denominator both have at most maxbits bits."""
    h0, h1, k0, k1 = 0, 1, 1, 0
    x = v
    best = None
    for _ in range(200000):
        a = int(mp.floor(x))
        h0, h1 = h1, a * h1 + h0
        k0, k1 = k1, a * k1 + k0
        if max(abs(h1).bit_length(), k1.bit_length()) > maxbits:
            break
        best = Fraction(h1, k1)
        fraction = x - a
        if fraction == 0:
            break
        x = 1 / fraction
    return best


def maxhard_cases(seed, maxbits, per_function):
    """The independent review's hardest legal arguments: for a random
    34-digit midpoint m, the best convergent within maxbits of f^-1(m), so
    that f(x) lies within about 2^(-2·maxbits) of a rounding boundary."""
    rng = random.Random(seed)

    def midpoint(e):
        c = rng.randrange(10**33, 10**34)
        return (Fraction(c) + Fraction(1, 2)) * Fraction(10) ** (e - 33)

    mp.mp.dps = int(maxbits * 0.30103 * 2.2) + 200
    out = []
    for fn in ["exp", "ln", "log10", "sin", "cos", "tan", "asin", "acos", "atan", "pow"]:
        for _ in range(per_function):
            y = None
            if fn == "exp":
                m = midpoint(rng.randint(-5, 5)); v = mp.log(mp.mpf(m.numerator) / m.denominator)
            elif fn == "ln":
                m = midpoint(rng.randint(-1, 0)); v = mp.exp(mp.mpf(m.numerator) / m.denominator)
            elif fn == "log10":
                m = midpoint(rng.randint(-1, 0)); v = mp.power(10, mp.mpf(m.numerator) / m.denominator)
            elif fn in ("sin", "cos"):
                m = midpoint(rng.randint(-3, -1)); mm = mp.mpf(m.numerator) / m.denominator
                v = mp.asin(mm) if fn == "sin" else mp.acos(mm)
            elif fn == "tan":
                m = midpoint(rng.randint(-3, 3)); v = mp.atan(mp.mpf(m.numerator) / m.denominator)
            elif fn == "atan":
                m = midpoint(rng.randint(-3, -1)); v = mp.tan(mp.mpf(m.numerator) / m.denominator)
            elif fn == "asin":
                m = midpoint(rng.randint(-3, -1)); v = mp.sin(mp.mpf(m.numerator) / m.denominator)
            elif fn == "acos":
                m = midpoint(rng.randint(-3, -1)); v = mp.cos(mp.mpf(m.numerator) / m.denominator)
            else:
                m = midpoint(rng.randint(-3, 3)); y = "1/3"
                v = mp.power(mp.mpf(m.numerator) / m.denominator, 3)
            x = best_convergent(v, maxbits)
            args = [f"{x.numerator}/{x.denominator}"] + ([y] if y else [])
            out.append((fn, ("maxhard", args)))
    return out


def extreme_cases(seed, count, low_bits, high_bits):
    """Hard cases at extreme magnitudes, which reach the correction steps of
    `ln` and `atan` (above 640 bits) with arguments or results far from 1:
    for a 34-digit midpoint m of large magnitude, the best convergent below
    B bits (B random in [low_bits, high_bits]) of the inverse function at m,
    so that the value lies about 2^-2B from a rounding boundary."""
    rng = random.Random(f"extreme:{seed}")

    def midpoint(e):
        c = rng.randrange(10**33, 10**34)
        return (Fraction(c) + Fraction(1, 2)) * Fraction(10) ** (e - 33)

    def mpq(q):
        return mp.mpf(q.numerator) / q.denominator

    out = []
    for fn in ["ln", "log10", "pow", "exp", "atan", "asin", "acos"]:
        for _ in range(count):
            bits = rng.randint(low_bits, high_bits)
            mp.mp.dps = int(bits * 0.30103 * 2.2) + 5200
            sign = rng.choice([-1, 1])
            y = None
            if fn == "ln":
                m = midpoint(rng.randint(0, 3)) * sign
                if abs(m) > (high_bits and 9000):
                    m = m / 10
                v = mp.exp(mpq(m))
            elif fn == "log10":
                m = midpoint(rng.randint(0, 3)) * sign
                if abs(m) > 4700:
                    m = m / 10
                v = mp.power(10, mpq(m))
            elif fn == "pow":
                y = rng.choice(["37/100", "-37/100", "1/3", "5/7"])
                yf = Fraction(y)
                m = midpoint(rng.randint(100, 1700) * sign)
                v = mp.power(mpq(m), 1 / mpq(yf))
            elif fn == "exp":
                m = midpoint(rng.randint(-4790, 4790))
                v = mp.log(mpq(m))
            elif fn in ("atan", "asin"):
                m = midpoint(rng.randint(-4790, -3)) * sign
                v = mp.tan(mpq(m)) if fn == "atan" else mp.sin(mpq(m))
            else:
                m = midpoint(rng.randint(-2390, -3))
                v = mp.cos(mpq(m))
            if fn in ("atan", "asin") and rng.random() < 0.5:
                # The argument itself a 35-digit midpoint of tiny magnitude:
                # the value is x(1 ∓ x²/3), next to that midpoint.
                x = midpoint(rng.randint(-4790, -300)) * sign
            elif fn == "atan" and rng.random() < 0.5:
                # A huge argument: atan x = ±π/2 − 1/x.
                x = 1 / midpoint(rng.randint(-4790, -300)) * sign
            else:
                # The convergent must hold the magnitude as well as B bits
                # of closeness: tiny or huge values need that many more.
                magnitude = abs(int(mp.floor(mp.log(abs(v), 2)))) if v != 0 else 0
                if fn == "acos":
                    magnitude = 2 * abs(int(mp.floor(mp.log(abs(1 - v), 2))))
                x = best_convergent(v, min(16383, bits + magnitude))
            if x is None or x == 0:
                continue
            args = [f"{x.numerator}/{x.denominator}"] + ([y] if y else [])
            out.append((fn, ("extreme", args)))
    return out


def main():
    command = sys.argv[1]
    sys.set_int_max_str_digits(0)
    if command == "constants":
        constants()
        return
    if command == "table":
        print("\n".join(table(sys.argv[3:])))
        return
    if command == "rn34":
        count, seed, path = int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
        with open(path, "w") as f:
            f.write("\n".join(rn34_cases(count, seed)) + "\n")
        return
    fn, count, seed, path = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    with multiprocessing.Pool(worker_count()) as pool:
        if command == "sweep":
            items = [(fn, c) for c in cases(fn, count, seed)]
            lines = pool.map(ref_job, items, chunksize=64)
        elif command == "extreme":
            items = extreme_cases(seed, count, 300, 3000)
            lines = pool.map(ref_job, items, chunksize=1)
        elif command == "extreme-deep":
            items = extreme_cases(seed, count, 3000, 16383)
            lines = pool.map(ref_job, items, chunksize=1)
        elif command == "maxhard":
            items = maxhard_cases(seed, count, 2)
            lines = pool.map(ref_job, items, chunksize=1)
        elif command == "search":
            chunk = 2000
            jobs = [(fn, f"{seed}:{i}", chunk) for i in range(count // chunk)]
            found = [b for part in pool.map(search_chunk, jobs) for b in part]
            found.sort(key=lambda b: -b[0])
            items = [(fn, ("search", args)) for _, args in found[:2000]]
            lines = pool.map(ref_job, items, chunksize=8)
        else:
            raise SystemExit(f"unknown command {command}")
    with open(path, "w") as f:
        f.write("\n".join(lines) + "\n")
    bad = [l for l in lines if "\tUNDECIDED\t" in l or "\tDISAGREE" in l]
    print(f"{fn}: {len(lines)} cases, {len(bad)} undecided or disagreeing", file=sys.stderr)
    for l in bad[:10]:
        print("  ", l, file=sys.stderr)


if __name__ == "__main__":
    main()
