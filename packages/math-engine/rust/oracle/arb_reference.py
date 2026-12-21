"""A second, rigorous reference for the statistics: Arb (FLINT), through
python-flint, against the references of `stats_sweep.py` (mpmath).

    uv run --with python-flint python oracle/arb_reference.py check <dir> <out-dir>

reads every `<dir>/<function>.tsv` that `stats_sweep.py sweep` wrote and, for
each line:

- a decided value (not an error code, not an exact case): checks it with
  Arb. A distribution function is decided as the engine decides it: an Arb
  enclosure of the value (`arb.beta_lower`, regularized, for Student's t;
  `arb.erfc` for the normal distribution), at 160 bits doubled to 16 384,
  whose two ends round alike to 34 digits; it agrees or the references
  DISAGREE. A quantile is checked as `quantile.rs` decides it: the Arb
  enclosures of the distribution at the two rounding boundaries around the
  34-digit value lie strictly on either side of the exact probability.
- `UNDECIDED` (mpmath did not decide within its time limit): decided by Arb
  where it can (a quantile from a 40-digit binary64-free start: the mpmath
  candidate is not there, so the value is found by bisection on Arb
  enclosures and then bracketed), and written to `<out-dir>/<function>.tsv`
  in the same format, so that the engine's sweep compares them too.
- an exact case (`exact` 1) or an error code: left to `stats_sweep.py`,
  which proves those with fractions or from the domain.

Every Arb result is an enclosure (FLINT's ball arithmetic): nothing here is
accepted from a heuristic. A case that Arb cannot decide within 16 384 bits,
or within the time limit, is counted as `arb-undecided`, never as a value.
(The limit is checked between FLINT calls, which it cannot interrupt; one
call at a very large ν can take many minutes, which is why ν above `MAX_NU`
is left to mpmath.) `ARB_JOBS` sets the processes (default 8).

It prints, per function, the counts: `agree`, `DISAGREE`, `arb-undecided`,
`decided-by-arb` (mpmath undecided, Arb decided), `arb-skipped` (ν above
`MAX_NU`, 10^6, where Arb's series take minutes; mpmath alone checks those)
and `left` (exact cases and errors); a DISAGREE line is printed in full.
Exit status 1 when any reference disagrees.
"""

import math
import multiprocessing
import os
import signal
import sys
from decimal import Decimal, localcontext
from fractions import Fraction

from flint import arb, ctx, fmpq

sys.set_int_max_str_digits(0)

PRECISIONS = (160, 320, 640, 1280, 4096, 16384)
TIME_LIMIT = 30
# Beyond this ν, Arb's incomplete beta function sums series whose length
# grows with ν (minutes at ν = 10^50, and a call the time limit cannot
# interrupt), where the engine's method B does not: the second reference
# covers ν up to here, mpmath the whole range.
MAX_NU = 10**6
FUNCTIONS = (
    "normal_cdf",
    "student_t_cdf",
    "normal_quantile",
    "student_t_quantile",
    "coverage_factor",
    "student_t_inverse_2t",
)


class TimeLimit(Exception):
    pass


def _alarm(*_):
    raise TimeLimit()


def frac(text):
    if "/" in text:
        n, d = text.split("/")
        return Fraction(int(n), int(d))
    return Fraction(Decimal(text))


def q(r):
    return fmpq(r.numerator, r.denominator)


def exact_of(x):
    m, e = x.man_exp()
    m, e = int(m), int(e)
    return Fraction(m * 2**e) if e >= 0 else Fraction(m, 2 ** (-e))


def rn34(fr):
    """RN34 of a non-zero rational, as (sign, coefficient, exponent)."""
    s = -1 if fr < 0 else 1
    fr = abs(fr)
    k = 33 - int(math.floor(math.log10(fr.numerator) - math.log10(fr.denominator)))
    while fr * Fraction(10) ** k >= 10**34:
        k -= 1
    while fr * Fraction(10) ** k < 10**33:
        k += 1
    v = fr * Fraction(10) ** k
    n = v.numerator // v.denominator
    r = v - n
    if r > Fraction(1, 2) or (r == Fraction(1, 2) and n % 2 == 1):
        n += 1
    if n == 10**34:
        n, k = 10**33, k - 1
    return s, n, -k


def text(sign, coef, exp):
    """The engine's text of `sign·coef·10^exp` (SPEC 2.3), under a context of
    more than 34 digits (the default context's 28 would round it again)."""
    with localcontext() as context:
        context.prec = 60
        context.Emax = 999999999
        context.Emin = -999999999
        d = Decimal(sign * coef).scaleb(exp).normalize()
        if d == d.to_integral_value() and len(str(abs(int(d)))) <= 34:
            d = d.quantize(Decimal(1))
        return str(d)


def decide(evaluate):
    """RN34 of a value whose Arb enclosure `evaluate()` gives, both ends
    agreeing; None if no precision decides it."""
    for prec in PRECISIONS:
        ctx.prec = prec
        v = evaluate()
        if not v.is_finite():
            continue
        lo, hi = exact_of(v.lower()), exact_of(v.upper())
        if lo == 0 or hi == 0 or (lo < 0) != (hi < 0):
            continue
        a, b = rn34(lo), rn34(hi)
        if a == b:
            return a
    return None


# --- the distributions, as Arb enclosures --------------------------------------------


def upper_tail(t, nu):
    """P(T > t) for t > 0 (nu None: normal); below t = 1 as ½ − P(0 < T <= t),
    where the tail is above 0.15 and the subtraction loses nothing, and
    where the tail's own x = ν/(ν + t²) is within 10^−846 of 1 at t =
    10^−423 (Arb's series take minutes there). Above 1 the tail is taken
    itself: there it can be tiny, and ½ − P(0 < T <= t) would cancel."""
    if nu is None:
        return (arb(q(t)) / arb(2).sqrt()).erfc() / 2
    if t < 1:
        return arb(fmpq(1, 2)) - central(t, nu)
    x = q(nu) / (q(nu) + q(t * t))
    return arb(x).beta_lower(arb(q(nu / 2)), arb(fmpq(1, 2)), regularized=True) / 2


def central(t, nu):
    """P(0 < T <= t) for t > 0, from the side that has no cancellation near
    t = 0: ½ erf(t/√2), or ½ I_y(½, ν/2) with y = t²/(ν + t²) (where the
    tail's I_x(ν/2, ½) would have x within 10^−700 of 1 at t = 10^−350)."""
    if nu is None:
        return (arb(q(t)) / arb(2).sqrt()).erf() / 2
    y = q(t * t) / (q(nu) + q(t * t))
    return arb(y).beta_lower(arb(fmpq(1, 2)), arb(q(nu / 2)), regularized=True) / 2


def cdf(t, nu):
    if t == 0:
        return arb(fmpq(1, 2))
    if abs(t) < 1:
        h = central(abs(t), nu)
        return arb(fmpq(1, 2)) + h if t > 0 else arb(fmpq(1, 2)) - h
    tail = upper_tail(abs(t), nu)
    return 1 - tail if t > 0 else tail


def boundaries(coef, exp):
    """The rounding boundaries around the positive 34-digit `coef·10^exp`."""
    lo = Fraction(2 * coef - 1, 2) * Fraction(10) ** exp
    if coef == 10**33:
        lo = Fraction(20 * coef - 1, 20) * Fraction(10) ** exp
    hi = Fraction(2 * coef + 1, 2) * Fraction(10) ** exp
    return lo, hi


def bracket(tail_at, alpha, coef, exp):
    """True when the decreasing `tail_at` is above `alpha` at the lower
    boundary and below it at the upper one (the quantile rounds to the
    candidate); False when it is certainly not; None if undecided."""
    lo, hi = boundaries(coef, exp)
    a = q(alpha)
    for prec in PRECISIONS:
        ctx.prec = prec
        x, y = tail_at(lo), tail_at(hi)
        if x > a and y < a:
            return True
        if x < a or y > a:
            return False
    return None


def tail_problem(fn, args):
    """The quantile as `tail(t*) = alpha`, t* > 0: (nu, alpha, sign)."""
    if fn == "normal_quantile":
        p, nu = frac(args[0]), None
    elif fn == "student_t_quantile":
        p = frac(args[0])
        nu = None if args[1] == "inf" else frac(args[1])
    elif fn == "coverage_factor":
        p = frac(args[0])
        nu = None if args[1] == "inf" else frac(args[1])
        return nu, (1 - p) / 2, 1
    else:  # student_t_inverse_2t: ν truncated, as TINV
        a = frac(args[0])
        nu = Fraction(math.floor(frac(args[1])))
        return nu, a / 2, 1
    if p > Fraction(1, 2):
        return nu, 1 - p, 1
    return nu, p, -1


def solve(nu, alpha):
    """The quantile t* > 0 with tail(t*) = alpha, as RN34 (coef, exp), by
    bisection on Arb enclosures in ln t, then bracketing; None if undecided."""
    ctx.prec = 200
    lo, hi = Fraction(1, 10**6), Fraction(10**6)
    while upper_tail(lo, nu) < q(alpha):
        lo /= 10**6
        if lo < Fraction(1, 10**4800):
            return None
    while upper_tail(hi, nu) > q(alpha):
        hi *= 10**6
        if hi > 10**4800:
            return None
    for _ in range(400):
        mid = Fraction(math.sqrt(lo * hi)) if hi / lo > 4 else (lo + hi) / 2
        if mid <= lo or mid >= hi:
            mid = (lo + hi) / 2
        v = upper_tail(mid, nu)
        if v > q(alpha):
            lo = mid
        elif v < q(alpha):
            hi = mid
        else:
            break
        if (hi - lo) / hi < Fraction(1, 10**40):
            break
    _, coef, exp = rn34((lo + hi) / 2)
    for _ in range(4):
        verdict = bracket(lambda t: upper_tail(t, nu), alpha, coef, exp)
        if verdict:
            return coef, exp
        if verdict is None:
            return None
        lo_b, hi_b = boundaries(coef, exp)
        ctx.prec = 640
        if upper_tail(lo_b, nu) < q(alpha):
            coef -= 1
        else:
            coef += 1
    return None


def check_line(line):
    fields = line.rstrip("\n").split("\t")
    fn, args, expected, exact = fields[0], fields[1].split(" "), fields[2], fields[3]
    signal.signal(signal.SIGALRM, _alarm)
    signal.alarm(TIME_LIMIT)
    try:
        if expected.startswith("ERR") or exact == "1":
            return "left", None
        nu_text = args[1] if len(args) > 1 else "inf"
        if fn != "normal_cdf" and fn != "normal_quantile" and nu_text != "inf" and frac(nu_text) > MAX_NU:
            return "arb-skipped", None
        if fn in ("normal_cdf", "student_t_cdf"):
            t = frac(args[0])
            nu = None if fn == "normal_cdf" or args[1] == "inf" else frac(args[1])
            decided = decide(lambda: cdf(t, nu))
            if decided is None:
                return "arb-undecided", None
            got = text(*decided)
            if expected == "UNDECIDED":
                return "decided-by-arb", "\t".join([fn, fields[1], got, "0", fields[4] + "+arb", fields[5]])
            return ("agree", None) if Decimal(got) == Decimal(expected) else ("DISAGREE", f"{line.strip()}\tarb={got}")
        nu, alpha, sign = tail_problem(fn, args)
        if expected == "UNDECIDED":
            solved = solve(nu, alpha)
            if solved is None:
                return "arb-undecided", None
            got = text(sign, *solved)
            return "decided-by-arb", "\t".join([fn, fields[1], got, "0", fields[4] + "+arb", fields[5]])
        value = Fraction(Decimal(expected))
        if value == 0:
            return "left", None
        if (value < 0) != (sign < 0):
            return "DISAGREE", f"{line.strip()}\tarb=sign"
        _, coef, exp = rn34(abs(value))
        verdict = bracket(lambda t: upper_tail(t, nu), alpha, coef, exp)
        if verdict is None:
            return "arb-undecided", None
        return ("agree", None) if verdict else ("DISAGREE", f"{line.strip()}\tarb=not-bracketed")
    except TimeLimit:
        return "arb-undecided", None
    finally:
        signal.alarm(0)


def main():
    if len(sys.argv) != 4 or sys.argv[1] != "check":
        raise SystemExit(__doc__)
    source, out = sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True)
    failed = False
    for fn in FUNCTIONS:
        path = os.path.join(source, f"{fn}.tsv")
        if not os.path.exists(path):
            continue
        with open(path) as f:
            lines = [l for l in f if l.strip()]
        with multiprocessing.Pool(min(int(os.environ.get("ARB_JOBS", "8")), os.cpu_count() or 1)) as pool:
            results = pool.map(check_line, lines, chunksize=64)
        counts = {}
        decided = []
        for (kind, extra) in results:
            counts[kind] = counts.get(kind, 0) + 1
            if kind == "decided-by-arb":
                decided.append(extra)
            if kind == "DISAGREE":
                failed = True
                print("DISAGREE", extra)
        with open(os.path.join(out, f"{fn}.tsv"), "w") as f:
            f.write("".join(l + "\n" for l in decided))
        summary = " ".join(f"{k}={counts.get(k, 0)}" for k in ("agree", "DISAGREE", "arb-undecided", "decided-by-arb", "arb-skipped", "left"))
        print(f"{fn}: {len(lines)} cases: {summary}", flush=True)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
