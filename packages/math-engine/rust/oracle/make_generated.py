import decimal
import json
import multiprocessing
import random
import sys
import time
from fractions import Fraction
from pathlib import Path

import formula as F
import model
import rn34
import wire
from rn34 import OracleError

decimal.getcontext().prec = 200
SEED = 20261217
HERE = Path(__file__).resolve().parent

NAMES = ["x1", "x2", "x3", "x4", "x5", "x6", "x7", "x8"]
ALT_NAMES = ["a", "b", "c", "d", "e", "f", "g", "h"]
UNARY_RATIONAL = ["neg"]
IRRATIONAL = ["sqrt", "exp", "log", "log10", "sin", "cos", "tan", "asin", "acos", "atan"]
NONSMOOTH = ["abs", "floor", "ceil", "round", "min", "max", "if_zero", "student_t_inverse_2t"]
INT_EXPONENTS = ["2", "3", "4", "-1", "-2", "0", "1", "5"]
FRAC_EXPONENTS = ["0.5", "1.5", "2.5", "0.25", "(1/3)", "(2/3)", "(-1/2)", "0.75", "(3/2)"]
LITERALS = ["2", "3", "0.5", "1.5", "10", "0.1", "4", "7", "1e-3", "100", "0.25", "9", ".5"]


class Raw(str):
    pass



def worker_count():
    """The worker processes: ORACLE_JOBS, 6 by default (the machine is shared
    with other suites; the answers do not depend on it)."""
    import os

    return max(1, int(os.environ.get("ORACLE_JOBS", "6")))

def digits_text(rng, ndig, magnitude, signed=True):
    mant = rng.randrange(10 ** (ndig - 1), 10**ndig) if ndig > 1 else rng.randrange(1, 10)
    s = str(mant)
    point = rng.randrange(0, ndig + 1)
    if point == 0:
        t = "0." + s
    elif point == ndig:
        t = s
    else:
        t = s[:point] + "." + s[point:]
    if magnitude != 0:
        t += f"e{magnitude}"
    if signed and rng.random() < 0.3:
        t = "-" + t
    return t


def gen_tree(rng, depth, names, mode, used):
    if depth == 0 or rng.random() < 0.22:
        r = rng.random()
        if r < 0.78:
            fresh = [n for n in names if n not in used]
            pool = fresh if fresh and rng.random() < 0.8 else names
            v = rng.choice(pool)
            used.add(v)
            return ("var", v)
        if r < 0.95 or mode["pi"] is False:
            return ("lit", rng.choice(LITERALS))
        return ("call", "pi", ())
    r = rng.random()
    if r < 0.5:
        op = rng.choice(["+", "-", "*", "*", "/", "+", "-"])
        return ("bin", op, gen_tree(rng, depth - 1, names, mode, used), gen_tree(rng, depth - 1, names, mode, used))
    if r < 0.6:
        e = rng.choice(INT_EXPONENTS)
        return ("bin", "^", gen_tree(rng, depth - 1, names, mode, used), ("lit", e))
    if r < 0.66 and mode["irrational"]:
        e = rng.choice(FRAC_EXPONENTS)
        return ("bin", "^", gen_tree(rng, depth - 1, names, mode, used), ("raw", e))
    if r < 0.7:
        return ("neg", gen_tree(rng, depth - 1, names, mode, used))
    if r < 0.93 and mode["irrational"]:
        fn = rng.choice(IRRATIONAL)
        arg = gen_tree(rng, depth - 1, names, mode, used)
        if fn in ("asin", "acos"):
            arg = ("bin", "/", arg, ("bin", "+", ("lit", "1"), ("bin", "^", arg, ("lit", "2"))))
        if fn == "sqrt":
            arg = ("bin", "+", ("bin", "^", arg, ("lit", "2")), ("lit", "1"))
        if fn == "log" or fn == "log10":
            arg = ("bin", "+", ("bin", "^", arg, ("lit", "2")), ("lit", "0.5"))
        return ("call", fn, (arg,))
    if mode["nonsmooth"] and r < 0.99:
        fn = rng.choice(NONSMOOTH)
        a = gen_tree(rng, depth - 1, names, mode, used)
        if fn in ("abs", "floor", "ceil", "round"):
            return ("call", fn, (a,))
        if fn in ("min", "max"):
            return ("call", fn, (a, gen_tree(rng, depth - 1, names, mode, used)) + ((gen_tree(rng, depth - 1, names, mode, used),) if rng.random() < 0.3 else ()))
        if fn == "if_zero":
            return ("call", fn, (("bin", "-", a, a) if rng.random() < 0.5 else ("call", "floor", (a,)), gen_tree(rng, depth - 1, names, mode, used), gen_tree(rng, depth - 1, names, mode, used)))
        return ("call", fn, (("lit", rng.choice(["0.05", "0.1", "0.5", "0.01"])), ("lit", rng.choice(["3", "10", "2.5", "30", "7.25"]))))
    return ("bin", "*", gen_tree(rng, depth - 1, names, mode, used), gen_tree(rng, depth - 1, names, mode, used))


PREC = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 4}


def render(t, minimal):
    k = t[0]
    if k == "var":
        return t[1]
    if k in ("lit", "raw"):
        return t[1]
    if k == "neg":
        inner = render(t[1], minimal)
        if not minimal:
            return f"(-{inner})"
        if t[1][0] == "bin" and t[1][1] in "+-*/":
            return f"-({inner})"
        return f"-{inner}"
    if k == "call":
        return f"{t[1]}(" + ", ".join(render(a, minimal) for a in t[2]) + ")"
    op, a, b = t[1], t[2], t[3]
    ra, rb = render(a, minimal), render(b, minimal)
    if not minimal:
        return f"({ra}{op}{rb})"
    pa = PREC.get(a[1], 9) if a[0] == "bin" else (3 if a[0] == "neg" else 9)
    pb = PREC.get(b[1], 9) if b[0] == "bin" else (3 if b[0] == "neg" else 9)
    p = PREC[op]
    if op == "^":
        if pa <= 4 and a[0] in ("bin", "neg"):
            ra = f"({ra})"
        if b[0] == "bin" and b[1] != "^":
            rb = f"({rb})"
        if b[0] == "lit" and rb.startswith("-"):
            pass
    else:
        if pa < p:
            ra = f"({ra})"
        if pb < p or (pb == p and op in "-/") or (b[0] == "neg" and False):
            rb = f"({rb})"
    return f"{ra}{op}{rb}"


def tree_to_ast(t):
    k = t[0]
    if k == "var":
        return ("var", t[1])
    if k == "lit":
        from decimal import Decimal

        return ("num", Fraction(Decimal(t[1])))
    if k == "raw":
        src = t[1]
        return F.parse(src)
    if k == "neg":
        return ("neg", tree_to_ast(t[1]))
    if k == "call":
        return ("call", t[1], tuple(tree_to_ast(a) for a in t[2]))
    return ("bin", t[1], tree_to_ast(t[2]), tree_to_ast(t[3]))


def estimate_for(rng, kind_positive):
    r = rng.random()
    if r < 0.55:
        return digits_text(rng, rng.choice([1, 2, 3, 4, 5, 6]), rng.choice([0, 0, 0, -1, -2, 1]), signed=not kind_positive)
    if r < 0.8:
        return digits_text(rng, rng.choice([7, 10, 12, 15, 17]), rng.choice([0, 0, -3, 2]), signed=not kind_positive)
    if r < 0.93:
        return digits_text(rng, rng.choice([20, 25, 30]), rng.choice([0, -5, 4]), signed=not kind_positive)
    return digits_text(rng, rng.choice([1, 2, 3]), rng.choice([6, -6, 9, -9]), signed=not kind_positive)


def uncertainty_text(rng, est_text):
    ndig = rng.choice([1, 1, 2, 2, 3, 4, 6, 10, 20])
    mag = rng.choice([-1, -2, -3, -4, 0, -1, -2, -6])
    return digits_text(rng, ndig, mag, signed=False)


def make_source(rng, estimate):
    kind = rng.choice(["standardUncertainty", "typeA", "normal", "rectangular", "triangular", "uShaped", "custom", "rectangular_limits", "standardUncertainty", "typeA"])
    if kind == "standardUncertainty":
        return {"kind": kind, "u": uncertainty_text(rng, estimate)}, None
    if kind == "typeA":
        n = rng.choice([2, 3, 4, 5, 5, 6, 8, 10, 15])
        from decimal import Decimal

        center = Decimal(estimate)
        spread = Decimal(uncertainty_text(rng, estimate))
        obs = []
        for _ in range(n):
            delta = Decimal(rng.randrange(-1000, 1001)) / Decimal(1000) * spread * 3
            obs.append(format(center + delta.quantize(Decimal(1).scaleb(-12)), "f"))
        return {"kind": kind, "observations": obs}, "typeA"
    if kind == "normal":
        return {"kind": kind, "expandedUncertainty": uncertainty_text(rng, estimate), "coverageFactor": rng.choice(["2", "1.96", "2.57", "3", "2.5", "1.645"])}, None
    if kind in ("rectangular", "triangular", "uShaped"):
        return {"kind": kind, "halfWidth": uncertainty_text(rng, estimate)}, None
    if kind == "rectangular_limits":
        from decimal import Decimal

        center = Decimal(estimate)
        a = Decimal(uncertainty_text(rng, estimate))
        k2 = rng.choice(["rectangular", "triangular", "uShaped"])
        return {"kind": k2, "lower": format(center - a, "f"), "upper": format(center + a, "f")}, "limits"
    return {"kind": "custom", "halfWidth": uncertainty_text(rng, estimate), "divisor": rng.choice(["1.5", "2", "2.449489742783178", "3", "1.732"])}, None


def make_dof(rng, source_kind):
    r = rng.random()
    if r < 0.55:
        return None
    if r < 0.7:
        return "Infinity"
    if r < 0.9:
        return str(rng.choice([1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 18, 24, 25, 49, 50, 100, 1000]))
    return rng.choice(["2.5", "7.25", "10.6", "0.8", "15.5", "33.333", "4.9", "120.75", "0.6"])


def make_correlations(rng, names, quantities):
    n = len(names)
    pairs = [(i, j) for i in range(n) for j in range(i + 1, n)]
    rng.shuffle(pairs)
    chosen = pairs[: rng.randrange(1, min(len(pairs), 6) + 1)]
    corr, cov = [], []
    for i, j in chosen:
        if rng.random() < 0.65:
            r = rng.choice(["0.3", "-0.4", "0.5", "0.9", "-0.7", "0.12", "0.6", "-0.25", "0.8", "0.2", "-0.15", "1", "-1", "0"])
            corr.append({"a": names[i], "b": names[j], "r": r})
        else:
            va = model.read_quantity(names[i], quantities[names[i]], "q").variance
            vb = model.read_quantity(names[j], quantities[names[j]], "q").variance
            bound = (float(va) * float(vb)) ** 0.5
            rho = rng.choice([0.3, -0.4, 0.5, -0.7, 0.2, 0.6, -0.25])
            value = f"{rho * bound * 0.9:.3e}"
            cov.append({"a": names[i], "b": names[j], "covariance": value})
    return corr, cov


def band_ok(case):
    names = list(case["quantities"])
    idx = {nm: i for i, nm in enumerate(names)}
    quantities = {nm: model.read_quantity(nm, case["quantities"][nm], nm) for nm in names}
    corr = model.read_pairs(case.get("correlations", []), "correlations", "r", quantities, "c")
    cov = model.read_pairs(case.get("covariances", []), "covariances", "covariance", quantities, "c")
    lam = model.min_eigenvalue(names, idx, quantities, corr, cov)
    return not (-1e-28 < lam < -1e-32)


def build_case(index):
    rng = random.Random(f"{SEED}-{index}")
    for _attempt in range(400):
        n = rng.choice([1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8])
        names = (NAMES if rng.random() < 0.8 else ALT_NAMES)[:n]
        mode = {
            "irrational": rng.random() < 0.55,
            "nonsmooth": rng.random() < 0.08,
            "pi": rng.random() < 0.25,
        }
        depth = rng.choice([1, 2, 2, 3, 3, 4]) if n > 1 else rng.choice([1, 2, 3])
        used = set()
        tree = gen_tree(rng, depth, names, mode, used)
        spare = set()
        if rng.random() < 0.9:
            for v in names:
                if v not in used:
                    tree = ("bin", rng.choice(["+", "*", "-"]), tree, ("var", v))
                    used.add(v)
        else:
            spare = {v for v in names if v not in used}
        text_formula = render(tree, minimal=rng.random() < 0.55)
        quantities = {}
        for nm in names:
            est = estimate_for(rng, kind_positive=rng.random() < 0.6)
            src, tag = make_source(rng, est)
            spec = {"source": src}
            if tag != "typeA" or rng.random() < 0.3:
                spec["estimate"] = est
            dof = make_dof(rng, src["kind"]) if rng.random() < 0.6 else None
            if dof is not None:
                spec["degreesOfFreedom"] = dof
            quantities[nm] = spec
        case = {"formula": text_formula, "quantities": quantities}
        if n > 1 and rng.random() < 0.4:
            corr, cov = make_correlations(rng, names, quantities)
            if corr:
                case["correlations"] = corr
            if cov:
                case["covariances"] = cov
        if rng.random() < 0.7:
            case["coverageProbability"] = rng.choice(["0.95", "0.9545", "0.99", "0.6827", "0.9973", "0.9", "0.8765", "0.975", "0.999", "0.5"])
            # From the index, not the generator: the rest of the case stays
            # what contract 1.0 generated.
            case["degreesOfFreedomRule"] = "truncated" if index % 2 == 0 else "fractional"
        else:
            case["coverageFactor"] = rng.choice(["2", "1.96", "2.5", "1.65", "3", "2.58"])
        ast = F.parse(text_formula)
        needed = {v for _, v in F.explicit_requirements(ast)} | spare
        for nm in names:
            if nm in needed:
                quantities[nm]["sensitivity"] = digits_text(rng, rng.choice([1, 2, 3]), rng.choice([0, -1]))
        if rng.random() < 0.05:
            for nm in names:
                if rng.random() < 0.3:
                    quantities[nm]["sensitivity"] = digits_text(rng, rng.choice([1, 2]), rng.choice([0, -1]))
        try:
            request = wire.case_to_request(case, {} if rng.random() < 0.5 else {"secondOrder": True})
        except ValueError:
            continue
        line = wire.dumps_request(request)
        out = wire.handle_text(line)
        if out["ok"] and band_ok(case):
            tree_check(tree, text_formula, case)
            return line, case, out, dict(wire.SIDE.get("secondOrder", {}))
    raise RuntimeError(f"no valid case for {index}")


def nonsmooth_dependencies(ast):
    deps = set()

    def walk(n):
        if n[0] == "neg":
            walk(n[1])
        elif n[0] == "bin":
            walk(n[2])
            walk(n[3])
        elif n[0] == "call":
            if n[1] in F.NONSMOOTH:
                for a in n[2]:
                    for v in F.variables(a):
                        deps.add(v)
            for a in n[2]:
                walk(a)

    walk(ast)
    return deps


def tree_check(tree, text_formula, case):
    quantities = {nm: model.read_quantity(nm, spec, nm) for nm, spec in case["quantities"].items()}
    env = {nm: q.estimate for nm, q in quantities.items()}
    parsed = F.parse(text_formula)
    direct = tree_to_ast(tree)
    try:
        a = F.ev(parsed, env)
    except OracleError:
        return
    b = F.ev(direct, env)
    if a != b:
        raise AssertionError(f"parser disagrees with the generating tree: {text_formula}")


def edge_cases():
    q = lambda est, u, **kw: dict({"estimate": est, "source": {"kind": "standardUncertainty", "u": u}}, **kw)
    cases = []

    def add(name, **kw):
        if "coverageProbability" not in kw and "coverageFactor" not in kw and not name.startswith("coverage-"):
            kw["coverageProbability"] = "0.95"
        cases.append((f"edge-{name}", dict(kw)))

    add("zero-uc", formula="x*y", quantities={"x": q("0", "1"), "y": q("0", "1")})
    add("zero-variance-inputs", formula="x+y", quantities={"x": q("1", "0"), "y": q("2", "0")})
    add("nu-below-one", formula="x+y", quantities={"x": q("1", "1", degreesOfFreedom="0.4"), "y": q("2", "0.001", degreesOfFreedom="0.3")})
    add("nu-huge", formula="x", quantities={"x": q("1", "1", degreesOfFreedom="1000000000000000000000")})
    add("nu-one", formula="x", quantities={"x": q("3", "1", degreesOfFreedom="1")}, coverageProbability="0.5")
    add("nu-two", formula="x", quantities={"x": q("3", "1", degreesOfFreedom="2")}, coverageProbability="0.9545")
    add("r-one-equal", formula="x-y", quantities={"x": q("5", "0.1"), "y": q("4", "0.1")}, correlations=[{"a": "x", "b": "y", "r": "1"}])
    add("r-one-unequal", formula="x+y", quantities={"x": q("5", "0.1"), "y": q("4", "0.4")}, correlations=[{"a": "x", "b": "y", "r": "1"}])
    add("r-one-irrational-root", formula="x+y", quantities={"x": {"estimate": "5", "source": {"kind": "rectangular", "halfWidth": "0.1"}}, "y": {"estimate": "4", "source": {"kind": "triangular", "halfWidth": "0.3"}}}, correlations=[{"a": "x", "b": "y", "r": "1"}])
    add("r-minus-one-irrational-root", formula="x+y", quantities={"x": {"estimate": "5", "source": {"kind": "rectangular", "halfWidth": "0.1"}}, "y": {"estimate": "4", "source": {"kind": "triangular", "halfWidth": "0.3"}}}, correlations=[{"a": "x", "b": "y", "r": "-1"}])
    add("r-minus-one-cancel", formula="x+y", quantities={"x": q("5", "0.1"), "y": q("4", "0.1")}, correlations=[{"a": "x", "b": "y", "r": "-1"}])
    triple = lambda a, b, c: [{"a": "x", "b": "y", "r": a}, {"a": "y", "b": "z", "r": b}, {"a": "x", "b": "z", "r": c}]
    three = {"x": q("1", "1", degreesOfFreedom="5"), "y": q("1", "2", degreesOfFreedom="7"), "z": q("1", "3", degreesOfFreedom="9")}
    add("psd-fail-three", formula="x+y+z", quantities=three, correlations=triple("-0.9", "-0.9", "-0.9"))
    add("psd-singular-ok", formula="x+y+z", quantities=three, correlations=triple("0.5", "0.5", "-0.5"))
    add("psd-eigenvalue-minus-1e-20-refused", formula="x+y+z", quantities=three, correlations=triple("1", "0.9999999999999999999", "1"))
    add("psd-eigenvalue-minus-1e-40-accepted", formula="x+y+z", quantities=three, correlations=triple("1", "0.9999999999999999999999999999999999999999", "1"))
    add("covariance-bound-violated", formula="x+y", quantities={"x": q("1", "0.1"), "y": q("1", "0.1")}, covariances=[{"a": "x", "b": "y", "covariance": "0.0101"}])
    add("covariance-at-bound", formula="x+y", quantities={"x": q("1", "0.1"), "y": q("1", "0.1")}, covariances=[{"a": "x", "b": "y", "covariance": "0.01"}])
    add("covariance-zero-variance", formula="x+y", quantities={"x": q("1", "0"), "y": q("1", "0.1")}, covariances=[{"a": "x", "b": "y", "covariance": "0.001"}])
    add("domain-sqrt", formula="sqrt(x)", quantities={"x": q("-1", "0.1")})
    add("domain-log", formula="log(x)", quantities={"x": q("0", "0.1")})
    add("domain-asin", formula="asin(x)", quantities={"x": q("1.5", "0.1")})
    add("div-zero", formula="1/x", quantities={"x": q("0", "0.1")})
    add("pow-zero-neg", formula="x^-2", quantities={"x": q("0", "0.1")})
    add("pow-zero-neg-fractional", formula="x^-0.5", quantities={"x": q("0", "0.1")})
    add("pow-zero-zero", formula="x^0+y", quantities={"x": q("0", "0.1"), "y": q("1", "1")})
    add("pow-neg-base", formula="x^0.5", quantities={"x": q("-4", "0.1")})
    add("pow-exact-root", formula="x^0.5+y^(2/3)", quantities={"x": q("16", "0.1"), "y": q("27", "0.1")})
    add("pow-exponent-quantity", formula="x^y", quantities={"x": q("2", "0.01"), "y": q("3", "0.01")})
    add("pow-exponent-quantity-frac", formula="x^y", quantities={"x": q("2", "0.01"), "y": q("0.5", "0.01")})
    add("pow-zero-base-above-one", formula="x^1.5", quantities={"x": q("0", "0.01")})
    add("pow-zero-base-below-one", formula="x^0.5", quantities={"x": q("0", "0.01")})
    add("pow-zero-base-exponent-quantity", formula="x^y", quantities={"x": q("0", "0.01"), "y": q("1.5", "0.01")})
    add("sqrt-square-chain", formula="sqrt(2)^2-2+0*x", quantities={"x": q("1", "0.1")})
    add("floor-chain", formula="floor(sqrt(x)^2)+y", quantities={"x": q("2", "0.1", sensitivity="0"), "y": q("0", "1")})
    add("zero-factor-skips-rounded-function", formula="acos(0*x+1)+log(0*y+2)+sqrt(0*x)+z", quantities={"x": q("1", "0.1"), "y": q("1", "0.1"), "z": q("1", "0.1")})
    add("zero-factor-power", formula="(0*x)^0.5+y", quantities={"x": q("1", "0.1"), "y": q("1", "0.1")})
    add("if-zero-exact", formula="if_zero(x-1, y, z)", quantities={"x": q("1", "0.1", sensitivity="0"), "y": q("3", "0.2", sensitivity="1"), "z": q("4", "0.3", sensitivity="0")})
    add("if-zero-lazy", formula="if_zero(x, y, 1/z)", quantities={"x": q("0", "0.1", sensitivity="0"), "y": q("3", "0.2", sensitivity="1"), "z": q("0", "0.3", sensitivity="0")})
    add("if-zero-untaken-branch-needs-sensitivity", formula="if_zero(0, y, z)+x", quantities={"x": q("1", "0.1"), "y": q("3", "0.2", sensitivity="1"), "z": q("4", "0.3")})
    add("nonsmooth-missing", formula="abs(x)+y", quantities={"x": q("-1", "0.1"), "y": q("1", "0.1")})
    add("nonsmooth-ok", formula="abs(x)+y", quantities={"x": q("-1", "0.1", sensitivity="-1"), "y": q("1", "0.1")})
    add("nonsmooth-constant-argument", formula="abs(-2)+x", quantities={"x": q("1", "0.1")})
    add("explicit-sensitivity-replaces-computed", formula="x*y", quantities={"x": q("2", "0.1", sensitivity="10"), "y": q("3", "0.2")})
    add("explicit-sensitivity-unused-quantity", formula="x", quantities={"x": q("1", "0.1"), "y": q("2", "5", sensitivity="0.5")})
    add("unused-quantity", formula="x", quantities={"x": q("1", "0.1"), "y": q("2", "5")})
    add("student-t-constant", formula="x*student_t_inverse_2t(0.05, 10)", quantities={"x": q("2", "0.1")})
    add("student-t-truncated-nu", formula="student_t_inverse_2t(0.05, 10.9)+student_t_inverse_2t(0.05, 1.9)+x", quantities={"x": q("2", "0.1")})
    add("student-t-nu-below-one", formula="student_t_inverse_2t(0.05, 0.9)+x", quantities={"x": q("2", "0.1")})
    add("student-t-alpha-zero", formula="student_t_inverse_2t(0, 5)+x", quantities={"x": q("2", "0.1")})
    add("student-t-dependent", formula="student_t_inverse_2t(x, 10)", quantities={"x": q("0.05", "0.001", sensitivity="-30")})
    add("pi-use", formula="pi()*x^2", quantities={"x": q("2", "0.01")})
    add("pi-as-quantity", formula="pi*x", quantities={"pi": q("3", "0.01"), "x": q("2", "0.01")})
    add("round-half", formula="round(x)+round(y)", quantities={"x": q("2.5", "0.1", sensitivity="0"), "y": q("-2.5", "0.1", sensitivity="0")})
    add("unknown-quantity", formula="x+w", quantities={"x": q("1", "0.1")})
    add("two-coverage", formula="x", quantities={"x": q("1", "0.1")}, coverageProbability="0.95", coverageFactor="2")
    add("coverage-neither", formula="x", quantities={"x": q("1", "0.1")})
    add("bad-probability", formula="x", quantities={"x": q("1", "0.1")}, coverageProbability="1")
    add("typea-one-observation", formula="x", quantities={"x": {"source": {"kind": "typeA", "observations": ["1"]}}})
    add("explicit-k-large", formula="x", quantities={"x": q("100", "0.5")}, coverageFactor="2")
    add("exp-large", formula="exp(x)", quantities={"x": q("100.5", "0.1")})
    add("log10-exact", formula="log10(x)+log10(y)", quantities={"x": q("1000", "1"), "y": q("0.001", "0.0001")})
    add("trig-exact-zero", formula="sin(x)+cos(x)+tan(x)+atan(x)+asin(x)", quantities={"x": q("0", "0.1")})
    add("acos-one", formula="acos(x)", quantities={"x": q("1", "0.1")})
    add("long-digits", formula="x*y", quantities={"x": q("1.234567890123456789012345678901", "0.000000000000000000000001234567890123456"), "y": q("98765432109876543210.123456789012345", "1e-10")})
    add("min-max-many", formula="min(x,y,z)+max(x,y)", quantities={"x": q("1", "0.1", sensitivity="1"), "y": q("2", "0.1", sensitivity="1"), "z": q("3", "0.1", sensitivity="1")})
    add("exponent-forms", formula="2^3^2 + -2^2 + 2^-1 + (-2)^2 + 0*x", quantities={"x": q("1", "0.1")})
    add("integer-text", formula="x*100+0*y", quantities={"x": q("2", "0"), "y": q("1", "0.1")})
    add("whitespace-literals", formula=" 1e1 + .5E+1 * x + 5 ", quantities={"x": q("1", "0.1")})
    add("literal-trailing-point", formula="1.+x", quantities={"x": q("1", "0.1")})
    add("literal-too-many-exponent", formula="1e13+x", quantities={"x": q("1", "0.1")})
    add("literal-long-integer-accepted", formula="10000000000000+x", quantities={"x": q("1", "0.1")})
    add("size-limit-integer-power", formula="x^6000+0*y", quantities={"x": q("10", "0.1"), "y": q("1", "0.1")})
    add("size-limit-exp-range", formula="exp(x)", quantities={"x": q("13218", "0.1")})
    add("size-limit-exp-inside", formula="exp(x)", quantities={"x": q("11000", "0.001")})
    add("derivative-sqrt-at-zero", formula="sqrt(x)", quantities={"x": q("0", "0.1")})
    add("derivative-asin-at-one", formula="asin(x)", quantities={"x": q("1", "0.1")})
    add("derivative-power-two-quantities", formula="x^y", quantities={"x": q("-2", "0.1"), "y": q("3", "0.1")})
    add("derivative-integer-power-quantity-exponent-only", formula="x^y", quantities={"x": q("-2", "0.1"), "y": q("3", "0")})
    add("quotient-derivative", formula="x/y", quantities={"x": q("3", "0.1"), "y": q("7", "0.2")})
    add("second-order-kurtosis-sources", formula="a^4+b^4+c^4+d^4+e^4", quantities={"a": q("1", "0.1"), "b": {"estimate": "1", "source": {"kind": "rectangular", "halfWidth": "0.1"}}, "c": {"estimate": "1", "source": {"kind": "triangular", "halfWidth": "0.1"}}, "d": {"estimate": "1", "source": {"kind": "uShaped", "halfWidth": "0.1"}}, "e": q("1", "0.1", degreesOfFreedom="10")})
    add("second-order-custom-and-low-nu", formula="a^4+b^4", quantities={"a": {"estimate": "1", "source": {"kind": "custom", "halfWidth": "0.1", "divisor": "2"}}, "b": q("1", "0.1", degreesOfFreedom="4")})
    add("second-order-nonsmooth-constants", formula="x^3+abs(y)*z", quantities={"x": q("2", "0.1"), "y": q("-1", "0.1", sensitivity="-1"), "z": q("2", "0.1")})
    add("literal-point-then-exponent", formula="1.e5+x", quantities={"x": q("1", "0.1")})
    add("typea-infinite-dof", formula="x", quantities={"x": {"source": {"kind": "typeA", "observations": ["1.1", "0.9", "1.2", "1.0"]}, "degreesOfFreedom": "Infinity"}})
    add("typea-default-dof", formula="x", quantities={"x": {"source": {"kind": "typeA", "observations": ["1.1", "0.9", "1.2", "1.0"]}}})
    add("covariance-correlation-entry-rounded", formula="x+y+z", quantities={"x": {"estimate": "1", "source": {"kind": "rectangular", "halfWidth": "0.1"}}, "y": {"estimate": "1", "source": {"kind": "triangular", "halfWidth": "0.3"}}, "z": q("1", "0.2")}, covariances=[{"a": "x", "b": "y", "covariance": "0.0017"}, {"a": "y", "b": "z", "covariance": "0.001"}])
    rect = lambda est, a: {"estimate": est, "source": {"kind": "rectangular", "halfWidth": a}}
    tri = lambda est, a: {"estimate": est, "source": {"kind": "triangular", "halfWidth": a}}
    ush = lambda est, a: {"estimate": est, "source": {"kind": "uShaped", "halfWidth": a}}
    truncated = {"degreesOfFreedomRule": "truncated"}
    add("rule-truncated-seven-and-a-half", formula="a+b", quantities={"a": q("1", "1", degreesOfFreedom="3"), "b": q("2", "1", degreesOfFreedom="5")}, **truncated)
    add("rule-fractional-seven-and-a-half", formula="a+b", quantities={"a": q("1", "1", degreesOfFreedom="3"), "b": q("2", "1", degreesOfFreedom="5")}, degreesOfFreedomRule="fractional")
    add("rule-truncated-below-one", formula="x+y", quantities={"x": q("1", "1", degreesOfFreedom="0.4"), "y": q("2", "0.001", degreesOfFreedom="0.3")}, **truncated)
    add("rule-truncated-exactly-one", formula="x", quantities={"x": q("1", "1", degreesOfFreedom="1")}, **truncated)
    add("rule-truncated-infinite", formula="x", quantities={"x": q("1", "1")}, **truncated)
    add("rule-truncated-huge", formula="x", quantities={"x": q("1", "1", degreesOfFreedom="1000000000000000000000.5")}, **truncated)
    add("rule-truncated-zero-uc", formula="x*y", quantities={"x": q("0", "1"), "y": q("0", "1")}, **truncated)
    add("dominant-ea402-s9", formula="Vix + dVix - Vs - dVs", quantities={"Vix": q("100.1", "0"), "Vs": {"estimate": "100", "source": {"kind": "normal", "expandedUncertainty": "0.002", "coverageFactor": "2"}}, "dVix": rect("0", "0.05"), "dVs": rect("0", "0.011")}, **truncated)
    add("dominant-triangular", formula="a + b", quantities={"a": tri("0", "1"), "b": q("0", "0.1")}, **truncated)
    add("dominant-u-shaped", formula="a + b", quantities={"a": ush("0", "1"), "b": q("0", "0.1")}, coverageProbability="0.9545", **truncated)
    add("dominant-u-shaped-half", formula="a", quantities={"a": ush("0", "1")}, coverageProbability="0.5", **truncated)
    add("dominant-at-the-threshold", formula="a + b", quantities={"a": rect("0", "1"), "b": rect("0", "0.3")}, coverageProbability="0.99", **truncated)
    add("dominant-just-beyond-the-threshold", formula="a + b", quantities={"a": rect("0", "1"), "b": rect("0", "0.30001")}, **truncated)
    add("dominant-with-fixed-k", formula="2*a + b", quantities={"a": rect("0", "1"), "b": q("0", "0.01")}, coverageFactor="2")
    add("dominant-not-when-correlated", formula="a + b", quantities={"a": rect("0", "1"), "b": q("0", "0.01")}, correlations=[{"a": "a", "b": "b", "r": "0"}], **truncated)
    add("dominant-not-custom", formula="a + b", quantities={"a": {"estimate": "0", "source": {"kind": "custom", "halfWidth": "1", "divisor": "1.7"}}, "b": q("0", "0.01")}, **truncated)
    add("dominant-not-normal", formula="a + b", quantities={"a": q("0", "1"), "b": rect("0", "0.01")}, **truncated)
    add("psd-zero-variance-quantity-skipped", formula="x+y+z", quantities={"x": q("1", "0.1"), "y": q("1", "0.1"), "z": q("1", "0")}, correlations=[{"a": "x", "b": "y", "r": "0.5"}, {"a": "y", "b": "z", "r": "-1"}, {"a": "x", "b": "z", "r": "-1"}])
    return cases


RAW_EDGE_LINES = [
    ("edge-raw-metadata-number", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"metadata":{"page":"3","count":3}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-metadata-number-quoted-key", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"metadata":{"a.b":1.5}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-metadata-object-value", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"metadata":{"a":{"b":"c"}}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-metadata-not-an-object", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"metadata":["a"]}},"coverageProbability":"0.95"}}'),
    ("edge-raw-metadata-33-entries", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"metadata":{' + ",".join(f'"k{i}":"v"' for i in range(33)) + '}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-metadata-string-too-long", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"metadata":{"a":"' + "x" * 4097 + '"}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-unit-too-long", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"unit":"' + "u" * 257 + '"}},"coverageProbability":"0.95"}}'),
    ("edge-raw-notes-number", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"},"notes":5}},"coverageProbability":"0.95"}}'),
    ("edge-raw-metadata-carried", '{"op":"model.evaluate","input":{"formula":"x+y","quantities":{"y":{"estimate":"2","uncertainty":{"kind":"rectangular","halfWidth":"0.5"},"unit":"g","source":"balance B-7","certificateId":"C-2026/14","calibrationDate":"2026-12-01","notes":"weighed twice","metadata":{"page":"3","checked":true,"none":null,"a.b":"dotted","__proto__":"a name"}},"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"0.1"},"metadata":{}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-type-a-variance-range", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"uncertainty":{"kind":"typeA","observations":["9e4931","-9e4931"]}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-type-a-op-variance-range", '{"op":"uncertainty.typeA","input":{"observations":["9e4931","-9e4931"]}}'),
    ("edge-raw-type-a-token-stays-at-element", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"uncertainty":{"kind":"typeA","observations":["1",true]}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-missing-coverage-before-unknown-symbol", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"relationships":[{"kind":"correlation","between":["x","nope"],"value":"0.1"}]}}'),
    ("edge-raw-relationships-first-missing-coverage-before-unknown-symbol", '{"op":"model.evaluate","input":{"relationships":[{"kind":"correlation","between":["x","nope"],"value":"0.1"}],"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}}}}'),
    ("edge-raw-self-relationship-before-unknown-symbol", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"relationships":[{"kind":"correlation","between":["nope","x"],"value":"0.1"},{"kind":"correlation","between":["x","x"],"value":"0.1"}],"coverageProbability":"0.95"}}'),
    ("edge-raw-unknown-identifiers-several", '{"op":"model.evaluate","input":{"formula":"q + a + b + B + q","quantities":{"a":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-formula-evaluate-unknown-identifiers", '{"op":"formula.evaluate","input":{"formula":"zeta * alpha + Mid + c","values":{"c":"1"}}}'),
    ("edge-raw-type-a-default-dof-written", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"uncertainty":{"kind":"typeA","observations":["1","2","4"]},"degreesOfFreedom":"2"}},"coverageProbability":"0.95"}}'),
    ("edge-raw-type-a-default-dof-absent", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"uncertainty":{"kind":"typeA","observations":["1","2","4"]}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-trailing-comma", '{"op":"formula.evaluate","input":{"formula":"1","values":{},}}'),
    ("edge-raw-duplicate-key", '{"op":"formula.evaluate","op":"formula.evaluate","input":{"formula":"1","values":{}}}'),
    ("edge-raw-plus-number", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"+5"}}}'),
    ("edge-raw-leading-point", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":".5"}}}'),
    ("edge-raw-unknown-field", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"1"},"extra":1}}'),
    ("edge-raw-unknown-operation", '{"op":"formula.explode","input":{}}'),
    ("edge-raw-wrong-type", '{"op":"formula.evaluate","input":{"formula":1,"values":{}}}'),
    ("edge-raw-unused-value", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"1","y":"2"}}}'),
    ("edge-raw-unknown-identifier", '{"op":"formula.evaluate","input":{"formula":"x+y","values":{"x":"1"}}}'),
    ("edge-raw-unknown-function", '{"op":"formula.evaluate","input":{"formula":"foo(1)","values":{}}}'),
    ("edge-raw-wrong-arity", '{"op":"formula.evaluate","input":{"formula":"sqrt(1,2)","values":{}}}'),
    ("edge-raw-asin-domain", '{"op":"formula.evaluate","input":{"formula":"asin(2)","values":{}}}'),
    ("edge-raw-student-t-domain", '{"op":"formula.evaluate","input":{"formula":"student_t_inverse_2t(1, 5)","values":{}}}'),
    ("edge-raw-exponent-beyond", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"1e5000"}}}'),
    ("edge-raw-limits-half-width-too-large", '{"op":"uncertainty.typeB","input":{"kind":"rectangular","limits":{"lower":"-1e4900","upper":"1e-4900"}}}'),
    ("edge-raw-variance-too-large", '{"op":"uncertainty.typeB","input":{"kind":"standard","standardUncertainty":"1e4900"}}'),
    ("edge-raw-negative-uncertainty", '{"op":"uncertainty.typeB","input":{"kind":"standard","standardUncertainty":"-1"}}'),
    ("edge-raw-halfwidth-and-limits", '{"op":"uncertainty.typeB","input":{"kind":"rectangular","halfWidth":"1","limits":{"lower":"0","upper":"1"}}}'),
    ("edge-raw-limits-reversed", '{"op":"uncertainty.typeB","input":{"kind":"rectangular","limits":{"lower":"2","upper":"1"}}}'),
    ("edge-raw-typea-in-typeb", '{"op":"uncertainty.typeB","input":{"kind":"typeA","observations":["1","2"]}}'),
    ("edge-raw-probability-one", '{"op":"statistics.coverageFactor","input":{"coverageProbability":"1"}}'),
    ("edge-raw-relationship-unknown-symbol", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"relationships":[{"kind":"correlation","between":["x","y"],"value":"0.5"}],"coverageFactor":"2"}}'),
    ("edge-raw-relationship-self", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"relationships":[{"kind":"correlation","between":["x","x"],"value":"0.5"}],"coverageFactor":"2"}}'),
    ("edge-raw-correlation-out-of-range", '{"op":"model.evaluate","input":{"formula":"x+y","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}},"y":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"relationships":[{"kind":"correlation","between":["x","y"],"value":"1.5"}],"coverageFactor":"2"}}'),
    ("edge-raw-duplicate-relationship", '{"op":"model.evaluate","input":{"formula":"x+y","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}},"y":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"relationships":[{"kind":"correlation","between":["x","y"],"value":"0.5"},{"kind":"covariance","between":["y","x"],"value":"0.1"}],"coverageFactor":"2"}}'),
    ("edge-raw-allow-non-smooth-flag", '{"op":"model.evaluate","input":{"formula":"abs(x)","quantities":{"x":{"estimate":"-1","sensitivity":"-1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"coverageFactor":"2","allowNonSmoothWithExplicitSensitivities":true}}'),
    ("edge-raw-degrees-of-freedom-bad-text", '{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"inf"}}'),
    ("edge-raw-t-cdf-infinite", '{"op":"statistics.studentTCdf","input":{"t":"1.96","degreesOfFreedom":"Infinity"}}'),
    ("edge-raw-t-quantile-infinite", '{"op":"statistics.studentTQuantile","input":{"cumulativeProbability":"0.975","degreesOfFreedom":"Infinity"}}'),
    ("edge-raw-coverage-factor-infinite", '{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"Infinity"}}'),
    ("edge-raw-welch-infinite-term", '{"op":"statistics.welchSatterthwaite","input":{"terms":{"a":{"scaledUncertainty":"1","degreesOfFreedom":"Infinity"},"b":{"scaledUncertainty":"2","degreesOfFreedom":"5"}}}}'),
    ("edge-raw-welch-all-infinite", '{"op":"statistics.welchSatterthwaite","input":{"terms":{"a":{"scaledUncertainty":"1"},"b":{"scaledUncertainty":"2"}}}}'),
    ("edge-raw-syntax-unexpected-end", '{"op":"formula.evaluate","input":{"formula":"1","values":{'),
    ("edge-raw-syntax-expected-key", '{"op":"formula.evaluate",}'),
    ("edge-raw-syntax-expected-colon", '{"op" "formula.evaluate"}'),
    ("edge-raw-syntax-expected-comma-or-brace", '{"op":"formula.evaluate" "input":{}}'),
    ("edge-raw-syntax-expected-comma-or-bracket", '{"op":"statistics.studentTCdf","input":{"t":"1","degreesOfFreedom":["1" "2"]}}'),
    ("edge-raw-syntax-unterminated-string", '{"op":"formula.evaluate'),
    ("edge-raw-syntax-control-character", '{"op":"formula.\tevaluate"}'.replace("\\t", "\t")),
    ("edge-raw-syntax-invalid-escape", '{"op":"formula.\\qevaluate"}'),
    ("edge-raw-syntax-invalid-literal", '{"op":tru}'),
    ("edge-raw-syntax-invalid-number", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":01}}}'),
    ("edge-raw-syntax-unexpected-character", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":+1}}}'),
    ("edge-raw-syntax-number-leading-zero", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":01}}}'),
    ("edge-raw-syntax-number-bare-minus", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":-}}}'),
    ("edge-raw-syntax-number-trailing-point", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":1.}}}'),
    ("edge-raw-syntax-number-empty-exponent", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":1e}}}'),
    ("edge-raw-syntax-number-leading-point", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":.5}}}'),
    ("edge-raw-syntax-string-value-unterminated", '{"op":"formula.evaluate","input":{"formula":"x'),
    ("edge-raw-trailing-data", '{"op":"formula.evaluate","input":{"formula":"1","values":{}}} {}'),
    ("edge-raw-lone-surrogate", '{"op":"formula.\\ud800evaluate"}'),
    ("edge-raw-nesting-too-deep", '{"op":"formula.evaluate","input":{"formula":"1","values":' + '[' * 40 + ']' * 40 + '}}'),
    ("edge-raw-identifier-empty", '{"op":"formula.evaluate","input":{"formula":"1","values":{"":"1"}}}'),
    ("edge-raw-identifier-character", '{"op":"formula.evaluate","input":{"formula":"1","values":{"a-b":"1"}}}'),
    ("edge-raw-wrong-type-found-null", '{"op":"formula.evaluate","input":{"formula":null,"values":{}}}'),
    ("edge-raw-unknown-variant", '{"op":"uncertainty.typeB","input":{"kind":"gaussian"}}'),
    ("edge-raw-missing-one-of", '{"op":"uncertainty.typeB","input":{"kind":"rectangular"}}'),
    ("edge-raw-number-last-digit-too-small", '{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"1.5e-4932"}}}'),
    ("edge-raw-rule-missing", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"coverageProbability":"0.95"}}'),
    ("edge-raw-rule-unknown", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"interpolated"}}'),
    ("edge-raw-rule-with-fixed-factor-after", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"coverageFactor":"2","degreesOfFreedomRule":"truncated"}}'),
    ("edge-raw-rule-with-fixed-factor-before", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"degreesOfFreedomRule":"truncated","coverageFactor":"2"}}'),
    ("edge-raw-rule-alone", '{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"degreesOfFreedomRule":"truncated"}}'),
    ("edge-raw-coverage-factor-rule-missing", '{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"8"}}'),
    ("edge-raw-coverage-factor-truncated", '{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"8.999","degreesOfFreedomRule":"truncated"}}'),
    ("edge-raw-coverage-factor-truncated-below-one", '{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"0.75","degreesOfFreedomRule":"truncated"}}'),
    ("edge-raw-coverage-factor-fractional-below-one", '{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"0.75","degreesOfFreedomRule":"fractional"}}'),
    ("edge-raw-second-order-off", '{"op":"model.evaluate","options":{"secondOrder":false},"input":{"formula":"x^2","quantities":{"x":{"estimate":"2","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}},"coverageProbability":"0.95"}}'),
]


def with_rule(name, line):
    """A raw line written for contract 1.0 with the rule contract 1.1 asks
    beside a coverage probability (`fractional`, what 1.0 did), unless the
    line is about the rule itself."""
    if "-rule-" in name or "degreesOfFreedomRule" in line:
        return line
    return line.replace('"coverageProbability":"0.95"', '"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"').replace('"coverageProbability":"1"', '"coverageProbability":"1","degreesOfFreedomRule":"fractional"')


def borderline(line):
    try:
        req = wire.parse_json(line)
        if req.get("op") != "model.evaluate":
            return False
        case = wire.read_model(req["input"])
        names = list(case["quantities"])
        idx = {nm: i for i, nm in enumerate(names)}
        quantities = {nm: model.read_quantity(nm, case["quantities"][nm], nm) for nm in names}
        corr = model.read_pairs(case.get("correlations", []), "correlations", "r", quantities, "c")
        cov = model.read_pairs(case.get("covariances", []), "covariances", "covariance", quantities, "c")
        lam = model.min_eigenvalue(names, idx, quantities, corr, cov)
        return abs(lam + model.PSD_TOLERANCE) < model.PSD_BORDERLINE
    except Exception:
        return False


def process(index):
    return build_case(index)


def main():
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
    t0 = time.time()
    (HERE / "cases").mkdir(exist_ok=True)
    (HERE / "expected").mkdir(exist_ok=True)
    with multiprocessing.Pool(worker_count()) as pool:
        results = pool.map(process, range(count), chunksize=8)
    rows = [(f"gen-{i:05d}", line, out) for i, (line, case, out, side) in enumerate(results)]
    sides = {f"gen-{i:05d}": side for i, (line, case, out, side) in enumerate(results) if side}
    edge_rows = []
    for name, case in edge_cases():
        case = dict(case)
        try:
            line = wire.dumps_request(wire.case_to_request(case, {}))
        except ValueError:
            continue
        edge_rows.append((name, line, wire.handle_text(line)))
        if wire.SIDE.get("secondOrder"):
            sides[name] = dict(wire.SIDE["secondOrder"])
    for name, line in RAW_EDGE_LINES:
        line = with_rule(name, line)
        edge_rows.append((name, line, wire.handle_text(line)))
        if wire.SIDE.get("secondOrder") and edge_rows[-1][2]["ok"] and "secondOrder" in edge_rows[-1][2]["result"]:
            sides[name] = dict(wire.SIDE["secondOrder"])
    with open(HERE / "cases" / "generated.jsonl", "w") as f, open(HERE / "expected" / "generated.jsonl", "w") as g:
        for name, line, out in rows + edge_rows:
            f.write(line + "\n")
            row = dict({"id": name}, **out)
            if borderline(line):
                row["borderline"] = True
            g.write(json.dumps(row, separators=(",", ":")) + "\n")
    with open(HERE / "expected" / "second-order-stability.jsonl", "w") as h:
        for name, side in sides.items():
            h.write(json.dumps(dict({"id": name}, **side), separators=(",", ":")) + "\n")
    with_figures = {name for name, _, o in rows + edge_rows if o["ok"] and "secondOrder" in o["result"]}
    if with_figures != set(sides):
        raise RuntimeError(f"second-order figures and stability rows differ: {sorted(with_figures ^ set(sides))[:5]}")
    unstable = sum(1 for s in sides.values() if not s["binary64Stable"])
    refused = sum(1 for s in sides.values() if s["precisionRefusal"])
    print(f"second order: {len(sides)} assessments, {unstable} binary64-unstable, {refused} would be refused for precision")
    ok = sum(1 for _, _, o in rows + edge_rows if o["ok"])
    print(f"generated {count} + {len(edge_rows)} edge cases, {ok} ok, {len(rows) + len(edge_rows) - ok} refused, {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
