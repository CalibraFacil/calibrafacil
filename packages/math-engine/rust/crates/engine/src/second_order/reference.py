"""Reference values for the second-order assessment, independent of the Rust code.

    uv run --with sympy --with mpmath python reference.py

writes, beside this file, the three tables the tests read:

  tables/coefficients.tsv  Taylor coefficients g0..g3 of every elementary function
                           at many points (sympy derivatives, 50 digits)
  tables/models.tsv        random models over the function list: every derivative
                           f_i f_ii f_iii f_ij f_aab f_abb and the results, from
                           sympy derivatives evaluated at 50 digits at the exact
                           binary64 value of every estimate and uncertainty
  tables/resolution.tsv    doubles, a quantum exponent q, and their text rounded to a
                           multiple of 10**q then to 6 digits (`resolution_text`); written
                           alone by `reference.py resolution`
  tables/text.tsv          doubles and their 6-significant-digit text, by Python's
                           decimal module (exact conversion, half-even)

and runs the exact-moment check of the kurtosis formula (`kurtosis_check`): the
variance of polynomial models of independent normal, rectangular, triangular and
arcsine inputs, from their exact moments, has an s^4 coefficient (s scales every
standard uncertainty) equal to the second-order terms of the formula with each
input's own kurtosis.

Everything is seeded: the tables are reproducible byte for byte.
"""

import itertools
import math
import random
import sys
from decimal import Context, Decimal, ROUND_HALF_EVEN
from fractions import Fraction
from pathlib import Path

import mpmath as mp
import sympy as sp

mp.mp.dps = 60
HERE = Path(__file__).resolve().parent
TABLES = HERE / "tables"
DIGITS = 50


def exact(value):
    return sp.Rational(Fraction(value))


def show(value):
    return mp.nstr(value, 25)


def num(value):
    value = sp.N(value, DIGITS)
    return mp.mpf(str(value))


def repr_float(x):
    return repr(float(x))


FUNCTIONS = {
    "exp": sp.exp,
    "log": sp.log,
    "log10": lambda a: sp.log(a) / sp.log(10),
    "sqrt": sp.sqrt,
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
    "asin": sp.asin,
    "acos": sp.acos,
    "atan": sp.atan,
}


def coefficient_table():
    x = sp.Symbol("x")
    rows = []
    points = {
        "exp": [-5.0, -1.5, -0.25, 0.0, 0.5, 2.0, 10.0, 50.0],
        "log": [1e-3, 0.1, 0.5, 1.0, 1.5, 3.0, 100.0, 1e5],
        "log10": [1e-3, 0.1, 0.5, 1.0, 1.5, 3.0, 100.0, 1e5],
        "sqrt": [0.01, 0.25, 1.0, 2.0, 9.5, 400.0],
        "sin": [-7.0, -2.0, -0.5, 0.0, 0.3, 1.5707963267948966, 3.0, 40.0],
        "cos": [-7.0, -2.0, -0.5, 0.0, 0.3, 1.5707963267948966, 3.0, 40.0],
        "tan": [-1.2, -0.4, 0.0, 0.1, 0.7, 1.4, 3.0, 1.5707963267948966],
        "asin": [-0.99, -0.7, -0.2, 0.0, 0.1, 0.5, 0.9, 0.999999],
        "acos": [-0.99, -0.7, -0.2, 0.0, 0.1, 0.5, 0.9, 0.999999],
        "atan": [-50.0, -3.0, -0.5, 0.0, 0.2, 1.0, 2.5, 1e3, 1e8],
    }
    for name, function in FUNCTIONS.items():
        expression = function(x)
        derivatives = [expression]
        for _ in range(3):
            derivatives.append(sp.diff(derivatives[-1], x))
        for a in points[name]:
            at = exact(a)
            values = []
            for order, d in enumerate(derivatives):
                values.append(num(d.subs(x, at)) / mp.factorial(order))
            rows.append((name, "", a, values))
    powers = [-3.0, -2.0, -1.0, -0.5, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.5, -2.5, 0.25, 7.0]
    for alpha in powers:
        expression = x ** exact(alpha)
        derivatives = [expression]
        for _ in range(3):
            derivatives.append(sp.diff(derivatives[-1], x))
        bases = [0.3, 1.0, 2.5, 10.0]
        if alpha == int(alpha):
            bases += [-0.5, -2.0, -3.0]
        for a in bases:
            at = exact(a)
            values = []
            for order, d in enumerate(derivatives):
                values.append(num(d.subs(x, at)) / mp.factorial(order))
            rows.append(("pow", repr_float(alpha), a, values))
    for alpha in [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 4.5, 5.5]:
        expression = x ** exact(alpha)
        values = []
        for order in range(4):
            d = sp.diff(expression, x, order) if order else expression
            values.append(num(sp.limit(d, x, 0, "+")) / mp.factorial(order))
        rows.append(("pow", repr_float(alpha), 0.0, values))
    with open(TABLES / "coefficients.tsv", "w") as out:
        for name, parameter, a, values in rows:
            out.write("\t".join([name, parameter, repr_float(a)] + [show(v) for v in values]) + "\n")
    return len(rows)


KURTOSIS = {
    "normal": Fraction(3),
    "rectangular": Fraction(9, 5),
    "triangular": Fraction(12, 5),
    "arcsine": Fraction(3, 2),
}


class Domain(Exception):
    pass


class Node:
    def __init__(self, kind, *args):
        self.kind = kind
        self.args = args

    def text(self):
        kind, args = self.kind, self.args
        if kind == "num":
            return args[1]
        if kind == "var":
            return args[0]
        if kind == "neg":
            return "(-" + args[0].text() + ")"
        if kind == "fn":
            return args[0] + "(" + args[1].text() + ")"
        symbol = {"add": "+", "sub": "-", "mul": "*", "div": "/", "pow": "^"}[kind]
        return "(" + args[0].text() + " " + symbol + " " + args[1].text() + ")"

    def sym(self, symbols):
        kind, args = self.kind, self.args
        if kind == "num":
            return exact(args[0])
        if kind == "var":
            return symbols[args[0]]
        if kind == "neg":
            return -args[0].sym(symbols)
        if kind == "fn":
            return FUNCTIONS[args[0]](args[1].sym(symbols))
        a, b = args[0].sym(symbols), args[1].sym(symbols)
        return {"add": a + b, "sub": a - b, "mul": a * b, "div": a / b, "pow": sp.Pow(a, b)}[kind]

    def value(self, env):
        """The value at `env`, as the engine computes it: every function
        and operation with its own domain, no simplification across nodes."""
        kind, args = self.kind, self.args
        if kind == "num":
            return mp.mpf(args[0])
        if kind == "var":
            return env[args[0]]
        if kind == "neg":
            return -args[0].value(env)
        if kind == "fn":
            x = args[1].value(env)
            name = args[0]
            if name == "sqrt" and x <= 0:
                raise Domain(name)
            if name in ("log", "log10") and x <= 0:
                raise Domain(name)
            if name in ("asin", "acos") and abs(x) >= 1:
                raise Domain(name)
            result = {"exp": mp.exp, "log": mp.log, "log10": mp.log10, "sqrt": mp.sqrt, "sin": mp.sin,
                      "cos": mp.cos, "tan": mp.tan, "asin": mp.asin, "acos": mp.acos, "atan": mp.atan}[name](x)
        else:
            a, b = args[0].value(env), args[1].value(env)
            if kind == "add":
                result = a + b
            elif kind == "sub":
                result = a - b
            elif kind == "mul":
                result = a * b
            elif kind == "div":
                if b == 0:
                    raise Domain("/")
                result = a / b
            else:
                if a == 0 and (b < 0 or (b != mp.floor(b) and b < 3)):
                    raise Domain("^")
                if a < 0 and b != mp.floor(b):
                    raise Domain("^")
                if a <= 0 and args[1].variables():
                    raise Domain("^")
                result = mp.power(a, b)
        if not mp.isfinite(result) or abs(result) > mp.mpf(10) ** 100:
            raise Domain("overflow")
        if result != 0 and abs(result) < mp.mpf(10) ** -100:
            raise Domain("underflow")
        return result

    def variables(self):
        if self.kind == "var":
            return {self.args[0]}
        if self.kind == "num":
            return set()
        out = set()
        for a in self.args:
            if isinstance(a, Node):
                out |= a.variables()
        return out

    def size(self):
        return 1 + sum(a.size() for a in self.args if isinstance(a, Node))


LITERALS = [(0.5, "0.5"), (1.5, "1.5"), (2.0, "2"), (3.0, "3"), (0.25, "0.25"), (2.5, "2.5"),
            (4.0, "4"), (0.75, "0.75"), (1.0, "1"), (5.0, "5"), (10.0, "10")]
POWER_EXPONENTS = [(2.0, "2"), (3.0, "3"), (4.0, "4"), (-1.0, "1"), (-2.0, "2"), (0.5, "0.5"),
                   (1.5, "1.5"), (2.5, "2.5"), (-0.5, "0.5"), (5.0, "5")]


def random_tree(rng, names, depth):
    if depth == 0 or rng.random() < 0.18:
        if rng.random() < 0.75:
            return Node("var", rng.choice(names))
        value, text = rng.choice(LITERALS)
        return Node("num", value, text)
    roll = rng.random()
    if roll < 0.40:
        kind = rng.choice(["add", "sub", "mul", "mul", "div"])
        return Node(kind, random_tree(rng, names, depth - 1), random_tree(rng, names, depth - 1))
    if roll < 0.55:
        value, text = rng.choice(POWER_EXPONENTS)
        exponent = Node("num", abs(value), text) if value >= 0 else Node("neg", Node("num", abs(value), text))
        return Node("pow", random_tree(rng, names, depth - 1), exponent)
    if roll < 0.60:
        return Node("pow", random_tree(rng, names, depth - 1), random_tree(rng, names, depth - 1))
    if roll < 0.64:
        value, text = rng.choice(LITERALS)
        return Node("pow", Node("num", value, text), random_tree(rng, names, depth - 1))
    if roll < 0.68:
        return Node("neg", random_tree(rng, names, depth - 1))
    return Node("fn", rng.choice(list(FUNCTIONS)), random_tree(rng, names, depth - 1))


def real_finite(function, arguments):
    try:
        value = function(*arguments)
    except (ZeroDivisionError, ValueError, OverflowError, TypeError):
        return None
    if isinstance(value, mp.mpc):
        if abs(value.imag) > mp.mpf(10) ** -40:
            return None
        value = value.real
    if not mp.isfinite(value):
        return None
    return value


def build_models(count, seed):
    rng = random.Random(seed)
    models = []
    attempts = 0
    while len(models) < count and attempts < count * 400:
        attempts += 1
        if attempts % 500 == 0:
            print("attempts", attempts, "accepted", len(models), file=sys.stderr, flush=True)
        n = rng.choice([1, 1, 2, 2, 3, 3, 4])
        names = ["x%d" % (i + 1) for i in range(n)]
        tree = random_tree(rng, names, rng.choice([2, 3, 3, 4]))
        used = sorted(tree.variables())
        if not used or tree.size() > 26 or "(" not in tree.text():
            continue
        if n >= 2 and len(used) < 2 and rng.random() < 0.85:
            continue
        symbols = {name: sp.Symbol(name) for name in names}
        inputs = []
        for name in names:
            estimate = round(rng.choice([1, 1, 1, -1]) * rng.uniform(0.2, 2.0), 2)
            u = round(rng.uniform(0.005, 0.2) * max(0.4, abs(estimate)), 4)
            if u <= 0:
                u = 0.005
            kappa = rng.choice(["normal", "normal", "normal", "rectangular", "triangular", "arcsine"])
            included = not (len(names) > 1 and rng.random() < 0.1)
            inputs.append((name, estimate, u, kappa, included))
        try:
            tree.value({n_: mp.mpf(e) for (n_, e, _, _, _) in inputs})
        except Domain:
            continue
        expression = tree.sym(symbols)
        arguments = [mp.mpf(e) for (_, e, _, _, _) in inputs]
        syms = [symbols[name] for name in names]

        def evaluate(expr):
            if expr.has(sp.zoo) or expr.has(sp.nan) or expr.has(sp.oo) or expr.has(-sp.oo):
                return None
            try:
                function = sp.lambdify(syms, expr, modules="mpmath")
            except Exception:
                return None
            return real_finite(function, arguments)

        value = evaluate(expression)
        if value is None or abs(value) > 1e7:
            continue
        active = [row for row in inputs if row[4] and row[0] in used]
        derivatives = {}
        good = True
        for row in active:
            a = symbols[row[0]]
            d1 = sp.diff(expression, a)
            d2 = sp.diff(d1, a)
            d3 = sp.diff(d2, a)
            for key, d in (("fi", d1), ("fii", d2), ("fiii", d3)):
                v = evaluate(d)
                if v is None or abs(v) > 1e9:
                    good = False
                    break
                derivatives[(key, row[0], None)] = v
            if not good:
                break
        if not good:
            continue
        for ra, rb in itertools.combinations(active, 2):
            a, b = symbols[ra[0]], symbols[rb[0]]
            fab = sp.diff(expression, a, b)
            faab = sp.diff(fab, a)
            fabb = sp.diff(fab, b)
            for key, d in (("fij", fab), ("faab", faab), ("fabb", fabb)):
                v = evaluate(d)
                if v is None or abs(v) > 1e9:
                    good = False
                    break
                derivatives[(key, ra[0], rb[0])] = v
            if not good:
                break
        if not good:
            continue
        if results(active, derivatives)[1] < mp.mpf(10) ** -18:
            continue
        models.append((tree.text(), inputs, active, derivatives))
    return models


def results(active, derivatives):
    first = mp.mpf(0)
    shift = mp.mpf(0)
    delta = mp.mpf(0)
    for name, estimate, u, kappa, _ in active:
        u = mp.mpf(Fraction(u).numerator) / mp.mpf(Fraction(u).denominator)
        k = mp.mpf(KURTOSIS[kappa].numerator) / mp.mpf(KURTOSIS[kappa].denominator)
        fi = derivatives[("fi", name, None)]
        fii = derivatives[("fii", name, None)]
        fiii = derivatives[("fiii", name, None)]
        first += fi ** 2 * u ** 2
        shift += fii * u ** 2 / 2
        delta += (fii ** 2 * (k - 1) / 4 + k / 3 * fi * fiii) * u ** 4
    for ra, rb in itertools.combinations(active, 2):
        ua = mp.mpf(Fraction(ra[2]).numerator) / mp.mpf(Fraction(ra[2]).denominator)
        ub = mp.mpf(Fraction(rb[2]).numerator) / mp.mpf(Fraction(rb[2]).denominator)
        fi = derivatives[("fi", ra[0], None)]
        fj = derivatives[("fi", rb[0], None)]
        fab = derivatives[("fij", ra[0], rb[0])]
        faab = derivatives[("faab", ra[0], rb[0])]
        fabb = derivatives[("fabb", ra[0], rb[0])]
        delta += (fab ** 2 + fi * fabb) * ua ** 2 * ub ** 2 + fj * faab * ua ** 2 * ub ** 2
    variance = first + delta
    u2 = mp.sqrt(variance) if variance >= 0 else None
    relative = (u2 / mp.sqrt(first) - 1) if (u2 is not None and first > 0) else None
    return shift, first, delta, variance, u2, relative


def write_models(models):
    with open(TABLES / "models.tsv", "w") as out:
        for index, (formula, inputs, active, derivatives) in enumerate(models):
            identifier = "m%03d" % index
            fields = ";".join(
                "%s,%s,%s,%s,%d" % (n, repr_float(e), repr_float(u), repr_float(float(KURTOSIS[k])), 1 if inc else 0)
                for (n, e, u, k, inc) in inputs
            )
            out.write("M\t%s\t%s\t%s\n" % (identifier, formula, fields))
            for (key, a, b), v in derivatives.items():
                out.write("D\t%s\t%s\t%s\t%s\t%s\n" % (identifier, key, a, b or "-", show(v)))
            shift, first, delta, variance, u2, relative = results(active, derivatives)
            out.write(
                "R\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n"
                % (
                    identifier,
                    show(shift),
                    show(first),
                    show(delta),
                    show(variance),
                    show(u2) if u2 is not None else "-",
                    show(relative) if relative is not None else "-",
                )
            )


def moment(kind, order, a):
    """Central moment of order `order` of a symmetric input of half-width (or
    standard deviation, for normal) parameter `a`, exactly."""
    if order % 2 == 1:
        return sp.Integer(0)
    k = order // 2
    if kind == "normal":
        return sp.factorial2(order - 1) * a ** order if order else sp.Integer(1)
    if kind == "rectangular":
        return a ** order / (order + 1)
    if kind == "triangular":
        return 2 * a ** order / ((order + 1) * (order + 2))
    if kind == "arcsine":
        return a ** order * sp.binomial(order, k) / sp.Integer(4) ** k
    raise ValueError(kind)


def standard_uncertainty(kind, a):
    return {"normal": a, "rectangular": a / sp.sqrt(3), "triangular": a / sp.sqrt(6),
            "arcsine": a / sp.sqrt(2)}[kind]


def kurtosis_check(rng, trials=60):
    """Exact Var(Y) of polynomial models of independent symmetric inputs; its s^4
    coefficient must equal the second-order terms of the formula."""
    s = sp.Symbol("s", positive=True)
    checked = 0
    for _ in range(trials):
        n = rng.choice([1, 2, 3])
        kinds = [rng.choice(list(KURTOSIS)) for _ in range(n)]
        params = [sp.Rational(rng.randint(1, 9), rng.choice([4, 5, 8, 10])) for _ in range(n)]
        centers = [sp.Rational(rng.randint(-8, 12), 4) for _ in range(n)]
        d = [sp.Symbol("d%d" % i) for i in range(n)]
        x = [sp.Symbol("x%d" % i) for i in range(n)]
        monomials = [sp.Integer(1)] + list(x)
        for i in range(n):
            for j in range(i, n):
                monomials.append(x[i] * x[j])
        for i in range(n):
            monomials.append(x[i] ** 3)
        if n > 1:
            monomials.append(x[0] * x[1] ** 2)
            monomials.append(x[0] ** 2 * x[1])
        if n > 2:
            monomials.append(x[0] * x[1] * x[2])
        f = sum(sp.Rational(rng.randint(-5, 5), rng.choice([1, 2, 3])) * m for m in monomials)
        ys = f.subs({x[i]: centers[i] + d[i] for i in range(n)})
        y2 = sp.expand(ys ** 2)

        def expectation(poly):
            poly = sp.Poly(sp.expand(poly), *d)
            total = sp.Integer(0)
            for powers, coeff in poly.terms():
                term = coeff
                for i, p in enumerate(powers):
                    term *= moment(kinds[i], p, params[i] * s)
                total += term
            return sp.expand(total)

        mean = expectation(ys)
        variance = sp.expand(expectation(y2) - mean ** 2)
        v2 = variance.coeff(s, 2)
        v4 = variance.coeff(s, 4)
        u = [standard_uncertainty(kinds[i], params[i]) for i in range(n)]
        at = {x[i]: centers[i] for i in range(n)}
        f1 = [sp.diff(f, x[i]).subs(at) for i in range(n)]
        formula2 = sum(f1[i] ** 2 * u[i] ** 2 for i in range(n))
        delta = sp.Integer(0)
        for i in range(n):
            kappa = sp.Rational(KURTOSIS[kinds[i]].numerator, KURTOSIS[kinds[i]].denominator)
            fii = sp.diff(f, x[i], 2).subs(at)
            fiii = sp.diff(f, x[i], 3).subs(at)
            delta += (fii ** 2 * (kappa - 1) / 4 + kappa / 3 * f1[i] * fiii) * u[i] ** 4
        for i in range(n):
            for j in range(n):
                if i != j:
                    fij = sp.diff(f, x[i], x[j]).subs(at)
                    fijj = sp.diff(f, x[i], x[j], x[j]).subs(at)
                    delta += (fij ** 2 / 2 + f1[i] * fijj) * u[i] ** 2 * u[j] ** 2
        assert sp.simplify(v2 - formula2) == 0, (kinds, params, centers, f)
        assert sp.simplify(v4 - delta) == 0, ("kurtosis formula", kinds, params, centers, f, v4, delta)
        checked += 1
    return checked


def text_of(x):
    context = Context(prec=6, rounding=ROUND_HALF_EVEN)
    wide = Context(prec=60)
    if x == 0:
        return "0"
    d = context.create_decimal(Decimal(x))
    d = d.normalize(wide)
    sign, digits, exponent = d.as_tuple()
    if exponent > 0 and len(digits) + exponent <= 34:
        d = d.quantize(Decimal(1), context=wide)
    return str(d)


def text_table(rng):
    values = []
    for _ in range(1200):
        values.append(rng.uniform(-1, 1) * 10.0 ** rng.randint(-40, 40))
    for _ in range(300):
        values.append(rng.uniform(1, 10) * 10.0 ** rng.randint(-310, 307))
    for _ in range(200):
        values.append(rng.choice([1, -1]) * rng.randint(1, 10**9) / 10 ** rng.randint(0, 9))
    for e in range(-330, 309, 7):
        values.append(float("1e%d" % e))
    for k in range(1, 60):
        values.append(float(1234565 * 10 ** (k % 25)))
        values.append(float(10 ** k))
    values += [123456.5, 123457.5, 12345.25, 1234.5625, 1.234375, 1.0000005, 1.0000015, 0.5, 0.1, 0.2, 0.3,
               5e-324, 2.2250738585072014e-308, 1.7976931348623157e308, 4.9e-324, 20.0, 100.0, 1e22, 1e23,
               999999.5, 9999995.0, 0.9999995, 0.99999949999999, 999999.4999999999, 0.000001, 1e-7, 1.5e-7,
               123456789012345678.0, 1e34, 1e33, 1.2345678e33, 12345678e27, 123456.0, 1234560.0, 0.000123457]
    ties = set()
    for m in range(1, 26):
        for _ in range(300):
            k = rng.randint(10 ** 6, 10 ** 8)
            candidate = Fraction(k, 2 ** m)
            digits = Decimal(candidate.numerator) / Decimal(candidate.denominator)
            sign, d, e = Decimal(float(candidate)).normalize(Context(prec=100)).as_tuple()
            if len(d) == 7 and d[-1] == 5 and Fraction(float(candidate)) == candidate:
                ties.add(float(candidate))
        if len(ties) > 400:
            break
    for t in sorted(ties)[:400]:
        values.append(t)
        values.append(math.nextafter(t, math.inf))
        values.append(math.nextafter(t, -math.inf))
    values = [v for v in values if math.isfinite(v)]
    seen = set()
    rows = []
    for v in values + [-v for v in values[:300]]:
        if v in seen:
            continue
        seen.add(v)
        rows.append((v, text_of(v)))
    with open(TABLES / "text.tsv", "w") as out:
        for v, t in rows:
            out.write("%s\t%s\n" % (repr(v), t))
    return len(rows)


def resolution_of(x, quantum):
    """x rounded half-even to a multiple of 10**quantum, then to 6 significant
    digits, by the text rule; zero is "0" (SPEC 6)."""
    wide = Context(prec=2000, rounding=ROUND_HALF_EVEN)
    d = Decimal(x).quantize(Decimal(1).scaleb(quantum), rounding=ROUND_HALF_EVEN, context=wide)
    if d == 0:
        return "0"
    return text_of_decimal(d)


def text_of_decimal(d):
    context = Context(prec=6, rounding=ROUND_HALF_EVEN)
    wide = Context(prec=2000)
    d = context.plus(d).normalize(wide)
    if d == 0:
        return "0"
    sign, digits, exponent = d.as_tuple()
    if exponent > 0 and len(digits) + exponent <= 34:
        d = d.quantize(Decimal(1), context=wide)
    return str(d)


def resolution_table(rng):
    """Doubles, a quantum exponent and the text: values straddling the quantum
    (a tenth, a half, one, a few quanta, and the doubles next to a half),
    negative values, zero, and the regimes where the quantum or the six digits
    decide."""
    rows = []
    for _ in range(600):
        q = rng.randint(-60, 20)
        k = rng.choice([0.05, 0.1, 0.49, 0.5, 0.51, 0.9, 1, 1.5, 2.5, 7, 123.456, 1e3, 1e5, 1e6, 1e7, 1e12])
        x = rng.choice([1, -1]) * k * rng.uniform(0.9, 1.1) * 10.0 ** q
        rows.append((x, q))
    for q in range(-40, 10, 3):
        for half in [0.5, 1.5, 2.5, 3.5, 0.25, 0.75]:
            x = half * 10.0 ** q
            for v in [x, math.nextafter(x, math.inf), math.nextafter(x, -math.inf)]:
                rows.append((v, q))
                rows.append((-v, q))
    for q in [-12, -20, -30, 0, 5]:
        rows.append((0.0, q))
        rows.append((-0.0, q))
        rows.append((5e-324, q))
    rows += [(1.90261e-14, -10), (-1.90261e-14, -10), (1.97911e-8, 5), (3.38813e-21, -5),
             (0.224745, -12), (6.14143, -12), (-1.33227e-15, -12), (1.40737e-25, -12),
             (0.0000361235, -14), (1044140000000000000000000000.0, 31), (123456.5, 0), (2.5, 0),
             (3.5, 0), (0.5, 0), (1.5, 0), (9.999995e5, -3), (0.0700000000001, -12)]
    out = []
    for x, q in rows:
        if not math.isfinite(x):
            continue
        out.append((x, q, resolution_of(x, q)))
    with open(TABLES / "resolution.tsv", "w") as handle:
        for x, q, t in out:
            handle.write("%s\t%d\t%s\n" % (repr(x), q, t))
    return len(out)


def main():
    TABLES.mkdir(exist_ok=True)
    if sys.argv[1:] == ["resolution"]:
        print("resolution rows:", resolution_table(random.Random(20261218)))
        return
    rng = random.Random(20261218)
    print("kurtosis formula checks (exact moments):", kurtosis_check(rng))
    print("text rows:", text_table(rng))
    print("coefficient rows:", coefficient_table())
    print("resolution rows:", resolution_table(rng))
    models = build_models(int(sys.argv[1]) if len(sys.argv) > 1 else 420, 20261218)
    write_models(models)
    print("models:", len(models))


if __name__ == "__main__":
    main()
