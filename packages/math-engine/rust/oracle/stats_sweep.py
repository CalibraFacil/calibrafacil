"""Reference values for `stats`: RN34 of the normal and Student's t
distribution functions and quantiles at exact arguments.

Run with mpmath, which is not installed system-wide:

    uv run --with mpmath python oracle/stats_sweep.py sweep student_t_cdf 100000 1 /path/student_t_cdf.tsv
    uv run --with mpmath python oracle/stats_sweep.py table $DIR/student_t_cdf.tsv ... > crates/engine/src/stats/tables/student_t_cdf.tsv
    uv run --with mpmath python oracle/stats_sweep.py g2          # GUM Table G.2, printed

Each output line is `function <TAB> arguments <TAB> expected <TAB> exact <TAB>
kind <TAB> hardness`, as in `real_sweep.py`: the arguments as decimal text or
`n/d` separated by a space (degrees of freedom `inf` for the normal
distribution), the expected text or an error code, 1 when the value is the
mathematical value itself (a decimal of at most 34 digits, proved exactly),
the generator, and the digits after the 34th that sit next to a rounding
boundary.

# The references

- **Distribution functions**: `Q(t) = ½ I_x(ν/2, ½)` by `mpmath.betainc` with
  `x = ν/(ν + t²)` (always this direction: it has no cancellation in any
  tail), `H(t) = ½ I_y(½, ν/2)` where `x > ½`, `Φ` by `mpmath.ncdf` and
  `erf`. Accepted as in `real_sweep.py`: two evaluations, at `d` and `2d +
  20` digits, round alike, lie on the same side of the rounded value, and
  the finer one is farther from every rounding boundary than twice their
  difference; otherwise `d` doubles, up to 6000 digits.
- **Quantiles**: mpmath's inverse functions are not used. The quantile is
  found by a safeguarded Newton iteration on `ln G(t) = ln γ` in `ln t` at
  `d` digits (`G` the tail `Q`, or the central part `H` when `γ > ¼` is
  the tail's complement); its RN34 candidate `c` is then accepted only by a
  bracket test at `2d + 20` digits: `G` at the two rounding boundaries
  around `c` must lie strictly on opposite sides of the exact probability,
  each by more than twice the difference between its values at `d` and at
  `2d + 20` digits. Otherwise `d` doubles.
- **Exact cases** with fractions: `t = 0`, `p = ½`, `ν = 1` at `t = ±1`, and
  an even integer `ν` with `ν + t²` a rational square (the finite form of the
  distribution function), which also decides a quantile on a boundary.
"""

import math
import multiprocessing
import random
import signal
import sys
import time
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
MAX_DPS = 6000
FUNCTIONS = [
    "normal_cdf",
    "student_t_cdf",
    "normal_quantile",
    "student_t_quantile",
    "coverage_factor",
    "student_t_inverse_2t",
]


class Undecided(Exception):
    pass


class OutOfRange(Exception):
    pass


# --- exact helpers ----------------------------------------------------------------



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


def nu_of(text):
    return None if text == "inf" else frac_of(text)


def rn34(q):
    if q == 0:
        return Decimal(0)
    return CTX.divide(Decimal(q.numerator), Decimal(q.denominator))


def text_of(d):
    # SPEC 2.3: to-scientific-string, but an integer of at most 34 digits in full.
    d = d.normalize(CTX)
    if d.as_tuple().exponent > 0 and d.adjusted() < 34:
        d = d.quantize(Decimal(1), context=CTX)
    return str(d)


def neighbours(d):
    up = CTX.next_plus(d)
    down = CTX.next_minus(d)
    fd = Fraction(d)
    return (Fraction(down) + fd) / 2, (fd + Fraction(up)) / 2


def hardness_of(value, d):
    fd = Fraction(d)
    lo, hi = neighbours(d)
    ulp = hi - lo
    dist = min(abs(value - lo), abs(hi - value), abs(value - fd))
    if dist == 0:
        return 99
    ratio = ulp / dist
    return max(0, len(str(ratio.numerator // ratio.denominator)) - 1)


def isqrt_exact(n):
    if n < 0:
        return None
    r = math.isqrt(n)
    return r if r * r == n else None


def exact_h(nu, t):
    """H(t) = P(0 < T <= t) exactly for even integer nu when nu + t^2 is a
    rational square, else None (t > 0 a Fraction)."""
    if nu is None or nu.denominator != 1 or nu.numerator % 2 or nu.numerator > 8192:
        return None
    m = nu.numerator // 2
    n = nu.numerator * t.denominator**2 + t.numerator**2
    s = isqrt_exact(n)
    if s is None:
        return None
    if m * (2 * s.bit_length() + 2) > 16384:
        return None
    z = Fraction(nu.numerator * t.denominator**2, s * s)
    c = Fraction(1)
    total = Fraction(0)
    zk = Fraction(1)
    for k in range(m):
        total += c * zk
        zk *= z
        c = c * Fraction(2 * k + 1, 2 * k + 2)
    return Fraction(t.numerator, 2 * s) * total


# --- mpmath -------------------------------------------------------------------------


def mpf_of(q):
    return mp.mpf(q.numerator) / q.denominator


def mpf_fraction(v):
    sign, man, exp, _ = mp.mpf(v)._mpf_
    man = -int(man) if sign else int(man)
    if exp >= 0:
        return Fraction(man << exp)
    return Fraction(man, 1 << -exp)


def tiny_bound(t, nu):
    """True when Q(t) < 2^-16700 certainly: for nu > 1, Q < f(t)(nu + t^2)/(t(nu - 1))
    (the first level of Laplace's fraction for Student's t), at 40 digits."""
    if nu is None or nu <= 1:
        return False
    with mp.workdps(40):
        nuf = mpf_of(nu)
        tf = mp.mpf(t)
        ln_bound = mp.log(density(tf, nu)) + mp.log((nuf + tf * tf) / (tf * (nuf - 1)))
        return ln_bound < -11600


TINY = mp.mpf(2) ** -20000


def tail(kind, t, nu):
    """At the current precision: Q(t), H(t) or 1 - Q(t) for t > 0 (mpf)."""
    if nu is None and t >= 200:
        return {"Q": TINY, "H": mp.mpf(1) / 2 - TINY, "F": 1 - TINY}[kind]
    if nu is not None and t > 1 and tiny_bound(t, nu):
        # Q < 2^-16700: a stand-in below it (the result range ends at
        # 10^-4800 > 2^-15946; every probability compared is >= 2^-16385).
        return {"Q": TINY, "H": mp.mpf(1) / 2 - TINY, "F": 1 - TINY}[kind]
    if nu is None:
        if kind == "Q":
            return mp.ncdf(-t)
        if kind == "H":
            return mp.erf(t / mp.sqrt(2)) / 2
        return mp.ncdf(t)
    # x = ν/(ν + t²) is within t²/ν of 1: log10(ν) more digits keep it
    # (and the large parameter of the beta function) from rounding away. A
    # tail Q of about 10^−k needs k more: mpmath's hypergeometric sum works
    # through the cancellation of 1 − I, and its internal precision ceiling
    # follows the working precision.
    extra = max(0, len(str(nu.numerator)) - len(str(nu.denominator))) + 10
    if kind in ("Q", "F") and t > 2 and t * t < mpf_of(nu):
        with mp.workdps(30):
            magnitude = -mp.log10(density(mp.mpf(t), nu) / t)
        if magnitude > 30:
            extra += int(magnitude)
    with mp.workdps(mp.mp.dps + extra):
        nuf = mpf_of(nu)
        x = nuf / (nuf + t * t)
        try:
            if kind == "H" and x > 0.5:
                y = t * t / (nuf + t * t)
                value = mp.betainc(mp.mpf(1) / 2, nuf / 2, 0, y, regularized=True) / 2
            elif x < mp.mpf(10) ** -30:
                # DLMF 8.17.7: I_x(a, ½) = x^a ₂F₁(a, ½; a + 1; x)/(a·B(a, ½)),
                # what betainc evaluates, without its precision blow-up at
                # x near 10^−9600.
                a = nuf / 2
                half = mp.mpf(1) / 2
                ln_b = mp.loggamma(a) + mp.loggamma(half) - mp.loggamma(a + half)
                q = mp.exp(a * mp.log(x) - mp.log(a) - ln_b) * mp.hyp2f1(a, half, a + 1, x) / 2
                value = q if kind == "Q" else (mp.mpf(1) / 2 - q if kind == "H" else 1 - q)
            else:
                q = mp.betainc(nuf / 2, mp.mpf(1) / 2, 0, x, regularized=True) / 2
                value = q if kind == "Q" else (mp.mpf(1) / 2 - q if kind == "H" else 1 - q)
        except ValueError:
            # mpmath's hypergeometric sum still refuses: the series of DLMF
            # 8.17.8 summed here instead, at this precision (which already
            # covers the cancellation, see `extra`), and the case is marked.
            global FALLBACKS
            FALLBACKS += 1
            q = series_q(x, nuf)
            value = q if kind == "Q" else (mp.mpf(1) / 2 - q if kind == "H" else 1 - q)
    return +value


FALLBACKS = 0


def series_h(y, nuf):
    """H = y^(1/2) (1-y)^a R(a)/sqrt(pi) * sum (a+1/2)_n/(3/2)_n y^n, a = nu/2
    (DLMF 8.17.8 for I_y(1/2, a)); positive terms whose ratios tend to y, the
    rest bounded by w*rho/(1-rho) once rho = max(r_n, y) < 1."""
    a = nuf / 2
    w = mp.mpf(1)
    total = mp.mpf(0)
    n = 0
    eps = mp.mpf(2) ** (-mp.mp.prec - 10)
    while True:
        total += w
        r = y * (a + mp.mpf(1) / 2 + n) / (mp.mpf(3) / 2 + n)
        rho = r if r > y else y
        if rho < 1 and w * rho / (1 - rho) < eps * total:
            break
        w *= r
        n += 1
    ln_r = mp.loggamma(a + mp.mpf(1) / 2) - mp.loggamma(a)
    return mp.exp(mp.log(y) / 2 + a * mp.log1p(-y) + ln_r) / mp.sqrt(mp.pi) * total


def series_q(x, nuf):
    """Q = x^a/(2 a B(a, 1/2)) * sum (1/2)_n/n! x^n a/(a + n), a = nu/2, terms
    positive with ratio below x (rest after term n at most term*x/(1-x))."""
    a = nuf / 2
    if x > mp.mpf(3) / 4:
        return mp.mpf(1) / 2 - series_h(1 - x, nuf)
    u = mp.mpf(1)
    total = mp.mpf(0)
    n = 0
    eps = mp.mpf(2) ** (-mp.mp.prec - 10)
    while True:
        term = u / (a + n)
        total += term
        if term * x / (1 - x) < eps * total:
            break
        u *= x * (2 * n + 1) / (2 * n + 2)
        n += 1
    ln_b = mp.loggamma(a) + mp.loggamma(mp.mpf(1) / 2) - mp.loggamma(a + mp.mpf(1) / 2)
    return mp.exp(a * mp.log(x) - ln_b) * total / 2


def density(t, nu):
    if nu is None:
        return mp.npdf(t)
    # ln Γ((ν+1)/2) − ln Γ(ν/2) cancels about log10(ν) digits: carry them.
    extra = max(0, len(str(nu.numerator)) - len(str(nu.denominator))) + 10
    with mp.workdps(mp.mp.dps + extra):
        nuf = mpf_of(nu)
        tt = mp.mpf(t)
        value = mp.exp(
            mp.loggamma((nuf + 1) / 2) - mp.loggamma(nuf / 2) - mp.log(mp.pi * nuf) / 2 - (nuf + 1) / 2 * mp.log1p(tt * tt / nuf)
        )
    return +value


def check_magnitude(v):
    if v == 0 or v == TINY:
        raise OutOfRange()
    sign, man, exp, bc = mp.mpf(v)._mpf_
    bits = exp + bc
    if bits > 16100 or bits < -16100:
        raise OutOfRange()


def cdf_value(t, nu, dps):
    mp.mp.dps = dps
    if nu is None and abs(t) >= 200:
        # Q(x) <= phi(x)/x < 2^-28000 for x >= 200 (mpmath's erfc overflows
        # for x near 10^1500): Phi(x) is 1 to far more than 34 digits, and
        # Phi(-x) is below the result range.
        if t < 0:
            raise OutOfRange()
        return 1 - mp.mpf(2) ** -28000
    tf = mpf_of(t)
    if t > 0:
        return tail("F", tf, nu)
    return tail("Q", -tf, nu)


def cdf_reference(t, nu):
    dps = 60
    while dps <= MAX_DPS:
        raw = cdf_value(t, nu, dps)
        check_magnitude(raw)
        v1 = mpf_fraction(raw)
        fine = 2 * dps + 20
        v2 = mpf_fraction(cdf_value(t, nu, fine))
        d1, d2 = rn34(v1), rn34(v2)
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
    raise Undecided()


# --- quantiles -----------------------------------------------------------------------


def solve_log(kind, gamma, nu, dps):
    """ln t* (mpf) with G(t*) = gamma, G = Q (decreasing) or H (increasing),
    by Newton in s = ln t, safeguarded by a bracket."""
    mp.mp.dps = dps
    g = mpf_of(gamma)
    lng = mp.log(g)
    sign = 1 if kind == "Q" else -1

    def h(s):
        t = mp.exp(s)
        v = tail(kind, t, nu)
        if v <= 0:
            return None, None
        r = mp.log(v) - lng
        slope = -sign * t * density(t, nu) / v
        return r, slope

    lo, hi = None, None
    s = mp.mpf(0)
    if nu is not None and nu < 1:
        s = mp.mpf(1)
    for _ in range(4000):
        r, slope = h(s)
        if r is None:
            # Below the precision: Q underflowed (t too large) or H (t too small).
            if kind == "Q":
                hi = s
            else:
                lo = s
        else:
            ahead = sign * r > 0
            if ahead:
                lo = s
            else:
                hi = s
            if abs(r) < mp.mpf(10) ** (-dps + 8):
                return s
        if r is not None and slope != 0:
            step = -r / slope
            new = s + step
        else:
            new = None
        if new is None or (lo is not None and new <= lo) or (hi is not None and new >= hi) or abs(new - s) > 50 + abs(s):
            if lo is not None and hi is not None:
                new = (lo + hi) / 2
            elif lo is not None:
                new = lo + max(8, abs(lo))
            else:
                new = hi - max(8, abs(hi))
        if lo is not None and hi is not None and hi - lo < mp.mpf(10) ** (-dps + 6) * (1 + abs(s)):
            return (lo + hi) / 2
        s = new
    raise Undecided()


def g_at(kind, b, nu, dps):
    mp.mp.dps = dps
    return mpf_fraction(tail(kind, mpf_of(b), nu))


B_MAX = (2 * Fraction(10) ** 34 - 1) * Fraction(10) ** 4767 / 2
B_MIN = (2 * Fraction(10) ** 34 - 1) / (2 * Fraction(10) ** 4834)


def position(kind, gamma, b, nu, dps):
    """Where t* is relative to b: -1, 0 (exactly), 1; None if undecided at dps."""
    h = exact_h(nu, b)
    if h is not None:
        g = h if kind == "H" else Fraction(1, 2) - h
        c = (g > gamma) - (g < gamma)
    else:
        coarse = g_at(kind, b, nu, dps)
        fine = g_at(kind, b, nu, 2 * dps + 20)
        slack = 2 * abs(coarse - fine) + abs(fine) / Fraction(10) ** (2 * dps + 15)
        if abs(fine - gamma) <= slack:
            return None
        c = (fine > gamma) - (fine < gamma)
    # Q decreasing: Q(b) > gamma means t* > b.
    return c if kind == "Q" else -c


def quantile_reference(kind, gamma, nu):
    """(Decimal, Fraction approximation of t*) or raises."""
    for edge, beyond in ((B_MAX, 1), (B_MIN, -1)):
        dps = 40
        while True:
            p = position(kind, gamma, edge, nu, dps)
            if p is not None:
                break
            dps *= 2
            if dps > MAX_DPS:
                raise Undecided()
        if p == beyond or p == 0:
            raise OutOfRange()
    dps = 60
    while dps <= MAX_DPS:
        s = solve_log(kind, gamma, nu, dps)
        mp.mp.dps = dps
        t = mpf_fraction(mp.exp(s))
        c = rn34(t)
        for _ in range(4):
            lo, hi = neighbours(c)
            ph = position(kind, gamma, hi, nu, dps)
            if ph is None:
                break
            if ph > 0:
                c = CTX.next_plus(c)
                continue
            pl = position(kind, gamma, lo, nu, dps)
            if pl is None:
                break
            if pl < 0:
                c = CTX.next_minus(c)
                continue
            coef = int(c.scaleb(-c.adjusted() + 33).to_integral_value())
            if ph == 0 and coef % 2:
                c = CTX.next_plus(c)
            elif pl == 0 and coef % 2:
                c = CTX.next_minus(c)
            return c, t
        dps *= 2
    raise Undecided()


# --- the functions -------------------------------------------------------------------


def target_of(fn, p, nu):
    """(kind, gamma, negative) for a quantile function, or an exact/err result."""
    half = Fraction(1, 2)
    if fn == "coverage_factor":
        alpha = (1 - p) / 2
        central = p / 2
        negative = False
    elif fn == "student_t_inverse_2t":
        alpha = p / 2
        central = (1 - p) / 2
        negative = False
    else:
        negative = p < half
        alpha = p if negative else 1 - p
        central = half - p if negative else p - half
    if alpha > Fraction(1, 4):
        return "H", central, negative
    return "Q", alpha, negative


def reference(fn, args):
    """(expected text, exact flag, hardness)."""
    for a in args:
        if a == "inf":
            continue
        q = frac_of(a)
        if max(abs(q.numerator), q.denominator).bit_length() > 16384:
            return "ERR_RESULT_RANGE", 0, 0
    if fn in ("normal_cdf", "student_t_cdf"):
        t = frac_of(args[0])
        nu = nu_of(args[1]) if fn == "student_t_cdf" else None
        if nu is not None and nu <= 0:
            return "ERR_DOMAIN", 0, 0
        if t == 0:
            return "0.5", 1, 0
        if nu == 1 and abs(t) == 1:
            return ("0.75" if t > 0 else "0.25"), 1, 0
        h = exact_h(nu, abs(t))
        if h is not None:
            v = Fraction(1, 2) + h if t > 0 else Fraction(1, 2) - h
            d = rn34(v)
            return text_of(d), int(Fraction(d) == v), 0
        try:
            d, v = cdf_reference(t, nu)
        except Undecided:
            return "UNDECIDED", 0, 0
        except OutOfRange:
            return "ERR_RESULT_RANGE", 0, 0
        if not (EXP_MIN <= d.adjusted() <= EXP_MAX):
            return "ERR_RESULT_RANGE", 0, 0
        return text_of(d), 0, hardness_of(v, d)
    p = frac_of(args[0])
    if fn == "student_t_inverse_2t":
        nu_text = args[1]
        nu_raw = frac_of(nu_text)
        if p <= 0 or p >= 1:
            return "ERR_DOMAIN", 0, 0
        nu = Fraction(math.floor(nu_raw))
        if nu < 1:
            return "ERR_DOMAIN", 0, 0
    else:
        nu = nu_of(args[1]) if fn in ("student_t_quantile", "coverage_factor") else None
        if p <= 0 or p >= 1:
            return "ERR_DOMAIN", 0, 0
        if nu is not None and nu <= 0:
            return "ERR_DOMAIN", 0, 0
        if fn != "coverage_factor" and p == Fraction(1, 2):
            return "0", 1, 0
    kind, gamma, negative = target_of(fn, p, nu)
    try:
        d, t = quantile_reference(kind, gamma, nu)
    except Undecided:
        return "UNDECIDED", 0, 0
    except OutOfRange:
        return "ERR_RESULT_RANGE", 0, 0
    if not (EXP_MIN <= d.adjusted() <= EXP_MAX):
        return "ERR_RESULT_RANGE", 0, 0
    exact = 0
    h = exact_h(nu, Fraction(d))
    if h is not None:
        g = h if kind == "H" else Fraction(1, 2) - h
        exact = int(g == gamma)
    text = text_of(CTX.minus(d) if negative else d)
    return text, exact, hardness_of(t, d)


# --- argument generators ---------------------------------------------------------------


def rdigits(rng, n):
    if n <= 0:
        return "0"
    return str(rng.randint(1, 9)) + "".join(str(rng.randint(0, 9)) for _ in range(n - 1))


def rdec(rng, digits, exp10, negative=False):
    m = rdigits(rng, digits)
    s = (m[0] + "." + m[1:]) if digits > 1 else m
    return ("-" if negative else "") + f"{s}e{exp10}"


def ndigits(rng):
    return rng.choice([1, 2, 3, 4, 5, 8, 12, 20, 34, rng.randint(1, 40)])


COVERAGE = ["0.5", "0.6827", "0.68", "0.6826894921370859", "0.8", "0.9", "0.95", "0.9545", "0.954499736103642", "0.98", "0.99", "0.9973", "0.997300203936740", "0.999", "0.9999", "0.999999999", "0.99999999999"]


def rnu(rng, allow_inf=True):
    r = rng.random()
    if allow_inf and r < 0.08:
        return "inf"
    if r < 0.30:
        return str(rng.randint(1, 30))
    if r < 0.40:
        return str(rng.randint(31, 1000))
    if r < 0.45:
        return str(rng.randint(1000, 10**6))
    if r < 0.52:
        return f"{rng.randint(0, 200)}.5"
    if r < 0.67:
        return rdec(rng, rng.randint(1, 8), rng.randint(-3, 3))
    if r < 0.75:
        return rdec(rng, rng.randint(1, 6), rng.randint(-3, -1))
    if r < 0.82:
        return rdec(rng, rng.randint(1, 12), rng.randint(6, 300))
    if r < 0.858:
        return rdec(rng, rng.randint(1, 6), rng.randint(30, 400))
    if r < 0.86:
        return rdec(rng, rng.randint(1, 6), rng.randint(400, 1200))
    if r < 0.93:
        return f"{rng.randint(1, 10**rng.randint(1, 12))}/{rng.randint(1, 10**rng.randint(1, 8))}"
    if r < 0.96:
        return rng.choice(["1", "2", "3", "4"])
    return rdec(rng, rng.randint(1, 4), -3)


def rprob(rng):
    """A probability in (0, 1) as text, with tails and the coverage values."""
    r = rng.random()
    if r < 0.2:
        return rng.choice(COVERAGE)
    if r < 0.45:
        return "0." + rdigits(rng, ndigits(rng)).rstrip("0")
    if r < 0.6:
        return rdec(rng, ndigits(rng), -rng.randint(1, 300))
    if r < 0.64:
        return rdec(rng, rng.randint(1, 5), -rng.randint(300, 4800))
    if r < 0.76:
        k = rng.randint(1, 300)
        tail_text = rdec(rng, ndigits(rng), -k)
        q = 1 - frac_of(tail_text)
        return f"{q.numerator}/{q.denominator}"
    if r < 0.84:
        k = rng.randint(1, 60)
        q = Fraction(1, 2) + rng.choice([-1, 1]) * frac_of(rdec(rng, ndigits(rng), -k))
        return f"{q.numerator}/{q.denominator}"
    if r < 0.92:
        a = rng.randint(1, 10**rng.randint(1, 20))
        b = rng.randint(a + 1, 10**rng.randint(len(str(a)), 25) + a + 1)
        return f"{a}/{b}"
    return "0." + rdigits(rng, rng.randint(1, 6))


def fix_prob(text):
    q = frac_of(text)
    if q <= 0 or q >= 1:
        return "0.5"
    return text


def constructed_quantile(rng, fn, nu_text):
    """A probability, rounded to D digits, whose quantile sits next to a
    rounding boundary: the image of a 35-digit midpoint."""
    nu = None if nu_text == "inf" else frac_of(nu_text)
    if fn == "student_t_inverse_2t":
        nu = Fraction(math.floor(nu)) if nu is not None and nu >= 1 else Fraction(1)
    if nu is not None and (nu < Fraction(1, 1000) or nu > 10**8):
        return None
    mp.mp.dps = 120
    p0 = frac_of(rng.choice(COVERAGE[1:]) if rng.random() < 0.6 else "0." + rdigits(rng, 3))
    kind, gamma, _ = target_of(fn if fn != "normal_quantile" else "student_t_quantile", p0, nu)
    try:
        s = solve_log(kind, gamma, nu, 60)
    except Undecided:
        return None
    mp.mp.dps = 120
    t = mpf_fraction(mp.exp(s))
    c = rn34(t)
    lo, hi = neighbours(c)
    b = hi if rng.random() < 0.8 else Fraction(c)
    mp.mp.dps = 140
    g = tail(kind, mpf_of(b), nu)
    digits = rng.choice([rng.randint(36, 60), rng.randint(60, 100)])
    gtext = mp.nstr(g, digits, strip_zeros=False, min_fixed=1, max_fixed=0).replace("e+", "e")
    gq = frac_of(gtext)
    if fn == "coverage_factor":
        p = 1 - 2 * gq if kind == "Q" else 2 * gq
    elif fn == "student_t_inverse_2t":
        p = 2 * gq if kind == "Q" else 1 - 2 * gq
    else:
        if kind == "Q":
            p = 1 - gq
        else:
            p = Fraction(1, 2) + gq
    if p <= 0 or p >= 1:
        return None
    return f"{p.numerator}/{p.denominator}"


def constructed_cdf(rng, nu_text):
    """t, rounded to D digits, whose CDF sits next to a rounding boundary."""
    nu = None if nu_text == "inf" else frac_of(nu_text)
    if nu is not None and (nu > 10**8 or nu < Fraction(1, 1000)):
        return None
    mp.mp.dps = 140
    v = Fraction(rng.randint(10**33, 10**34 - 1)) / Fraction(10) ** rng.randint(34, 40)
    if v >= Fraction(1, 2):
        v = v / 2
    mid_lo, mid_hi = neighbours(rn34(v))
    target = mid_hi
    kind = "Q"
    try:
        s = solve_log(kind, target, nu, 80)
    except Undecided:
        return None
    mp.mp.dps = 140
    t = mp.exp(s)
    digits = rng.choice([rng.randint(36, 60), rng.randint(60, 100)])
    text = mp.nstr(t, digits, strip_zeros=False, min_fixed=1, max_fixed=0).replace("e+", "e")
    return "-" + text if rng.random() < 0.7 else text


def one_case(fn, rng):
    """One generated case: (kind, arguments)."""
    out = []

    def add(kind, *args):
        out.append((kind, list(args)))

    while not out:
        r = rng.random()
        if fn in ("normal_cdf", "student_t_cdf"):
            nu = rnu(rng) if fn == "student_t_cdf" else None
            extra = [nu] if nu is not None else []
            neg = rng.random() < 0.5
            if r < 0.35:
                add("random", rdec(rng, ndigits(rng), rng.randint(-2, 1), neg), *extra)
            elif r < 0.5:
                add("random-wide", rdec(rng, ndigits(rng), rng.randint(-30, 30), neg), *extra)
            elif r < 0.56:
                add("far", rdec(rng, ndigits(rng), rng.randint(30, 4000), neg), *extra)
            elif r < 0.62:
                add("tiny", rdec(rng, ndigits(rng), -rng.randint(30, 4000), neg), *extra)
            elif r < 0.7:
                add("tail", rdec(rng, ndigits(rng), rng.randint(0, 2), True), *extra)
            elif r < 0.75:
                add("rational", f"{rng.randint(-10**12, 10**12)}/{rng.randint(1, 10**rng.randint(1, 12))}", *extra)
            elif r < 0.8 and fn == "student_t_cdf":
                # Even nu with nu + t^2 a square: exact values.
                m = rng.randint(1, 40)
                a, b = rng.randint(1, 10**6), rng.randint(1, 10**6)
                # t = (a^2 - 2m b^2)/(2 a b): nu + t^2 = ((a^2 + 2m b^2)/(2ab))^2.
                t = Fraction(a * a - 2 * m * b * b, 2 * a * b)
                if t == 0:
                    continue
                add("exact-even", f"{t.numerator}/{t.denominator}", str(2 * m))
            elif r < 0.82 and fn == "student_t_cdf":
                add("domain", rdec(rng, 2, 0), rng.choice(["0", "-1", "-0.5"]))
            elif r < 0.85 and fn == "student_t_cdf":
                add("small-nu", rdec(rng, ndigits(rng), rng.randint(-8, 8), neg), rdec(rng, rng.randint(1, 4), -rng.randint(3, 8)))
            else:
                a = constructed_cdf(rng, nu if nu is not None else "inf")
                if a:
                    add("hard", a, *extra)
        else:
            if fn == "normal_quantile":
                nu = None
            elif fn == "student_t_inverse_2t":
                nu = rnu(rng, allow_inf=False)
                if frac_of(nu) < 1 and rng.random() < 0.8:
                    nu = str(rng.randint(1, 100))
                if rng.random() < 0.1:
                    nu = rdec(rng, rng.randint(1, 5), rng.randint(0, 2))
            else:
                nu = rnu(rng)
            extra = [nu] if nu is not None else []
            if r < 0.75:
                p = fix_prob(rprob(rng))
                if fn == "student_t_inverse_2t" and rng.random() < 0.3:
                    p = rng.choice(["0.05", "0.0455", "0.01", "0.0027", "0.1", "0.3173", "0.999"])
                add("random", p, *extra)
            elif r < 0.78:
                add("domain", rng.choice(["0", "1", "-0.1", "1.5", "2"]), *extra)
            elif r < 0.8 and fn != "normal_quantile":
                small = rdec(rng, rng.randint(1, 4), -rng.randint(2, 8))
                # Near ½ the quantile at a tiny ν is in range; elsewhere it is not.
                if rng.random() < 0.6:
                    q = Fraction(1, 2) + rng.choice([-1, 1]) * frac_of(rdec(rng, ndigits(rng), -rng.randint(1, 60)))
                    add("small-nu", f"{q.numerator}/{q.denominator}", small)
                else:
                    add("small-nu", fix_prob(rprob(rng)), small)
            else:
                a = constructed_quantile(rng, fn, nu if nu is not None else "inf")
                if a:
                    add("hard", a, *extra)
    return out[0]


# --- main -------------------------------------------------------------------------


class TimeLimit(Exception):
    pass


def _alarm(*_):
    raise TimeLimit()


TIME_LIMIT = 120


def ref_job(item):
    """One reference line; a seventh column holds the seconds it took. A
    reference that takes longer than TIME_LIMIT is UNDECIDED (never a
    value)."""
    global FALLBACKS
    fn, (kind, args) = item
    FALLBACKS = 0
    start = time.time()
    signal.signal(signal.SIGALRM, _alarm)
    signal.alarm(TIME_LIMIT)
    try:
        text, exact, hard = reference(fn, args)
    except TimeLimit:
        text, exact, hard = "UNDECIDED", 0, 0
        kind = kind + "+timeout"
    finally:
        signal.alarm(0)
    if FALLBACKS:
        kind = kind + "+series"
    return f"{fn}\t{' '.join(args)}\t{text}\t{exact}\t{kind}\t{hard}\t{time.time() - start:.2f}"


def fits(args):
    """Every argument is an exact value the engine can hold (both parts below
    2^16384): larger ones test the number parser, not the statistics."""
    for a in args:
        if a == "inf":
            continue
        q = frac_of(a)
        if max(abs(q.numerator), q.denominator).bit_length() > 16000:
            return False
    return True


def sweep_job(item):
    fn, seed, i = item
    rng = random.Random(f"{fn}:{seed}:{i}")
    while True:
        case = one_case(fn, rng)
        if fits(case[1]):
            return ref_job((fn, case))


def table(paths, rows=300):
    """The committed table: the hardest decided cases, every kind, every error
    and exact case, by a fixed rule; arguments too long for a debug build
    are limited to a few."""
    lines = []
    for path in paths:
        with open(path) as f:
            lines += [l.rstrip("\n") for l in f if l.strip()]

    def fields(l):
        return l.split("\t")

    def heavy(l):
        args = fields(l)[1]
        if len(args) > 300:
            return True
        return any(("e" in a and abs(int(a.split("e")[1])) > 1000) for a in args.split(" ") if "e" in a and a.split("e")[1].lstrip("-").isdigit())

    chosen = []
    seen = set()

    def take(candidates, n):
        for l in candidates[:n]:
            if l not in seen:
                seen.add(l)
                chosen.append(l)

    decided = [l for l in lines if not fields(l)[2].startswith(("ERR", "UNDECIDED"))]
    hard = sorted(decided, key=lambda l: -int(fields(l)[5]))
    take([l for l in hard if not heavy(l)], 80)
    take([l for l in hard if heavy(l)], 3)
    for kind in sorted({fields(l)[4] for l in lines}):
        take([l for l in lines if fields(l)[4] == kind and not heavy(l)][::97], 15)
    for code in sorted({fields(l)[2] for l in lines if fields(l)[2].startswith("ERR")}):
        take([l for l in lines if fields(l)[2] == code and not heavy(l)][::53], 10)
    take([l for l in lines if fields(l)[3] == "1"][::41], 25)
    take([l for l in decided if not heavy(l)][::211], rows - len(chosen))
    return ["\t".join(l.split("\t")[:6]) for l in chosen[:rows]]


G2_P = ["0.6827", "0.90", "0.95", "0.9545", "0.99", "0.9973"]
G2_NU = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "25", "30", "35", "40", "45", "50", "100", "inf"]


def main():
    command = sys.argv[1]
    sys.set_int_max_str_digits(0)
    if command == "table":
        print("\n".join(table(sys.argv[2:])))
        return
    if command == "g2":
        items = [("coverage_factor", ("g2", [p, nu])) for nu in G2_NU for p in G2_P]
        with multiprocessing.Pool(worker_count()) as pool:
            for line in pool.map(ref_job, items):
                print(line)
        return
    if command == "repatch":
        # Rows made under the earlier contract (a floor of 10^-3 on ν, α = 1
        # accepted by student_t_inverse_2t), recomputed under the current one.
        src, dst = sys.argv[2], sys.argv[3]
        with open(src) as f:
            lines = [l.rstrip("\n") for l in f if l.strip()]

        def stale(l):
            fields = l.split("\t")
            return fields[2] == "ERR_ARGUMENT_RANGE" or (fields[0] == "student_t_inverse_2t" and fields[1].split(" ")[0] == "1")

        todo = [(i, l.split("\t")) for i, l in enumerate(lines) if stale(l)]
        with multiprocessing.Pool(worker_count()) as pool:
            fresh = pool.map(ref_job, [(fl[0], (fl[4], fl[1].split(" "))) for _, fl in todo])
        for (i, _), line in zip(todo, fresh):
            lines[i] = line
        with open(dst, "w") as f:
            f.write("\n".join(lines) + "\n")
        print(f"{len(todo)} rows recomputed", file=sys.stderr)
        return
    if command == "one":
        print(ref_job((sys.argv[2], ("one", sys.argv[3:]))))
        return
    fn, count, seed, path = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    with multiprocessing.Pool(worker_count()) as pool:
        if command != "sweep":
            raise SystemExit(f"unknown command {command}")
        items = [(fn, seed, i) for i in range(count)]
        lines = pool.map(sweep_job, items, chunksize=16)
    with open(path, "w") as f:
        f.write("\n".join(lines) + "\n")
    bad = [l for l in lines if "\tUNDECIDED\t" in l]
    print(f"{fn}: {len(lines)} cases, {len(bad)} undecided", file=sys.stderr)
    for l in bad[:10]:
        print("  ", l, file=sys.stderr)


if __name__ == "__main__":
    main()
