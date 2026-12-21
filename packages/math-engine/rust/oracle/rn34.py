import decimal
import functools
import sys
from decimal import Decimal
from fractions import Fraction

import mpmath
from mpmath import mp, mpf
from mpmath.libmp import to_man_exp

sys.set_int_max_str_digits(0)

DIGITS = 34
PRECISION_CAP_BITS = 1 << 16
TOLERANCE_SLACK = 1 << 12

CTX = decimal.Context(
    prec=DIGITS,
    rounding=decimal.ROUND_HALF_EVEN,
    Emin=decimal.MIN_EMIN,
    Emax=decimal.MAX_EMAX,
    traps=[decimal.InvalidOperation, decimal.DivisionByZero, decimal.Overflow],
)

LIMIT_BITS = 16384
RANGE_DIGITS = 4800


CACHED = []


def cached(fn):
    wrapped = functools.lru_cache(maxsize=1 << 16)(fn)
    CACHED.append(wrapped)
    return wrapped


def configure(digits):
    global DIGITS
    DIGITS = digits
    CTX.prec = digits
    for fn in CACHED:
        fn.cache_clear()


class OracleError(Exception):
    def __init__(self, code, path=None, **params):
        super().__init__(code)
        self.code = code
        self.path = path
        self.params = params

    def as_dict(self):
        return {"code": self.code, "path": self.path, "params": {k: str(v) for k, v in self.params.items()}}


def dec_round(q):
    if q.denominator == 1:
        return CTX.plus(Decimal(q.numerator))
    return CTX.divide(Decimal(q.numerator), Decimal(q.denominator))


def round34(q):
    return Fraction(dec_round(q))


def decimal_text(d, ctx=None):
    ctx = ctx or CTX
    d = ctx.normalize(d)
    if d == 0:
        return "0"
    if d.as_tuple().exponent > 0 and d.adjusted() + 1 <= DIGITS:
        d = d.quantize(Decimal(1), context=CTX)
    return str(d)


def text(q):
    return decimal_text(dec_round(q))


def decimal_text_to_fraction(s):
    return Fraction(Decimal(s))


def check_size(q, where=None):
    if q.numerator.bit_length() > LIMIT_BITS or q.denominator.bit_length() > LIMIT_BITS:
        raise OracleError("ERR_RESULT_RANGE", where)
    return q


def check_decimal_range(d):
    if d != 0 and not (-RANGE_DIGITS <= d.adjusted() <= RANGE_DIGITS):
        raise OracleError("ERR_RESULT_RANGE", None)
    return d


def mpf_to_fraction(x):
    if x == 0:
        return Fraction(0)
    if not mpmath.isfinite(x):
        raise OracleError("ERR_ROUNDING_UNDECIDED", None, reason="non-finite")
    man, exp = to_man_exp(x._mpf_)
    if x._mpf_[0]:
        man = -man
    if exp >= 0:
        return Fraction(man << exp)
    return Fraction(man, 1 << (-exp))


def to_mpf(q):
    if q.denominator == 1:
        return mpf(q.numerator)
    return mpf(q.numerator) / mpf(q.denominator)


def size_bits(*values):
    total = 0
    for v in values:
        total += max(v.numerator.bit_length(), v.denominator.bit_length())
    return total


def certified(fn, extra_bits=0, start=160):
    p = start + extra_bits
    while p <= PRECISION_CAP_BITS:
        with mp.workprec(p):
            a = fn()
        with mp.workprec(p + 96):
            b = fn()
        fa = mpf_to_fraction(a)
        fb = mpf_to_fraction(b)
        if fb != 0:
            tol = (abs(fa - fb) + abs(fb) * Fraction(1, 1 << p)) * TOLERANCE_SLACK
            lo = dec_round(fb - tol)
            hi = dec_round(fb + tol)
            if lo == hi:
                return Fraction(check_decimal_range(lo))
        p *= 2
    raise OracleError("ERR_ROUNDING_UNDECIDED", None)


def iroot_floor(n, k):
    if n < 2:
        return n
    lo, hi = 0, 1 << (n.bit_length() // k + 1)
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if mid**k <= n:
            lo = mid
        else:
            hi = mid - 1
    return lo


def exact_root(n, k):
    if n < 0:
        return None
    if n < 2:
        return n
    if k > n.bit_length():
        return None
    r = iroot_floor(n, k)
    return r if r**k == n else None


def frac_root(q, k):
    if q < 0:
        return None
    a = exact_root(q.numerator, k)
    if a is None:
        return None
    b = exact_root(q.denominator, k)
    if b is None:
        return None
    return Fraction(a, b)


def domain(function, argument):
    return OracleError("ERR_DOMAIN", None, function=function, argument=text(argument))


@cached
def f_sqrt(x):
    if x < 0:
        raise domain("sqrt", x)
    if x == 0:
        return Fraction(0)
    r = frac_root(x, 2)
    if r is not None:
        return r
    return certified(lambda: mp.sqrt(to_mpf(x)), size_bits(x))


def log1p_or_log(x):
    d = x - 1
    if abs(d) < Fraction(1, 2):
        return mp.log1p(to_mpf(d))
    return mp.log(to_mpf(x))


@cached
def f_exp(x):
    if x == 0:
        return Fraction(1)
    if abs(x) * Fraction(4343, 10000) > RANGE_DIGITS + 100:
        raise OracleError("ERR_RESULT_RANGE", None)
    return certified(lambda: mp.exp(to_mpf(x)), size_bits(x))


@cached
def f_log(x):
    if x <= 0:
        raise domain("log", x)
    if x == 1:
        return Fraction(0)
    return certified(lambda: log1p_or_log(x), size_bits(x))


def is_power_of_ten_integer(m):
    t = str(m)
    return t[0] == "1" and set(t[1:]) <= {"0"}


def power_of_ten(x):
    if x <= 0:
        return None
    n, d = x.numerator, x.denominator
    if d == 1 and is_power_of_ten_integer(n):
        return len(str(n)) - 1
    if n == 1 and is_power_of_ten_integer(d):
        return -(len(str(d)) - 1)
    return None


@cached
def f_log10(x):
    if x <= 0:
        raise domain("log10", x)
    n = power_of_ten(x)
    if n is not None:
        return Fraction(n)
    return certified(lambda: log1p_or_log(x) / mp.log(10), size_bits(x))


@cached
def f_ln10():
    return certified(lambda: mp.log(10))


@cached
def f_pi():
    return certified(lambda: +mp.pi)


def bounded_coverage_factor(kind, p):
    """The coverage factor of a rectangular, triangular or U-shaped
    distribution at probability p: U/u for the interval [-U, U] of
    probability p (EA-4/02 M:2022 S9.5, S9.6, S9.8; EURAMET cg-18 B4), RN34.
    Rectangular: P(|Y| <= U) = U/a, u = a/sqrt(3); triangular: 1 - (1 - U/a)^2,
    u = a/sqrt(6); U-shaped: (2/pi) asin(U/a), u = a/sqrt(2). Derived here
    from those distribution functions, not from the engine's forms."""
    if kind == "rectangular":
        return f_sqrt(3 * p * p)
    if kind == "triangular":
        return certified(lambda: (1 - mp.sqrt(1 - to_mpf(p))) * mp.sqrt(6), size_bits(p))
    if p == Fraction(1, 2):
        return Fraction(1)
    return certified(lambda: mp.sin(mp.pi * to_mpf(p) / 2) * mp.sqrt(2), size_bits(p))


@cached
def f_sin(x):
    if x == 0:
        return Fraction(0)
    return certified(lambda: mp.sin(to_mpf(x)), size_bits(x))


@cached
def f_cos(x):
    if x == 0:
        return Fraction(1)
    return certified(lambda: mp.cos(to_mpf(x)), size_bits(x))


@cached
def f_tan(x):
    if x == 0:
        return Fraction(0)
    return certified(lambda: mp.tan(to_mpf(x)), size_bits(x))


@cached
def f_atan(x):
    if x == 0:
        return Fraction(0)
    return certified(lambda: mp.atan(to_mpf(x)), size_bits(x))


def asin_mp(x):
    if abs(x) <= Fraction(1, 2):
        return mp.asin(to_mpf(x))
    t = (1 - abs(x)) / 2
    r = mp.pi / 2 - 2 * mp.asin(mp.sqrt(to_mpf(t)))
    return r if x > 0 else -r


def acos_mp(x):
    if abs(x) <= Fraction(1, 2):
        return mp.acos(to_mpf(x))
    if x > 0:
        return 2 * mp.asin(mp.sqrt(to_mpf((1 - x) / 2)))
    return mp.pi - 2 * mp.asin(mp.sqrt(to_mpf((1 + x) / 2)))


@cached
def f_asin(x):
    if abs(x) > 1:
        raise domain("asin", x)
    if x == 0:
        return Fraction(0)
    return certified(lambda: asin_mp(x), size_bits(x))


@cached
def f_acos(x):
    if abs(x) > 1:
        raise domain("acos", x)
    if x == 1:
        return Fraction(0)
    return certified(lambda: acos_mp(x), size_bits(x))


@cached
def f_power(x, y):
    if y.denominator == 1:
        raise ValueError("integer exponent is exact")
    if x < 0:
        raise OracleError("ERR_DOMAIN", None, function="pow", argument=text(x))
    if x == 0:
        if y > 0:
            return Fraction(0)
        raise OracleError("ERR_DIVISION_BY_ZERO", None, function="pow")
    root = frac_root(x, y.denominator)
    if root is not None:
        return check_size(int_power(root, y.numerator))
    if x == 1:
        return Fraction(1)
    with mp.workprec(256 + size_bits(x, y)):
        exponent10 = to_mpf(y) * log1p_or_log(x) / mp.log(10)
        outside = abs(exponent10) > RANGE_DIGITS + 2
    if outside:
        raise OracleError("ERR_RESULT_RANGE", None)
    return certified(lambda: mp.exp(to_mpf(y) * log1p_or_log(x)), size_bits(x, y))


def f_ratio_sqrt(c, q):
    if c == 0:
        return Fraction(0)
    root = frac_root(q, 2)
    if root is not None:
        return round34(c / root)
    return certified(lambda: to_mpf(c) / mp.sqrt(to_mpf(q)), size_bits(c, q))


def int_power(x, n):
    if x == 1:
        return Fraction(1)
    if x == -1:
        return Fraction(-1 if n % 2 else 1)
    if x == 0:
        if n == 0:
            return Fraction(1)
        if n < 0:
            raise OracleError("ERR_DIVISION_BY_ZERO", None, function="pow")
        return Fraction(0)
    m = abs(n)
    num, den = (x.numerator, x.denominator) if n >= 0 else (x.denominator, x.numerator)
    for part in (num, den):
        if m * (abs(part).bit_length() - 1) + 1 > LIMIT_BITS:
            raise OracleError("ERR_RESULT_RANGE", None)
    return check_size(Fraction(num**m, den**m))


class NeedMorePrecision(Exception):
    pass


HYP_THRESHOLD = 2000


def newton_quantile(tail, density, alpha, prec):
    extra = max(0, alpha.denominator.bit_length() - alpha.numerator.bit_length()) + 64
    with mp.workprec(53 + extra):
        a = mpf(alpha.numerator) / mpf(alpha.denominator)
        hi = mpf(1)
        lo = mpf(0)
        while tail(hi) > a:
            lo = hi
            hi = hi * 2 if hi < mpf(2) ** 32 else hi * hi
            if hi > mpf(2) ** 16000:
                hi = mpf(2) ** 16000
                if tail(hi) > a:
                    raise OracleError("ERR_RESULT_RANGE", None)
                break
        while lo > 0 and hi > 2 * lo:
            mid = mp.sqrt(lo * hi)
            if tail(mid) > a:
                lo = mid
            else:
                hi = mid
        for _ in range(70):
            mid = (lo + hi) / 2
            if tail(mid) > a:
                lo = mid
            else:
                hi = mid
        k = (lo + hi) / 2
        for _ in range(6):
            g = tail(k)
            if g > 0:
                k = k + (g - a) / (2 * density(k))
            if k <= 0:
                k = (lo + hi) / 2
    with mp.workprec(prec + extra):
        k = +k
        target = mpf(alpha.numerator) / mpf(alpha.denominator)
        for _ in range(14):
            g = tail(k)
            if g <= 0:
                raise NeedMorePrecision()
            step = (mp.log(g) - mp.log(target)) * g / (2 * density(k))
            k = k + step
            if abs(step) < abs(k) * mpf(2) ** (-(prec - 12)):
                break
        return k


def make_t_functions(nu):
    def nu_mp():
        return mpf(nu.numerator) / mpf(nu.denominator)

    def tail_beta(k):
        n = nu_mp()
        x = n / (n + k * k)
        return mp.betainc(n / 2, mpf(1) / 2, 0, x, regularized=True)

    def log_density_constant(n):
        with mp.workprec(mp.prec + int(mp.floor(n)).bit_length() + 64):
            v = mp.loggamma((n + 1) / 2) - mp.loggamma(n / 2) - mp.log(mp.sqrt(n * mp.pi))
        return +v

    def tail_series(k):
        n = nu_mp()
        z = -k * k / n
        b = (n + 1) / 2
        bz = abs(b * z)
        extra = int(bz * 1.5) + 40
        with mp.workprec(mp.prec + extra):
            s = mpf(1)
            term = mpf(1)
            j = 0
            limit = mpf(2) ** (-(mp.prec + 10))
            while True:
                term = term * (j + mpf(1) / 2) / (j + mpf(3) / 2) * (j + b) / (j + 1) * z
                s += term
                j += 1
                if j > bz and abs(term) < limit * max(1, abs(s)):
                    break
            c = mp.exp(log_density_constant(n))
            v = 1 - 2 * k * c * s
        return +v

    def tail_hyp(k):
        n = nu_mp()
        if k * k * 2 >= n:
            return tail_beta(k)
        return tail_series(k)

    def density(k):
        n = nu_mp()
        return mp.exp(log_density_constant(n) - (n + 1) / 2 * mp.log1p(k * k / n))

    tail = tail_hyp if nu >= HYP_THRESHOLD else tail_beta
    return tail, density, tail_beta, tail_series


def make_normal_functions():
    def tail(k):
        return mp.erfc(k / mp.sqrt(2))

    def density(k):
        return mp.exp(-k * k / 2) / mp.sqrt(2 * mp.pi)

    return tail, density


def gap_and_noise(tail, k, alpha, prec):
    with mp.workprec(prec):
        d1 = tail(to_mpf(k)) - to_mpf(alpha)
    with mp.workprec(prec + 96):
        a2 = to_mpf(alpha)
        d2 = tail(to_mpf(k)) - a2
        noise = abs(d1 - d2) + abs(a2) * mpf(2) ** (-prec)
    return d2, noise


def certify_bracket(tail, lo_k, hi_k, alpha, start=256):
    prec = start
    while prec <= PRECISION_CAP_BITS:
        lo_gap, lo_noise = gap_and_noise(tail, lo_k, alpha, prec)
        hi_gap, hi_noise = gap_and_noise(tail, hi_k, alpha, prec)
        if lo_gap > 64 * lo_noise and -hi_gap > 64 * hi_noise:
            return True
        prec *= 2
    return False


def rounding_interval(c):
    d = dec_round(c)
    half = Fraction(10) ** (d.adjusted() - (DIGITS - 1)) / 2
    low_half = half / 10 if is_power_of_ten_integer(d.scaleb(-d.adjusted()).to_integral_value()) and d.scaleb(-d.adjusted()) == 1 else half
    return c - low_half, c + half


def quantile_rn34(p, nu):
    if not (0 < p < 1):
        raise OracleError("ERR_DOMAIN", None, function="coverageFactor", argument=text(p))
    alpha = 1 - p
    if nu is None:
        tail, density = make_normal_functions()
    else:
        if nu <= 0:
            raise OracleError("ERR_DOMAIN", None, function="coverageFactor", degreesOfFreedom=text(nu))
        tail, density = make_t_functions(nu)[:2]
    prec = 320
    while prec <= PRECISION_CAP_BITS:
        try:
            root = newton_quantile(tail, density, alpha, prec)
        except NeedMorePrecision:
            prec *= 2
            continue
        c = Fraction(dec_round(mpf_to_fraction(root)))
        lo_k, hi_k = rounding_interval(c)
        if certify_bracket(tail, lo_k, hi_k, alpha, start=prec):
            check_decimal_range(dec_round(c))
            return c
        prec *= 2
    raise OracleError("ERR_ROUNDING_UNDECIDED", None)


def f_student_t_inverse_2t(alpha, nu):
    if not (0 < alpha < 1):
        raise OracleError("ERR_DOMAIN", None, function="student_t_inverse_2t", argument=text(alpha))
    n = int(nu)
    if n < 1:
        raise OracleError("ERR_DOMAIN", None, function="student_t_inverse_2t", argument=text(nu))
    return quantile_rn34(1 - alpha, Fraction(n))


def quantile_one_sided(P, nu):
    if not (0 < P < 1):
        raise OracleError("ERR_INVALID_PROBABILITY", None)
    if P == Fraction(1, 2):
        return Fraction(0)
    if P > Fraction(1, 2):
        return quantile_rn34(2 * P - 1, nu)
    return -quantile_rn34(1 - 2 * P, nu)


def student_t_cdf(t, nu):
    if t == 0:
        return Fraction(1, 2)
    tail, density = (make_normal_functions() if nu is None else make_t_functions(nu)[:2])
    ta = abs(t)
    if nu is None and t < 0 and ta * ta * Fraction(2171, 10000) > RANGE_DIGITS + 100:
        raise OracleError("ERR_RESULT_RANGE", None)

    def value():
        k = to_mpf(ta)
        g = tail(k)
        if t < 0:
            return g / 2
        return 1 - g / 2

    extra = 0
    if nu is not None and nu >= HYP_THRESHOLD:
        extra = int(0.75 * min(float(ta * ta), float(nu) / 2)) + 64
    return certified(value, extra + size_bits(t))


UNARY = {
    "sqrt": f_sqrt,
    "exp": f_exp,
    "log": f_log,
    "log10": f_log10,
    "sin": f_sin,
    "cos": f_cos,
    "tan": f_tan,
    "asin": f_asin,
    "acos": f_acos,
    "atan": f_atan,
}
