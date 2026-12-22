import decimal
import math
import re
from decimal import Decimal
from fractions import Fraction

import mpmath
from mpmath import mp, mpf

import formula as F
import rn34
from rn34 import OracleError

NUMBER_TEXT = re.compile(r"^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$")
MAX_QUANTITIES = 256
MAX_OBSERVATIONS = 10000
MAX_LITERAL_DIGITS = 400
IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")

CASE_FIELDS = {"_limits", "_ast", "_path", "id", "formula", "quantities", "correlations", "covariances", "coverageProbability", "coverageFactor", "degreesOfFreedomRule"}
QUANTITY_FIELDS = {"estimate", "source", "degreesOfFreedom", "sensitivity"}
SOURCE_FIELDS = {
    "standardUncertainty": {"kind", "u"},
    "standardVariance": {"kind", "variance"},
    "typeA": {"kind", "observations", "averagedReadings"},
    "typeASummary": {"kind", "standardDeviation", "variance", "averagedReadings"},
    "trapezoidal": {"kind", "halfWidth", "lower", "upper", "beta"},
    "curvilinearTrapezoid": {"kind", "halfWidth", "lower", "upper", "limitHalfWidth"},
    "influences": {"kind", "sensitivities"},
    "normal": {"kind", "expandedUncertainty", "coverageFactor"},
    "rectangular": {"kind", "halfWidth", "lower", "upper"},
    "triangular": {"kind", "halfWidth", "lower", "upper"},
    "uShaped": {"kind", "halfWidth", "lower", "upper"},
    "custom": {"kind", "halfWidth", "divisor"},
}
LIMIT_DIVISOR = {"rectangular": 3, "triangular": 6, "uShaped": 2}


def number(value, path, allow_infinity=False):
    if isinstance(value, bool) or value is None or isinstance(value, (list, dict)):
        raise OracleError("ERR_TYPE", path)
    if isinstance(value, (int, float)):
        value = repr(value)
    if not isinstance(value, str):
        raise OracleError("ERR_TYPE", path)
    if allow_infinity and value in ("Infinity", "inf"):
        return None
    if not NUMBER_TEXT.match(value):
        raise OracleError("ERR_NUMBER_FORMAT", path, value=value)
    digits = len(re.sub(r"[eE].*$", "", value).replace(".", "").lstrip("+-"))
    if digits > MAX_LITERAL_DIGITS:
        raise OracleError("ERR_LIMIT", path, limit="literal digits")
    return Fraction(Decimal(value))


def check_fields(obj, allowed, path):
    if not isinstance(obj, dict):
        raise OracleError("ERR_TYPE", path)
    for key in obj:
        if key not in allowed:
            raise OracleError("ERR_UNKNOWN_FIELD", f"{path}.{key}")


def nonneg(value, path):
    if value < 0:
        raise OracleError("ERR_RANGE", path)
    return value


class Quantity:
    def __init__(self, symbol):
        self.symbol = symbol
        self.estimate = None
        self.variance = None
        self.dof = None
        self.sensitivity = None
        self.kind = None
        self.sensitivities = None
        self.shape = None


def read_quantity(symbol, spec, path):
    check_fields(spec, QUANTITY_FIELDS, path)
    q = Quantity(symbol)
    if "source" not in spec:
        raise OracleError("ERR_MISSING_FIELD", f"{path}.source")
    src = spec["source"]
    if not isinstance(src, dict) or "kind" not in src:
        raise OracleError("ERR_MISSING_FIELD", f"{path}.source.kind")
    kind = src["kind"]
    if kind not in SOURCE_FIELDS:
        raise OracleError("ERR_UNKNOWN_SOURCE", f"{path}.source.kind", kind=kind)
    check_fields(src, SOURCE_FIELDS[kind], f"{path}.source")
    q.kind = kind
    sp = f"{path}.source"

    def req(name):
        if name not in src:
            raise OracleError("ERR_MISSING_FIELD", f"{sp}.{name}")
        return number(src[name], f"{sp}.{name}")

    estimate = number(spec["estimate"], f"{path}.estimate") if "estimate" in spec else None
    dof = None
    if kind == "influences":
        # A stated result (SPEC 4.1): its variance and degrees of freedom are
        # its influences'; the caller writes it into the formula.
        raw_c = src.get("sensitivities")
        if not isinstance(raw_c, dict) or not raw_c:
            raise OracleError("ERR_MISSING_FIELD", f"{sp}.sensitivities")
        q.sensitivities = {k: number(v, f"{sp}.sensitivities.{k}") for k, v in raw_c.items()}
        if estimate is None:
            raise OracleError("ERR_MISSING_FIELD", f"{path}.estimate")
        q.estimate = estimate
        q.variance = None
        return q
    if kind == "standardUncertainty":
        q.variance = nonneg(req("u"), f"{sp}.u") ** 2
    elif kind == "standardVariance":
        q.variance = nonneg(req("variance"), f"{sp}.variance")
    elif kind == "typeASummary":
        if "standardDeviation" in src:
            s = nonneg(req("standardDeviation"), f"{sp}.standardDeviation")
            one = s * s
        else:
            one = nonneg(req("variance"), f"{sp}.variance")
        m = int(req("averagedReadings"))
        q.variance = rn34.check_size(one / m, path)
        if "degreesOfFreedom" not in spec:
            raise OracleError("ERR_MISSING_FIELD", f"{path}.degreesOfFreedom")
    elif kind in ("trapezoidal", "curvilinearTrapezoid"):
        if "halfWidth" in src:
            a = nonneg(req("halfWidth"), f"{sp}.halfWidth")
        else:
            lo, hi = req("lower"), req("upper")
            a = rn34.check_size((hi - lo) / 2, f"{sp}")
        if kind == "trapezoidal":
            beta = req("beta")
            # GUM 4.3.9 Eq. (9a); JCGM 101 6.4.4.3.
            q.variance = a * a * (1 + beta * beta) / 6
            q.shape = {"beta": beta}
        else:
            d = nonneg(req("limitHalfWidth"), f"{sp}.limitHalfWidth")
            # JCGM 101 6.4.3.3: (b − a)²/12 + d²/9.
            q.variance = a * a / 3 + d * d / 9
            q.shape = {"a": a, "d": d}
    elif kind == "typeA":
        obs = src.get("observations")
        if not isinstance(obs, list):
            raise OracleError("ERR_MISSING_FIELD", f"{sp}.observations")
        if len(obs) < 2:
            raise OracleError("ERR_RANGE", f"{sp}.observations", minimum=2)
        if len(obs) > MAX_OBSERVATIONS:
            raise OracleError("ERR_LIMIT", f"{sp}.observations")
        xs = [number(v, f"{sp}.observations[{i}]") for i, v in enumerate(obs)]
        n = len(xs)
        series = f"{path}.uncertainty.observations"
        mean = rn34.check_size(sum(xs) / n, series)
        s2 = rn34.check_size(sum((x - mean) ** 2 for x in xs) / (n - 1), series)
        m = int(number(src["averagedReadings"], f"{sp}.averagedReadings")) if "averagedReadings" in src else n
        q.variance = rn34.check_size(s2 / m, series)
        dof = Fraction(n - 1)
        if estimate is None and m == n:
            estimate = mean
    elif kind == "normal":
        U = nonneg(req("expandedUncertainty"), f"{sp}.expandedUncertainty")
        k = req("coverageFactor")
        if k <= 0:
            raise OracleError("ERR_RANGE", f"{sp}.coverageFactor")
        q.variance = (U / k) ** 2
    elif kind == "custom":
        a = nonneg(req("halfWidth"), f"{sp}.halfWidth")
        d = req("divisor")
        if d <= 0:
            raise OracleError("ERR_RANGE", f"{sp}.divisor")
        q.variance = (a / d) ** 2
    else:
        has_half = "halfWidth" in src
        has_limits = "lower" in src or "upper" in src
        if has_half == has_limits:
            raise OracleError("ERR_AMBIGUOUS_SOURCE", sp)
        if has_half:
            a = nonneg(req("halfWidth"), f"{sp}.halfWidth")
        else:
            lo, hi = req("lower"), req("upper")
            if hi < lo:
                raise OracleError("ERR_RANGE", f"{sp}.upper")
            a = rn34.check_size((hi - lo) / 2, f"{sp}")
        q.variance = a * a / LIMIT_DIVISOR[kind]
    rn34.check_size(q.variance, path)
    if estimate is None:
        raise OracleError("ERR_MISSING_FIELD", f"{path}.estimate")
    q.estimate = estimate
    if "degreesOfFreedom" in spec:
        given = number(spec["degreesOfFreedom"], f"{path}.degreesOfFreedom", allow_infinity=True)
        if given is not None and given <= 0:
            raise OracleError("ERR_RANGE", f"{path}.degreesOfFreedom")
        dof = given
    q.dof = dof
    if "sensitivity" in spec:
        q.sensitivity = number(spec["sensitivity"], f"{path}.sensitivity")
    return q


def is_psd(matrix):
    n = len(matrix)
    m = [row[:] for row in matrix]
    for k in range(n):
        p = m[k][k]
        if p < 0:
            return False
        if p == 0:
            if any(m[k][j] != 0 for j in range(n)):
                return False
            continue
        for i in range(k + 1, n):
            if m[i][k] != 0:
                f = m[i][k] / p
                for j in range(k, n):
                    m[i][j] -= f * m[k][j]
    return True


def read_pairs(items, field, value_field, symbols, path):
    if not isinstance(items, list):
        raise OracleError("ERR_TYPE", path)
    out = {}
    for i, item in enumerate(items):
        ip = f"{path}[{i}]"
        check_fields(item, {"a", "b", value_field}, ip)
        for need in ("a", "b", value_field):
            if need not in item:
                raise OracleError("ERR_MISSING_FIELD", f"{ip}.{need}")
        a, b = item["a"], item["b"]
        for s, nm in ((a, "a"), (b, "b")):
            if s not in symbols:
                raise OracleError("ERR_UNKNOWN_QUANTITY", f"{ip}.{nm}", symbol=s)
        if a == b:
            raise OracleError("ERR_SELF_PAIR", ip)
        key = frozenset((a, b))
        if key in out:
            raise OracleError("ERR_DUPLICATE_PAIR", ip)
        out[key] = (a, b, number(item[value_field], f"{ip}.{value_field}"))
    return out


DIGITS15 = decimal.Context(prec=15, rounding=decimal.ROUND_HALF_EVEN, Emin=decimal.MIN_EMIN, Emax=decimal.MAX_EMAX)


def digits15(x):
    d = Decimal(mpmath.nstr(x, 29))
    return rn34.decimal_text(DIGITS15.plus(d), DIGITS15)


DIGITS6 = decimal.Context(prec=6, rounding=decimal.ROUND_HALF_EVEN, Emin=decimal.MIN_EMIN, Emax=decimal.MAX_EMAX)


BIG = decimal.Context(prec=400, rounding=decimal.ROUND_HALF_EVEN, Emin=decimal.MIN_EMIN, Emax=decimal.MAX_EMAX)


def to_decimal(x):
    return Decimal(mpmath.nstr(x, 50))


def six_digits(d):
    if d == 0:
        return "0"
    return rn34.decimal_text(DIGITS6.plus(d), DIGITS6)


def six(x):
    if x is None:
        return None
    return six_digits(to_decimal(x))


def quantized(d, exponent):
    q = BIG.quantize(d, Decimal(1).scaleb(exponent))
    return q


FIGURE_KEYS = ("estimateShift", "variance", "standardUncertainty", "relativeIncrease")
DIGITS30 = decimal.Context(prec=30, rounding=decimal.ROUND_HALF_EVEN, Emin=decimal.MIN_EMIN, Emax=decimal.MAX_EMAX)


def figures(full):
    return {k: (None if full[k] is None else six(full[k])) for k in FIGURE_KEYS}


def thirty(x):
    d = Decimal(mpmath.nstr(x, 45))
    if d == 0:
        return "0"
    return rn34.decimal_text(DIGITS30.plus(d), DIGITS30)


def ulp_step(x, direction):
    return Fraction(math.nextafter(float(x), math.inf if direction > 0 else -math.inf))


def second_order(ast, names, estimates, variances, uc2, y, uc, exclude, kurtosis):
    import sympy

    try:
        est_r = {n: Fraction(float(estimates[n])) for n in names}
        sd_r = {n: Fraction(float(rn34.f_sqrt(variances[n]))) for n in names}
    except OverflowError:
        return {"available": False, "reason": "overflow"}
    constants = set(exclude) | {v for _, v in F.explicit_requirements(ast)}
    active = [n for n in names if variances[n] != 0 and n not in constants]
    syms = {n: sympy.Symbol(n) for n in names}
    expr = F.to_sympy(ast, syms, constants, est_r)
    order = [syms[n] for n in names]
    cache = {}

    def deriv(*vs):
        if vs not in cache:
            e = expr
            for v in vs:
                e = sympy.diff(e, syms[v])
            cache[vs] = (e, sympy.lambdify(order, e, modules="mpmath"), None)
        return cache[vs]

    def evaluate(dps, xs, sds):
        with mp.workdps(dps):
            args = [mpf(xs[n].numerator) / xs[n].denominator for n in names]
            u2 = {n: (mpf(sds[n].numerator) / sds[n].denominator) ** 2 for n in names}

            def val(*vs):
                e, fn, _ = deriv(*vs)
                if e == 0:
                    return mpf(0)
                r = fn(*args)
                if isinstance(r, mpmath.mpc):
                    if abs(r.imag) > 0:
                        raise ValueError("complex")
                    r = r.real
                if not mpmath.isfinite(r):
                    raise ValueError("not finite")
                return mpf(r)

            shift = shift_abs = mpf(0)
            for i in active:
                t = val(i, i) * u2[i] / 2
                shift += t
                shift_abs += abs(t)
            excess = excess_abs = mpf(0)
            for i in active:
                fi = val(i)
                kappa = mpf(kurtosis[i].numerator) / kurtosis[i].denominator
                for j in active:
                    if i == j:
                        fii = val(i, i)
                        fiii = val(i, i, i)
                        t = ((kappa - 1) / 4 * fii * fii + kappa / 3 * fi * fiii) * u2[i] * u2[i]
                    else:
                        fij = val(i, j)
                        fijj = val(i, j, j)
                        t = (fij * fij / 2 + fi * fijj) * u2[i] * u2[j]
                    excess += t
                    excess_abs += abs(t)
            return shift, excess, shift_abs, excess_abs


    def zeroish(x, absum, dps):
        return abs(x) <= mpf(10) ** -(dps - 20) * absum

    def settle(xs, sds, schedule):
        previous = None
        for dps in schedule:
            cur = evaluate(dps, xs, sds)
            if previous is not None:
                good = True
                for k in (0, 1):
                    x, z = previous[k], cur[k]
                    scale = max(abs(x), abs(z))
                    zero_both = zeroish(x, previous[k + 2], schedule[schedule.index(dps) - 1]) and zeroish(z, cur[k + 2], dps)
                    if not zero_both and abs(x - z) > mpf(10) ** -32 * scale:
                        good = False
                if good:
                    out = []
                    for k in (0, 1):
                        out.append(mpf(0) if zeroish(cur[k], cur[k + 2], dps) else cur[k])
                    return out[0], out[1], dps
            previous = cur
        raise ValueError("working precision exhausted")

    def summarize(shift, excess, dps):
        with mp.workdps(dps):
            uc2w = mpf(uc2.numerator) / uc2.denominator
            u2sq = uc2w + excess
            out = {"estimateShift": shift, "variance": u2sq, "varianceIncrement": excess}
            if u2sq < 0:
                out["standardUncertainty"] = None
                out["relativeIncrease"] = None
            else:
                u2 = mpmath.sqrt(u2sq)
                out["standardUncertainty"] = u2
                if uc2 == 0:
                    out["relativeIncrease"] = None
                else:
                    ucm = mpmath.sqrt(uc2w)
                    out["relativeIncrease"] = excess / (ucm * (u2 + ucm))
            return out

    try:
        shift, excess, dps = settle(est_r, sd_r, [60, 120, 240, 480, 960])
    except (ValueError, ZeroDivisionError, TypeError) as exc:
        return {"available": False, "reason": f"undefined: {exc}"}
    full = summarize(shift, excess, dps + 20)
    with mp.workdps(dps + 20):
        ymp = mpf(y.numerator) / y.denominator
        out = dict(figures(full))
        out["available"] = True
        out["estimate"] = digits15(ymp + shift)
        out["exact30"] = {
            "estimateShift": thirty(full["estimateShift"]),
            "variance": thirty(full["variance"]),
            "standardUncertainty": None if full["standardUncertainty"] is None else thirty(full["standardUncertainty"]),
            "relativeIncrease": None if full["relativeIncrease"] is None else thirty(full["relativeIncrease"]),
            "varianceIncrement": thirty(full["varianceIncrement"]),
            "combinedVariance": rn34.text(uc2),
        }
        out["leftOut"] = sorted(constants)
    base = tuple(figures(full)[k] for k in FIGURE_KEYS)
    stable = True
    patterns = [(1, 1), (-1, -1), (1, -1), (-1, 1)]
    moves = [{n: p for n in names} for p in patterns]
    for n in active:
        for sx, su in patterns:
            moves.append({n: (sx, su)})
    try:
        for mv in moves:
            xs, sds = dict(est_r), dict(sd_r)
            for n, (sx, su) in mv.items():
                xs[n] = ulp_step(est_r[n], sx)
                sds[n] = ulp_step(sd_r[n], su)
            s2, e2, d2 = settle(xs, sds, [60, 120, 240, 480])
            pert = summarize(s2, e2, d2 + 20)
            if tuple(figures(pert)[k] for k in FIGURE_KEYS) != base:
                stable = False
                break
    except (ValueError, ZeroDivisionError, TypeError, OverflowError):
        stable = False
    out["binary64Stable"] = stable
    out["precisionRefusal"] = precision_refusal(ast, expr, order, names, active, est_r, sd_r, constants, deriv)
    return out


def second_order_correlated(ast, names, estimates, V, idx, uc2, y, exclude, kurtosis):
    """The second-order pair for inputs joined by relationships (contract 1.3,
    SPEC 6), derived here from the fourth moments, not from a factor of V.

    With d = X - x of zero mean and covariance V, B = (1/2) sum H_ij d_i d_j
    and C = (1/6) sum T_ijk d_i d_j d_k:

        y2 - y = (1/2) sum_ij H_ij V_ij                               (GUM H.10)
        u2^2 - u_c^2 = Var B + 2 E[A C]
                     = (1/4) sum H_ij H_kl (M4_ijkl - V_ij V_kl) + (1/3) sum g_a T_bcd M4_abcd

    with M4 the fourth moment E[d_a d_b d_c d_d]. The correlated inputs are
    jointly normal (the engine's reading), so by Isserlis' theorem M4 = V_ab
    V_cd + V_ac V_bd + V_ad V_bc, except for an independent input i, whose
    fourth moment is k_i V_ii^2. Expanding the symmetric sums over the
    non-zero entries of V:

        Var B   = (1/2) sum_(i,k) sum_(j,l) H_ij H_kl V_ik V_jl + (1/4) sum_i (k_i - 3) V_ii^2 H_ii^2
        2E[A C] = sum_(a,b) sum_(c,d) g_a V_ab T_bcd V_cd + (1/3) sum_i (k_i - 3) V_ii^2 g_i T_iii

    (the sums over pairs (i,k), (j,l), (a,b), (c,d) run over the entries of V
    that are not zero, both orders). With V diagonal this is the independent
    formula of second_order(), which the oracle keeps for that case.

    The inputs are the binary64 numbers the engine reads: estimates, the
    covariances of the correlated inputs (their variances on the diagonal)
    and the squares of the standard uncertainties of the others."""
    import sympy

    try:
        est_r = {n: Fraction(float(estimates[n])) for n in names}
    except OverflowError:
        return {"available": False, "reason": "overflow"}
    grouped = {n for n in names if any(V[idx[n]][idx[m]] != 0 for m in names if m != n)}
    constants = set(exclude) | {v for _, v in F.explicit_requirements(ast)}
    active = [n for n in names if V[idx[n]][idx[n]] != 0 and n not in constants]
    Vr = {}
    try:
        for a in active:
            for b in active:
                value = V[idx[a]][idx[b]]
                if value == 0:
                    continue
                if a in grouped or b in grouped:
                    Vr[(a, b)] = Fraction(float(value))
                else:
                    Vr[(a, b)] = Fraction(float(rn34.f_sqrt(value))) ** 2
    except OverflowError:
        return {"available": False, "reason": "overflow"}
    syms = {n: sympy.Symbol(n) for n in names}
    expr = F.to_sympy(ast, syms, constants, est_r)
    order = [syms[n] for n in names]
    cache = {}

    def deriv(*vs):
        key = tuple(sorted(vs))
        if key not in cache:
            e = expr
            for v in key:
                e = sympy.diff(e, syms[v])
            cache[key] = (e, sympy.lambdify(order, e, modules="mpmath"), None)
        return cache[key]

    pairs = list(Vr)

    def evaluate(dps):
        with mp.workdps(dps):
            args = [mpf(est_r[n].numerator) / est_r[n].denominator for n in names]
            v = {k: mpf(x.numerator) / x.denominator for k, x in Vr.items()}
            values = {}

            def val(*vs):
                key = tuple(sorted(vs))
                if key in values:
                    return values[key]
                e, fn, _ = deriv(*vs)
                if e == 0:
                    r = mpf(0)
                else:
                    r = fn(*args)
                    if isinstance(r, mpmath.mpc):
                        if abs(r.imag) > 0:
                            raise ValueError("complex")
                        r = r.real
                    if not mpmath.isfinite(r):
                        raise ValueError("not finite")
                    r = mpf(r)
                values[key] = r
                return r

            shift = shift_abs = mpf(0)
            for (i, j) in pairs:
                t = val(i, j) * v[(i, j)] / 2
                shift += t
                shift_abs += abs(t)
            excess = excess_abs = mpf(0)
            for (i, k) in pairs:
                for (j, l) in pairs:
                    t = val(i, j) * val(k, l) * v[(i, k)] * v[(j, l)] / 2
                    excess += t
                    excess_abs += abs(t)
            for (a, b) in pairs:
                ga = val(a)
                if ga == 0:
                    continue
                for (c, d) in pairs:
                    t = ga * v[(a, b)] * val(b, c, d) * v[(c, d)]
                    excess += t
                    excess_abs += abs(t)
            for i in active:
                if i in grouped:
                    continue
                kappa = mpf(kurtosis[i].numerator) / kurtosis[i].denominator
                vii = v[(i, i)]
                t = (kappa - 3) * vii * vii * (val(i, i) ** 2 / 4 + val(i) * val(i, i, i) / 3)
                excess += t
                excess_abs += abs(t)
            return shift, excess, shift_abs, excess_abs

    def zeroish(x, absum, dps):
        return abs(x) <= mpf(10) ** -(dps - 20) * absum

    previous = None
    result = None
    try:
        for dps in [60, 120, 240, 480, 960]:
            cur = evaluate(dps)
            if previous is not None:
                good = True
                for k in (0, 1):
                    x, z = previous[0][k], cur[k]
                    scale = max(abs(x), abs(z))
                    zero_both = zeroish(x, previous[0][k + 2], previous[1]) and zeroish(z, cur[k + 2], dps)
                    if not zero_both and abs(x - z) > mpf(10) ** -32 * scale:
                        good = False
                if good:
                    result = [mpf(0) if zeroish(cur[k], cur[k + 2], dps) else cur[k] for k in (0, 1)] + [dps]
                    break
            previous = (cur, dps)
    except (ValueError, ZeroDivisionError, TypeError) as exc:
        return {"available": False, "reason": f"undefined: {exc}"}
    if result is None:
        return {"available": False, "reason": "undefined: working precision exhausted"}
    shift, excess, dps = result
    with mp.workdps(dps + 20):
        uc2w = mpf(uc2.numerator) / uc2.denominator
        u2sq = uc2w + excess
        full = {"estimateShift": shift, "variance": u2sq, "varianceIncrement": excess}
        if u2sq < 0:
            full["standardUncertainty"] = None
            full["relativeIncrease"] = None
        else:
            u2 = mpmath.sqrt(u2sq)
            full["standardUncertainty"] = u2
            full["relativeIncrease"] = None if uc2 == 0 else excess / (mpmath.sqrt(uc2w) * (u2 + mpmath.sqrt(uc2w)))
        ymp = mpf(y.numerator) / y.denominator
        out = dict(figures(full))
        out["available"] = True
        out["estimate"] = digits15(ymp + shift)
        out["exact30"] = {
            "estimateShift": thirty(full["estimateShift"]),
            "variance": thirty(full["variance"]),
            "standardUncertainty": None if full["standardUncertainty"] is None else thirty(full["standardUncertainty"]),
            "relativeIncrease": None if full["relativeIncrease"] is None else thirty(full["relativeIncrease"]),
            "varianceIncrement": thirty(full["varianceIncrement"]),
            "combinedVariance": rn34.text(uc2),
        }
        out["leftOut"] = sorted(constants)
    # Neither the stability check of second_order() (which moves the inputs
    # one ulp) nor its refusal check is made for correlated inputs: the
    # engine's bounds decide, and the comparison is at the engine's quantum.
    out["binary64Stable"] = True
    out["precisionRefusal"] = None
    out["correlated"] = True
    return out


def fdual(node, env, var, constants, exact_env):
    k = node[0]
    if k == "num":
        return float(node[1]), 0.0
    if k == "var":
        return env[node[1]], (1.0 if node[1] == var and node[1] not in constants else 0.0)
    if k == "neg":
        v, d = fdual(node[1], env, var, constants, exact_env)
        return -v, -d
    if k == "bin":
        op = node[1]
        a, da = fdual(node[2], env, var, constants, exact_env)
        b, db = fdual(node[3], env, var, constants, exact_env)
        if op == "+":
            return a + b, da + db
        if op == "-":
            return a - b, da - db
        if op == "*":
            return a * b, da * b + a * db
        if op == "/":
            q = a / b
            return q, ((da - q * db) / b if (da != 0 or db != 0) else 0.0)
        if b.is_integer():
            n = int(b)
            v = a**n
            d = 0.0
            if da != 0 and n != 0:
                d = n * a ** (n - 1) * da
            if db != 0:
                d += v * math.log(a) * db
            return v, d
        pw = math.pow(a, b)
        inner = 0.0
        if da != 0:
            inner = b * da / a
        if db != 0:
            inner += math.log(a) * db
        return pw, (pw * inner if inner != 0 else 0.0)
    name, args = node[1], node[2]
    if name in F.NONSMOOTH:
        return float(F.ev(node, exact_env)), 0.0
    if name == "pi":
        return math.pi, 0.0
    u, du = fdual(args[0], env, var, constants, exact_env)
    if name == "sqrt":
        v = math.sqrt(u)
        return v, (du / (2 * v) if du != 0 else 0.0)
    if name == "exp":
        v = math.exp(u)
        return v, v * du
    if name == "log":
        return math.log(u), (du / u if du != 0 else 0.0)
    if name == "log10":
        return math.log10(u), (du / (u * math.log(10)) if du != 0 else 0.0)
    if name == "sin":
        return math.sin(u), math.cos(u) * du
    if name == "cos":
        return math.cos(u), -math.sin(u) * du
    if name == "tan":
        v = math.tan(u)
        return v, (1 + v * v) * du
    if name == "asin":
        return math.asin(u), (du / math.sqrt(1 - u * u) if du != 0 else 0.0)
    if name == "acos":
        return math.acos(u), (-du / math.sqrt(1 - u * u) if du != 0 else 0.0)
    if name == "atan":
        return math.atan(u), du / (1 + u * u)
    raise AssertionError(name)


def precision_refusal(ast, expr, order, names, active, est_r, sd_r, constants, deriv):
    import sympy

    try:
        with mp.workdps(80):
            margs = [mpf(est_r[n].numerator) / est_r[n].denominator for n in names]
            y_exact = sympy.lambdify(order, expr, modules="mpmath")(*margs)
            if isinstance(y_exact, mpmath.mpc):
                return True
            gs = {}
            for i in active:
                e, _, _ = deriv(i)
                d = sympy.lambdify(order, e, modules="mpmath")(*margs) if e != 0 else mpf(0)
                gs[i] = d * (mpf(sd_r[i].numerator) / sd_r[i].denominator)
            G = max((abs(g) for g in gs.values()), default=mpf(0))
            S = max(abs(y_exact), G)
            env = {n: float(est_r[n]) for n in names}
            y64, _ = fdual(ast, env, None, constants, est_r)
            g64 = {}
            for i in active:
                _, d = fdual(ast, env, i, constants, est_r)
                g64[i] = d * float(sd_r[i])
            if S == 0:
                if y64 != 0:
                    return True
            elif abs(mpf(y64) - y_exact) > mpf(10) ** -9 * S:
                return True
            for i in active:
                if G == 0:
                    if g64[i] != 0:
                        return True
                elif abs(mpf(g64[i]) - gs[i]) > mpf(10) ** -9 * G:
                    return True
        return False
    except (ValueError, OverflowError, ZeroDivisionError, TypeError):
        return True


def kurtosis_of(q):
    bounded = {"rectangular": Fraction(9, 5), "triangular": Fraction(12, 5), "uShaped": Fraction(3, 2)}
    if q.kind in bounded:
        return bounded[q.kind]
    if q.kind == "trapezoidal" and q.variance:
        # The sum of two rectangular variables of half-widths a(1 ± β)/2
        # (GUM 4.3.9 Note 2): fourth cumulants −2a_i⁴/15 add.
        beta = q.shape["beta"]
        a = Fraction(1)
        h1, h2 = a * (1 + beta) / 2, a * (1 - beta) / 2
        var = (h1 * h1 + h2 * h2) / 3
        k4 = -Fraction(2, 15) * (h1**4 + h2**4)
        return 3 + k4 / (var * var)
    if q.kind == "curvilinearTrapezoid" and q.variance:
        # JCGM 101 6.4.3.4: x + H·U, H uniform on [a − d, a + d], U on [−1, 1].
        a, d = q.shape["a"], q.shape["d"]
        if d == 0:
            return Fraction(9, 5)
        eh4 = ((a + d) ** 5 - (a - d) ** 5) / (10 * d)
        eh2 = ((a + d) ** 3 - (a - d) ** 3) / (6 * d)
        return (eh4 / 5) / ((eh2 / 3) ** 2)
    if q.kind in ("standardUncertainty", "standardVariance", "normal", "typeA", "typeASummary") and q.dof is not None and q.dof > 4:
        return 3 + Fraction(6) / (q.dof - 4)
    return Fraction(3)


def utf16_key(s):
    return s.encode("utf-16-be")


PSD_TOLERANCE = mpf(10) ** -30
PSD_BORDERLINE = mpf(10) ** -33


def correlation_entries(names, quantities, corr, cov):
    active = sorted((nm for nm in names if quantities[nm].variance != 0), key=utf16_key)
    pos = {nm: i for i, nm in enumerate(active)}
    n = len(active)
    entries = {}
    for a, b, r in corr.values():
        if a in pos and b in pos:
            entries[(pos[a], pos[b])] = r
    for a, b, c_ in cov.values():
        if a in pos and b in pos:
            entries[(pos[a], pos[b])] = rn34.f_ratio_sqrt(c_, quantities[a].variance * quantities[b].variance)
    return active, entries


def leading_failure(active, entries):
    n = len(active)
    with mp.workdps(80):
        R = mp.eye(n)
        for (i, j), r in entries.items():
            R[i, j] = R[j, i] = mpf(r.numerator) / r.denominator
        lam_all = None
        for m in range(2, n + 1):
            block = R[:m, :m] if False else mp.matrix([[R[i, j] for j in range(m)] for i in range(m)])
            lam = min(mp.eigsy(block, eigvals_only=True))
            if m == n:
                lam_all = lam
            if lam < -PSD_TOLERANCE:
                return active[m - 1], lam
        return None, (lam_all if lam_all is not None else mpf(1))


def min_eigenvalue(names, idx, quantities, corr, cov):
    if not corr and not cov:
        return mpf(0)
    active, entries = correlation_entries(names, quantities, corr, cov)
    if len(active) < 2:
        return mpf(0)
    with mp.workdps(80):
        n = len(active)
        R = mp.eye(n)
        for (i, j), r in entries.items():
            R[i, j] = R[j, i] = mpf(r.numerator) / r.denominator
        return min(mp.eigsy(R, eigvals_only=True))


WELCH_FORMS = []
SECOND_ORDER = [True]


def welch(c, V, dofs):
    n = len(c)
    inv = [Fraction(0) if d is None else 1 / d for d in dofs]
    contributions = [c[i] * sum(V[i][j] * c[j] for j in range(n)) for i in range(n)]
    den = Fraction(0)
    for i in range(n):
        den += contributions[i] ** 2 * inv[i]
    for i in range(n):
        for j in range(i + 1, n):
            if V[i][j] != 0:
                den += V[i][j] ** 2 * c[i] ** 2 * c[j] ** 2 * inv[i] * inv[j] / 2
    return den


def welch_expanded(c, V, dofs):
    n = len(c)
    inv = [Fraction(0) if d is None else 1 / d for d in dofs]
    den = Fraction(0)
    for i in range(n):
        den += (c[i] ** 4) * V[i][i] ** 2 * inv[i]
    for i in range(n):
        for j in range(i + 1, n):
            cv = c[i] * c[j] * V[i][j]
            if cv == 0 and V[i][j] == 0:
                continue
            bi2 = c[i] ** 2 * V[i][i]
            bj2 = c[j] ** 2 * V[j][j]
            sq = V[i][j] ** 2 * c[i] ** 2 * c[j] ** 2
            den += sq * (inv[i] + inv[j] + inv[i] * inv[j] / 2)
            den += 2 * cv * (bi2 * inv[i] + bj2 * inv[j])
    for i in range(n):
        if inv[i] == 0:
            continue
        for j in range(n):
            if j == i or V[i][j] == 0:
                continue
            for k in range(j + 1, n):
                if k == i or V[i][k] == 0:
                    continue
                den += 2 * c[i] ** 2 * c[j] * c[k] * V[i][j] * V[i][k] * inv[i]
    return den


def evaluate_case(case):
    stage = [None]
    try:
        return evaluate_staged(case, stage)
    except OracleError as e:
        if e.path is None and stage[0]:
            e.path = stage[0]
        raise


def evaluate_staged(case, stage):
    check_fields(case, CASE_FIELDS, "input")
    for need in ("formula", "quantities"):
        if need not in case:
            raise OracleError("ERR_MISSING_FIELD", f"input.{need}")
    if not isinstance(case["formula"], str):
        raise OracleError("ERR_TYPE", "input.formula")
    raw = case["quantities"]
    if not isinstance(raw, dict) or not raw:
        raise OracleError("ERR_TYPE", "input.quantities")
    if len(raw) > MAX_QUANTITIES:
        raise OracleError("ERR_LIMIT", "input.quantities")
    names = list(raw)
    for nm in names:
        if not IDENT.match(nm):
            raise OracleError("ERR_IDENTIFIER", f"input.quantities.{nm}")
    quantities = {nm: read_quantity(nm, raw[nm], f"input.quantities.{nm}") for nm in names}
    formula_path = case.get("_path", "input.formula")
    ast = case["_ast"] if "_ast" in case else F.parse(case["formula"], case.get("_limits"))
    unknown = sorted({v for v in F.variables(ast) if v not in quantities}, key=utf16_key)
    if unknown:
        raise OracleError("ERR_MISSING_QUANTITY", formula_path, symbol=unknown[0], identifier=unknown[0], identifiers=unknown)
    used = set(F.variables(ast))
    stated = [nm for nm in names if quantities[nm].kind == "influences"]
    for nm in stated:
        if nm in used:
            used |= set(quantities[nm].sensitivities)
    for nm in names:
        if nm not in used and quantities[nm].sensitivity is None:
            raise OracleError("ERR_UNUSED_QUANTITY", f"input.quantities.{nm}", symbol=nm)
    if stated:
        # A stated result is y + Σ c_i·(X_i − x_i) (SPEC 4.1), written into
        # the formula; the budget is over the elementary quantities.
        ast = substitute(ast, {nm: linear_ast(quantities[nm], quantities) for nm in stated})
        names = [nm for nm in names if nm not in stated]
        quantities = {nm: quantities[nm] for nm in names}
    for fname, v in F.explicit_requirements(ast):
        if quantities[v].sensitivity is None:
            raise OracleError("ERR_NONSMOOTH", f"input.quantities.{v}", function=fname, quantity=v)
    idx = {nm: i for i, nm in enumerate(names)}
    n = len(names)
    V = [[Fraction(0)] * n for _ in range(n)]
    for nm in names:
        V[idx[nm]][idx[nm]] = quantities[nm].variance
    corr = read_pairs(case.get("correlations", []), "correlations", "r", quantities, "input.correlations")
    cov = read_pairs(case.get("covariances", []), "covariances", "covariance", quantities, "input.covariances")
    for key in corr:
        if key in cov:
            raise OracleError("ERR_DUPLICATE_PAIR", "input.covariances")
    for key, (a, b, r) in corr.items():
        if abs(r) > 1:
            raise OracleError("ERR_RANGE", "input.correlations")
        i, j = idx[a], idx[b]
        scale = rn34.f_sqrt(quantities[a].variance * quantities[b].variance)
        V[i][j] = V[j][i] = r * scale
    for key, (a, b, c_) in cov.items():
        i, j = idx[a], idx[b]
        va, vb = quantities[a].variance, quantities[b].variance
        if c_ * c_ > va * vb or ((va == 0 or vb == 0) and c_ != 0):
            raise OracleError("ERR_INVALID_COVARIANCE", "input.covariances", first=a, second=b)
        V[i][j] = V[j][i] = c_
    if corr or cov:
        active, entries = correlation_entries(names, quantities, corr, cov)
        failing, _ = leading_failure(active, entries)
        if failing is not None:
            raise OracleError("ERR_NOT_POSITIVE_SEMIDEFINITE", "input.relationships", symbol=failing)
    correlated = bool(corr or cov)

    p_given = "coverageProbability" in case
    k_given = "coverageFactor" in case
    if p_given and k_given:
        raise OracleError("ERR_AMBIGUOUS_COVERAGE", "input.coverageFactor")
    if not p_given and not k_given:
        raise OracleError("ERR_MISSING_ONE_OF", "input", fields="coverageProbability,coverageFactor")
    p = None
    k_fixed = None
    if k_given:
        k_fixed = number(case["coverageFactor"], "input.coverageFactor")
        if k_fixed <= 0:
            raise OracleError("ERR_RANGE", "input.coverageFactor")
    else:
        p = number(case["coverageProbability"], "input.coverageProbability")
        if not (0 < p < 1):
            raise OracleError("ERR_RANGE", "input.coverageProbability")
    rule = case.get("degreesOfFreedomRule")
    if p is not None and rule not in ("truncated", "fractional"):
        raise OracleError("ERR_MISSING_FIELD", "input.degreesOfFreedomRule", field="degreesOfFreedomRule")

    est = {nm: quantities[nm].estimate for nm in names}
    explicit = {nm: quantities[nm].sensitivity for nm in names if quantities[nm].sensitivity is not None}
    y_exact, coeff = F.evaluate_with_sensitivities(ast, est, names, explicit)
    y = y_exact
    c = [coeff[nm] for nm in names]
    stage[0] = "input"
    uc2 = Fraction(0)
    for i in range(n):
        for j in range(n):
            if V[i][j] != 0 and c[i] != 0 and c[j] != 0:
                uc2 = rn34.check_size(uc2 + rn34.check_size(rn34.check_size(c[i] * c[j]) * V[i][j]))
    if uc2 < 0:
        order = sorted(range(n), key=lambda i: utf16_key(names[i]))
        for i in order:
            if c[i] * sum(V[i][j] * c[j] for j in range(n)) < 0:
                raise OracleError("ERR_NOT_POSITIVE_SEMIDEFINITE", "input.relationships", symbol=names[i])
        raise OracleError("ERR_NOT_POSITIVE_SEMIDEFINITE", "input.relationships", symbol=names[0])
    uc = rn34.f_sqrt(uc2)
    dofs = [quantities[nm].dof for nm in names]
    diagnostics = []
    if uc2 == 0:
        nu_eff = None
        diagnostics.append({"code": "ZERO_COMBINED_UNCERTAINTY", "severity": "warning"})
    else:
        den = welch(c, V, dofs)
        expanded = welch_expanded(c, V, dofs)
        WELCH_FORMS[:] = [den, expanded]
        if den != expanded:
            raise AssertionError("generalized Welch-Satterthwaite forms disagree")
        nu_eff = None if den == 0 else uc2 * uc2 / den
    nu_rounded = None if nu_eff is None else rn34.round34(nu_eff)
    if nu_rounded is not None and nu_rounded < 1:
        diagnostics.append({"code": "EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE", "severity": "warning"})
    coverage_nu = coverage_degrees_of_freedom(nu_rounded, rule) if k_fixed is None else None
    stage[0] = "input.coverageFactor" if k_fixed is not None else "input.coverageProbability"
    if k_fixed is not None:
        k = k_fixed
        kind = "fixed"
    else:
        k = rn34.quantile_rn34(p, coverage_nu)
        kind = "normal" if coverage_nu is None else "student"
    U = rn34.round34(k * uc)
    stage[0] = "input"

    budget = []
    Vc = [sum(V[i][j] * c[j] for j in range(n)) for i in range(n)]
    for i, nm in enumerate(names):
        contribution = c[i] * Vc[i]
        share = None if uc2 == 0 else contribution / uc2
        budget.append(
            {
                "symbol": nm,
                "kind": quantities[nm].kind,
                "estimate": rn34.text(est[nm]),
                "variance": rn34.text(V[i][i]),
                "standardUncertainty": rn34.text(rn34.f_sqrt(V[i][i])),
                "degreesOfFreedom": "Infinity" if dofs[i] is None else rn34.text(dofs[i]),
                "sensitivity": rn34.text(c[i]),
                "contribution": rn34.text(contribution),
                "share": None if share is None else rn34.text(share),
            }
        )
    variances = {nm: V[idx[nm]][idx[nm]] for nm in names}
    independent = not correlated
    kurtoses = {nm: kurtosis_of(quantities[nm]) for nm in names}
    if not SECOND_ORDER[0]:
        so = {"available": False, "reason": "not asked"}
    elif independent:
        so = second_order(ast, names, est, variances, uc2, y, uc, set(explicit), kurtoses)
    else:
        so = second_order_correlated(ast, names, est, V, idx, uc2, y, set(explicit), kurtoses)
    so["independent"] = independent

    result = {
        "estimate": rn34.text(y),
        "combinedVariance": rn34.text(uc2),
        "standardUncertainty": rn34.text(uc),
        "effectiveDegreesOfFreedom": "Infinity" if nu_eff is None else rn34.text(nu_eff),
        "coverage": {
            "kind": kind,
            "probability": None if p is None else rn34.text(p),
            "factor": rn34.text(k),
            "degreesOfFreedom": None if k_fixed is not None else ("Infinity" if coverage_nu is None else rn34.text(coverage_nu)),
        },
        "dominant": dominant_contribution(names, quantities, c, V, uc2, p),
        "expandedUncertainty": rn34.text(U),
        "budget": budget,
        "secondOrder": so,
        "diagnostics": diagnostics,
    }
    exact = {
        "combinedVariance": f"{uc2.numerator}/{uc2.denominator}",
        "effectiveDegreesOfFreedom": None if nu_eff is None else f"{nu_eff.numerator}/{nu_eff.denominator}",
    }
    if len(exact["combinedVariance"]) + len(exact["effectiveDegreesOfFreedom"] or "") < 300:
        result["exact"] = exact
    # What a joint evaluation needs: the exact sensitivities and variances.
    result["_c"] = dict(zip(names, c))
    result["_uc2"] = uc2
    return result


def substitute(node, mapping):
    """The tree with each variable in `mapping` replaced by its tree."""
    k = node[0]
    if k == "var":
        return mapping.get(node[1], node)
    if k == "num":
        return node
    if k == "neg":
        return ("neg", substitute(node[1], mapping))
    if k == "bin":
        return ("bin", node[1], substitute(node[2], mapping), substitute(node[3], mapping))
    return ("call", node[1], tuple(substitute(a, mapping) for a in node[2]))


def linear_ast(q, quantities):
    """y + Σ c_i·(X_i − x_i) for a quantity stated by its influences, the
    terms in UTF-16 order of their symbols, summed from the left."""
    terms = None
    for name in sorted(q.sensitivities, key=utf16_key):
        x = quantities[name].estimate
        term = ("bin", "*", ("num", q.sensitivities[name]), ("bin", "-", ("var", name), ("num", x)))
        terms = term if terms is None else ("bin", "+", terms, term)
    return ("bin", "+", ("num", q.estimate), terms)


def coverage_degrees_of_freedom(nu_rounded, rule):
    """The degrees of freedom k is taken at (SPEC 4.3): the reported nu_eff
    (RN34, None for infinite) under `fractional`; its integer part under
    `truncated` (EA-4/02 M:2022 E2 c), which no table has below 1, so that is
    refused, as the engine's contract states."""
    if rule == "fractional" or nu_rounded is None:
        return nu_rounded
    whole = Fraction(nu_rounded.numerator // nu_rounded.denominator)
    if whole < 1:
        raise OracleError("ERR_DEGREES_OF_FREEDOM_BELOW_ONE", "input.degreesOfFreedomRule", degreesOfFreedom=rn34.text(nu_rounded))
    return whole


BOUNDED = {"rectangular": "rectangular", "triangular": "triangular", "uShaped": "uShaped"}


def dominant_contribution(names, quantities, c, V, uc2, p):
    """EA-4/02 M:2022 S9.14 and EURAMET cg-18 B4, read for correlated terms
    (contract 1.3, SPEC 5): the dominant term is the input whose u_1^2 =
    g_i^2/v_i is the largest (g_i = c_i sum_j c_j V_ij its contribution, v_i =
    c_i^2 V_ii; with no relationship u_1^2 = v_i), the rest u_R^2 = u_c^2 -
    u_1^2 (at least zero), and it is named when its source is rectangular,
    triangular or U-shaped and u_R^2 <= (0.3 u_1)^2. Returns the parameters
    of DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION or None; with a coverage
    probability, the convolution's factor and the own factor's coverage too
    (contract 1.4)."""
    if uc2 <= 0:
        return None
    n = len(names)
    best = None
    for i, nm in enumerate(names):
        v = c[i] * c[i] * V[i][i]
        if v <= 0:
            continue
        g = c[i] * sum(V[i][j] * c[j] for j in range(n))
        explained = g * g / v
        if best is None or explained > best[1]:
            best = (i, explained, g)
    if best is None:
        return None
    i, explained, g = best
    nm = names[i]
    if quantities[nm].kind not in BOUNDED:
        return None
    rest = max(uc2 - explained, Fraction(0))
    if 100 * rest > 9 * explained:
        return None
    out = {
        "quantity": nm,
        "distribution": BOUNDED[quantities[nm].kind],
        "share": rn34.text(g / uc2),
        "ratio": rn34.text(rn34.f_sqrt(rest / explained)),
    }
    if p is not None:
        own = rn34.text(rn34.bounded_coverage_factor(quantities[nm].kind, p))
        out["coverageFactor"] = own
        # Contract 1.4: the convolution's factor at the ratio as written and
        # the coverage of the distribution's own factor there, from
        # make_convolution's mpmath references (closed forms for the
        # rectangular and triangular contributions, quadrature for the
        # U-shaped one, at two precisions that must agree).
        import make_convolution as conv

        shape = BOUNDED[quantities[nm].kind]
        out["convolutionCoverageFactor"] = conv.twice(conv.factor_mp, shape, rn34.text(p), out["ratio"])
        out["distributionFactorCoverage"] = conv.twice(conv.coverage_mp, shape, own, out["ratio"])
    return out


def run_case(case):
    cid = case.get("id") if isinstance(case, dict) else None
    try:
        return {"id": cid, "ok": True, "result": evaluate_case(case)}
    except OracleError as e:
        return {"id": cid, "ok": False, "error": e.as_dict()}
