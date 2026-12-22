import decimal
import json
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
import model
import rn34
import wire

HERE = Path(__file__).resolve().parent
COUNT = int(sys.argv[1]) if len(sys.argv) > 1 else 100000
SEED = 20261217



def worker_count():
    """The worker processes: ORACLE_JOBS, 6 by default (the machine is shared
    with other suites; the answers do not depend on it)."""
    import os

    return max(1, int(os.environ.get("ORACLE_JOBS", "6")))

def random_decimal(rng, positive, lo, hi):
    ndig = rng.choice([1, 2, 3, 5, 8, 12, 17, 22, 27, 30, 34])
    mant = rng.randrange(10 ** (ndig - 1), 10**ndig) if ndig > 1 else rng.randrange(1, 10)
    exp = rng.randrange(lo, hi + 1)
    s = f"{mant}e{exp - ndig + 1}"
    if not positive and rng.random() < 0.5:
        s = "-" + s
    return s


def decimal_function(name, d):
    c = rn34.CTX
    if name == "sqrt":
        return c.sqrt(d)
    if name == "exp":
        return c.exp(d)
    if name == "log":
        return c.ln(d)
    if name == "log10":
        return c.log10(d)


def compare_function(job):
    name, seed, count = job
    rng = random.Random(f"{seed}-{name}")
    bad = []
    for _ in range(count):
        if name == "sqrt":
            s = random_decimal(rng, True, -40, 60)
        elif name == "exp":
            s = random_decimal(rng, False, -12, 3)
        else:
            s = random_decimal(rng, True, -60, 60) if rng.random() < 0.8 else str(Decimal(1) + Decimal(rng.randrange(-10**6, 10**6)).scaleb(-rng.randrange(7, 40)))
        d = Decimal(s)
        if name in ("log", "log10") and d <= 0:
            continue
        try:
            mine = rn34.text(rn34.UNARY[name](Fraction(d)))
        except rn34.OracleError as e:
            bad.append((s, "oracle error " + e.code))
            continue
        theirs = rn34.decimal_text(decimal_function(name, d))
        if mine != theirs:
            bad.append((s, mine, theirs))
    return name, count, bad


def textbook_cases():
    cases = []

    def hand(formula, quantities, correlations=None, variances=None, dofs=None, c=None, label=""):
        cases.append((label, formula, quantities, correlations, variances, dofs, c))

    q = lambda est, src, dof=None: dict({"estimate": est, "source": src}, **({"degreesOfFreedom": dof} if dof else {}))
    hand("a + b", {"a": q("1", {"kind": "standardUncertainty", "u": "0.3"}), "b": q("2", {"kind": "standardUncertainty", "u": "0.4"}, "10")}, None, {"a": Fraction(9, 100), "b": Fraction(16, 100)}, {"a": None, "b": Fraction(10)}, {"a": Fraction(1), "b": Fraction(1)}, "sum of two standard uncertainties")
    hand("x1 * x2", {"x1": q("2", {"kind": "standardUncertainty", "u": "0.1"}, "5"), "x2": q("3", {"kind": "standardUncertainty", "u": "0.2"}, "7")}, None, {"x1": Fraction(1, 100), "x2": Fraction(4, 100)}, {"x1": Fraction(5), "x2": Fraction(7)}, {"x1": Fraction(3), "x2": Fraction(2)}, "product")
    hand("x1 / x2^2", {"x1": q("6", {"kind": "rectangular", "halfWidth": "0.3"}, "4"), "x2": q("2", {"kind": "triangular", "halfWidth": "0.1"}, "12")}, None, {"x1": Fraction(9, 100) / 3, "x2": Fraction(1, 100) / 6}, {"x1": Fraction(4), "x2": Fraction(12)}, {"x1": Fraction(1, 4), "x2": Fraction(-2 * 6, 8)}, "quotient with a square")
    hand(
        "x1 - x2",
        {"x1": q("5", {"kind": "standardUncertainty", "u": "0.1"}, "4"), "x2": q("4", {"kind": "standardUncertainty", "u": "0.1"}, "6")},
        [{"a": "x1", "b": "x2", "r": "0.5"}],
        {"x1": Fraction(1, 100), "x2": Fraction(1, 100)},
        {"x1": Fraction(4), "x2": Fraction(6)},
        {"x1": Fraction(1), "x2": Fraction(-1)},
        "correlated difference",
    )
    hand(
        "2 * x1 + 3 * x2 + x3",
        {
            "x1": q("1", {"kind": "typeA", "observations": ["1.1", "0.9", "1.2", "1.0"]}),
            "x2": q("2", {"kind": "normal", "expandedUncertainty": "0.5", "coverageFactor": "2"}, "8"),
            "x3": q("3", {"kind": "custom", "halfWidth": "0.6", "divisor": "2"}, "20"),
        },
        None,
        {"x1": Fraction(1, 240), "x2": Fraction(1, 16), "x3": Fraction(9, 100)},
        {"x1": Fraction(3), "x2": Fraction(8), "x3": Fraction(20)},
        {"x1": Fraction(2), "x2": Fraction(3), "x3": Fraction(1)},
        "mixed sources",
    )
    return cases


def textbook_check():
    out = []
    for label, formula, quantities, correlations, variances, dofs, c in textbook_cases():
        names = list(quantities)
        case = {"formula": formula, "quantities": quantities, "coverageProbability": "0.95", "degreesOfFreedomRule": "fractional"}
        if correlations:
            case["correlations"] = correlations
        r = model.evaluate_case(case)
        n = len(names)
        V = {a: {b: Fraction(0) for b in names} for a in names}
        for a in names:
            V[a][a] = variances[a]
        if correlations:
            for item in correlations:
                a, b, rho = item["a"], item["b"], Fraction(Decimal(item["r"]))
                u = rn34.f_sqrt(variances[a] * variances[b])
                V[a][b] = V[b][a] = rho * u
        uc2 = sum(c[a] * c[b] * V[a][b] for a in names for b in names)
        inv = {a: (Fraction(0) if dofs[a] is None else 1 / dofs[a]) for a in names}
        if not correlations:
            den = sum(c[a] ** 4 * variances[a] ** 2 * inv[a] for a in names)
        else:
            a, b = names
            rho = V[a][b] / rn34.f_sqrt(variances[a] * variances[b])
            ba2, bb2 = c[a] ** 2 * variances[a], c[b] ** 2 * variances[b]
            ba, bb = c[a] * rn34.f_sqrt(variances[a]), c[b] * rn34.f_sqrt(variances[b])
            den = ba2**2 * inv[a] + bb2**2 * inv[b]
            den += rho**2 * ba2 * bb2 * (inv[a] + inv[b] + inv[a] * inv[b] / 2)
            den += 2 * rho * ba * bb * (ba2 * inv[a] + bb2 * inv[b])
        nu = uc2 * uc2 / den
        exact = r.get("exact", {})
        mine_u = Fraction(*[int(x) for x in exact["combinedVariance"].split("/")]) if exact else None
        mine_nu = Fraction(*[int(x) for x in exact["effectiveDegreesOfFreedom"].split("/")]) if exact and exact["effectiveDegreesOfFreedom"] else None
        if correlations:
            agree_u = mine_u == uc2
            agree_nu = abs(mine_nu - nu) / nu < Fraction(1, 10**30)
        else:
            agree_u = mine_u == uc2
            agree_nu = mine_nu == nu
        out.append(
            {
                "label": label,
                "formula": formula,
                "uc2": f"{uc2.numerator}/{uc2.denominator}",
                "nu_eff": f"{nu.numerator}/{nu.denominator}",
                "nu_eff_text": rn34.text(nu),
                "uc2_equal": agree_u,
                "nu_eff_equal": agree_nu,
                "exactTypes": "uc2 and nu_eff exact fractions" if not correlations else "uc2 exact given the rounded covariance; nu_eff equal to 1e-30 (hand form uses rho, the oracle the covariance)",
            }
        )
    return out


def closed_forms():
    rng = random.Random(SEED)
    bad = []
    n = 0
    for _ in range(300):
        p = Fraction(rng.randrange(1, 10**5), 10**5)
        k1 = rn34.quantile_rn34(p, Fraction(1))
        with mp.workdps(80):
            e1 = mpmath.tan(mp.pi * mpf(p.numerator) / p.denominator / 2)
        ok1 = abs(mpf(k1.numerator) / k1.denominator - e1) < mpf(10) ** -60 * abs(e1) if False else None
        with mp.workdps(80):
            kk = mpf(k1.numerator) / k1.denominator
            ok1 = abs(kk - e1) <= abs(e1) * mpf(10) ** -33
        k2 = rn34.quantile_rn34(p, Fraction(2))
        with mp.workdps(80):
            pp = mpf(p.numerator) / p.denominator
            e2 = pp * mpmath.sqrt(2 / (1 - pp * pp))
            kk2 = mpf(k2.numerator) / k2.denominator
            ok2 = abs(kk2 - e2) <= abs(e2) * mpf(10) ** -33
        n += 2
        if not ok1:
            bad.append(("nu=1", str(p)))
        if not ok2:
            bad.append(("nu=2", str(p)))
    return n, bad


def cdf_checks():
    rng = random.Random(SEED + 2)
    bad = []
    n = 0
    for _ in range(200):
        t = Fraction(rng.randrange(-400000, 400000), 100000)
        c1 = rn34.student_t_cdf(t, Fraction(1))
        c2 = rn34.student_t_cdf(t, Fraction(2))
        with mp.workdps(80):
            tt = mpf(t.numerator) / t.denominator
            e1 = mpf(1) / 2 + mpmath.atan(tt) / mp.pi
            e2 = mpf(1) / 2 + tt / (2 * mpmath.sqrt(2 + tt * tt))
            ok = True
            for got, ref in ((c1, e1), (c2, e2)):
                g = mpf(got.numerator) / got.denominator
                ok = ok and abs(g - ref) <= abs(ref) * mpf(10) ** -33
        n += 2
        if not ok:
            bad.append(str(t))
    trips = 0
    for _ in range(100):
        P = Fraction(rng.randrange(1, 10**6), 10**6)
        nu = Fraction(rng.randrange(1, 4000), rng.choice([1, 3, 7]))
        q = rn34.quantile_one_sided(P, nu)
        back = rn34.student_t_cdf(q, nu)
        trips += 1
        if abs(back - P) > Fraction(1, 10**30):
            bad.append(f"roundtrip {P} {nu}")
    return n + trips, bad


def welch_worker(line):
    model.SECOND_ORDER[0] = False
    model.WELCH_FORMS[:] = []
    try:
        req = wire.parse_json(line)
        if req.get("op") != "model.evaluate":
            return None
        case = wire.read_model(req["input"])
        model.evaluate_case(case)
    except rn34.OracleError:
        return None
    if not model.WELCH_FORMS:
        return None
    return model.WELCH_FORMS[0] == model.WELCH_FORMS[1]


def welch_forms_check():
    lines = [l for l in open(HERE / "cases" / "generated.jsonl") if l.startswith('{"op":"model.evaluate"')]
    with multiprocessing.Pool(worker_count()) as pool:
        results = pool.map(welch_worker, lines, chunksize=20)
    checked = [r for r in results if r is not None]
    return len(checked), sum(1 for r in checked if not r)


def small_nu_rows():
    rows = []
    for c, e in zip(open(HERE / "cases" / "functions" / "coverageFactor.jsonl"), open(HERE / "expected" / "functions" / "coverageFactor.jsonl")):
        req, exp = wire.parse_json(c), json.loads(e)
        inp = req["input"]
        if "degreesOfFreedom" not in inp or Fraction(Decimal(inp["degreesOfFreedom"])) > Fraction(1, 100):
            continue
        rows.append((Fraction(Decimal(inp["coverageProbability"])), Fraction(Decimal(inp["degreesOfFreedom"])), exp))
    bad = []
    accepted = refused = 0
    for p, nu, exp in rows:
        alpha = 1 - p
        tail = rn34.make_t_functions(nu)[2]
        if exp["ok"]:
            accepted += 1
            c = Fraction(Decimal(exp["result"]["coverageFactor"]))
            lo, hi = rn34.rounding_interval(c)
            if not rn34.certify_bracket(tail, lo, hi, alpha, start=640):
                bad.append(("accepted value not bracketed", str(p), str(nu)))
        else:
            refused += 1
            with mp.workprec(1200):
                if not tail(mpf(10) ** 4800) > mpf(alpha.numerator) / alpha.denominator:
                    bad.append(("refusal not supported by the tail at 10^4800", str(p), str(nu)))
    return len(rows), accepted, refused, bad


def second_order_exactness():
    checked = 0
    bad = []
    for name in ("second-order-stability.jsonl", "published-second-order-stability.jsonl"):
        for line in open(HERE / "expected" / name):
            row = json.loads(line)
            e = row["exact30"]
            q = lambda key: None if e[key] is None else Fraction(Decimal(e[key]))
            var, inc, cv, sd, rel = q("variance"), q("varianceIncrement"), q("combinedVariance"), q("standardUncertainty"), q("relativeIncrease")
            checked += 1
            scale = max(abs(var), abs(inc), abs(cv))
            if scale == 0:
                continue
            if abs(var - (cv + inc)) > Fraction(2, 10**29) * scale:
                bad.append((row["id"], "variance != combinedVariance + varianceIncrement"))
            if sd is not None and abs(sd * sd - var) > Fraction(3, 10**29) * abs(var):
                bad.append((row["id"], "standardUncertainty^2 != variance"))
            if rel is not None and cv != 0 and abs((1 + rel) ** 2 * cv - var) > Fraction(3, 10**29) * abs(var):
                bad.append((row["id"], "(1 + relativeIncrease)^2 combinedVariance != variance"))
    return checked, bad


def series_vs_beta():
    rng = random.Random(SEED + 1)
    worst = mpf(0)
    for _ in range(60):
        nu = Fraction(rng.randrange(2000, 400000), rng.choice([1, 3, 7]))
        tail, density, tail_beta, tail_series = rn34.make_t_functions(nu)
        with mp.workprec(300):
            k = mpf(rng.random()) * 4 + mpf("0.1")
            a, b = tail_beta(k), tail_series(k)
            worst = max(worst, abs(a - b) / abs(a))
    return worst


def first_order_vs_sympy(limit=800, digits=130):
    import sympy

    cases, outs = [], []
    for line, exp in zip(open(HERE / "cases" / "generated.jsonl"), open(HERE / "expected" / "generated.jsonl")):
        exp = json.loads(exp)
        try:
            req = wire.parse_json(line)
            if req["op"] != "model.evaluate" or not exp["ok"]:
                continue
            case = wire.read_model(req["input"])
        except Exception:
            continue
        case["id"] = exp["id"]
        cases.append(case)
        outs.append(exp)
    rn34.configure(digits)
    worst = mpf(0)
    worst_id = None
    checked = 0
    over = []
    try:
        for c, o in zip(cases, outs):
            if not o["ok"] or checked >= limit:
                continue
            if "sensitivity" in json.dumps(c):
                continue
            ast = F.parse(c["formula"])
            if F.is_nonsmooth(ast):
                continue
            names = list(c["quantities"])
            syms = {n: sympy.Symbol(n) for n in names}
            expr = F.to_sympy(ast, syms)
            env = {n: model.read_quantity(n, c["quantities"][n], n).estimate for n in names}
            explicit = {n: Fraction(Decimal(c["quantities"][n]["sensitivity"])) for n in names if "sensitivity" in c["quantities"][n]}
            _, mine = F.evaluate_with_sensitivities(ast, env, names, explicit)
            with mp.workdps(digits + 40):
                for n in names:
                    d = sympy.diff(expr, syms[n])
                    if d == 0:
                        ref = mpf(0)
                    else:
                        fn = sympy.lambdify([syms[m] for m in names], d, modules="mpmath")
                        try:
                            ref = fn(*[mpf(env[m].numerator) / env[m].denominator for m in names])
                        except (ZeroDivisionError, ValueError):
                            continue
                        if isinstance(ref, mpmath.mpc):
                            continue
                    m = mpf(mine[n].numerator) / mine[n].denominator
                    rel = abs(m - ref) / abs(ref) if ref != 0 else abs(m)
                    if rel > worst:
                        worst, worst_id = rel, c["id"]
                    if rel > mpf(10) ** -(digits - 40):
                        over.append(c["id"])
            checked += 1
    finally:
        rn34.configure(34)
    return checked, worst, worst_id, sorted(set(over))


def main():
    t0 = time.time()
    report = {}
    names = ["sqrt", "exp", "log", "log10"]
    jobs = []
    per = COUNT // 14 + 1
    for name in names:
        for i in range(14):
            jobs.append((name, f"{SEED}-{i}", per))
    with multiprocessing.Pool(worker_count()) as pool:
        results = pool.map(compare_function, jobs, chunksize=1)
    summary = {}
    for name, count, bad in results:
        s = summary.setdefault(name, {"arguments": 0, "disagreements": []})
        s["arguments"] += count
        s["disagreements"] += bad
    report["decimal_crosscheck"] = {k: {"arguments": v["arguments"], "disagreements": len(v["disagreements"]), "examples": v["disagreements"][:5]} for k, v in summary.items()}
    n, bad = closed_forms()
    report["closed_forms_nu1_nu2"] = {"checks": n, "failures": bad}
    n_exact, bad_exact = second_order_exactness()
    report["second_order_exact30_identities"] = {"assessments": n_exact, "failures": bad_exact}
    nrows, nacc, nref, nbad = small_nu_rows()
    report["small_nu_coverage_factor_rows"] = {"rows": nrows, "accepted_and_bracketed": nacc, "refused_with_tail_bound": nref, "failures": nbad}
    wchecked, wbad = welch_forms_check()
    report["welch_satterthwaite_two_forms_equal"] = {"models": wchecked, "differences": wbad}
    n2, bad2 = cdf_checks()
    report["student_t_cdf_closed_forms_and_roundtrip"] = {"checks": n2, "failures": bad2}
    report["series_vs_betainc_relative_difference"] = mpmath.nstr(series_vs_beta(), 5)
    report["textbook"] = textbook_check()
    checked, worst, worst_id, over = first_order_vs_sympy()
    report["first_order_vs_sympy_at_130_digits"] = {"models": checked, "worst_relative_difference": mpmath.nstr(worst, 5), "worst_case": worst_id, "above_1e-90": over}
    checks = json.load(open(HERE / "expected" / "published-checks.json"))["checks"]
    g2 = [c for c in checks if c["example"].startswith("gum-g2")]
    report["gum_table_g2"] = {"cells": len(g2), "match": sum(1 for c in g2 if c["status"] == "match"), "explained": [c["label"] for c in g2 if c["status"] != "match"]}
    report["seconds"] = round(time.time() - t0, 1)
    with open(HERE / "expected" / "selfcheck.json", "w") as f:
        json.dump(report, f, indent=1)
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
