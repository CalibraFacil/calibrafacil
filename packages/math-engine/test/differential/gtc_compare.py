"""The engine against GTC (the GUM Tree Calculator of MSL New Zealand, an
implementation the project did not write), model by model.

    cd ~/.cache/calibra-rust && uv run --with GTC --with mpmath --with sympy python \
        <repo>/packages/math-engine/test/differential/gtc_compare.py <native driver> [--out report.json]

Every `model.evaluate` and `model.evaluateJoint` request of the oracle's
corpus (generated, published, sources, joint) and of the ledger is sent to the
engine's native driver and rebuilt in GTC: each elementary quantity an
uncertain real with its estimate, its standard uncertainty and its degrees of
freedom (read with the oracle's source reader, which only turns a source into
a variance); a quantity stated by its influences and each measurand of a
joint evaluation a GTC intermediate result of them, so that GTC tracks the
shared influences itself; correlations by `set_correlation` (inputs with
infinite degrees of freedom) or as one ensemble (`multiple_ureal`) when every
correlated input has the same finite degrees of freedom, which is the only
form GTC accepts for those.

Compared, each with its tolerance (GTC computes in binary64 by automatic
differentiation, so its figures are within a few units in the 16th digit of
the exact ones; the engine's are exact or correctly rounded to 34 digits):

- u_c: relative difference at most 1e-12;
- ν_eff: relative difference at most 1e-9, or both infinite (GTC writes
  `inf` above 10^6, where the engine writes the number: both above 10^6 counts
  as agreement);
- k: the engine's coverage factor against GTC's `k_factor` at the degrees of
  freedom the engine took k at (so the quantile itself is compared, not the
  rule), relative difference at most 1e-9;
- a joint evaluation's covariances and correlations: relative difference at
  most 1e-12 of the largest diagonal entry, and of 1.

A model GTC cannot express is counted apart with the reason: a non-smooth
function, an explicit sensitivity (GTC has no member for it), correlated
inputs of different finite degrees of freedom (GTC refuses them), a model
whose numbers overflow binary64. Every disagreement is listed.
"""

import json
import math
import subprocess
import sys
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
ORACLE = HERE.parent.parent / "rust" / "oracle"
sys.path.insert(0, str(ORACLE))

import GTC  # noqa: E402
from GTC import reporting  # noqa: E402

import model  # noqa: E402
import wire  # noqa: E402

NONSMOOTH = ("abs(", "floor(", "ceil(", "round(", "min(", "max(", "if_zero(", "student_t_inverse_2t(")
FUNCTIONS = {name: getattr(GTC, name) for name in ("sqrt", "exp", "log", "log10", "sin", "cos", "tan", "asin", "acos", "atan")}


class Skip(Exception):
    pass


NOT_COMPARED = {}


def python_formula(text):
    if any(f in text for f in NONSMOOTH):
        raise Skip("non-smooth function")
    return text.replace("^", "**").replace("pi()", "_pi")


def elementary(case, raw_quantities):
    """The GTC uncertain reals of the elementary quantities, and the stated
    results as GTC intermediates."""
    quantities = {sym: model.read_quantity(sym, spec, f"input.quantities.{sym}") for sym, spec in case["quantities"].items()}
    for spec in raw_quantities.values():
        if "sensitivity" in spec:
            raise Skip("explicit sensitivity")
    correlated = set()
    pairs = []
    for item in case.get("correlations", []):
        pairs.append((item["a"], item["b"], Fraction(Decimal(item["r"]))))
    for item in case.get("covariances", []):
        a, b = item["a"], item["b"]
        va, vb = quantities[a].variance, quantities[b].variance
        if va == 0 or vb == 0:
            continue
        pairs.append((a, b, Fraction(Decimal(item["covariance"])) / Fraction(math.sqrt(va * vb))))
    for a, b, _ in pairs:
        correlated |= {a, b}
    dofs = {sym: (math.inf if quantities[sym].dof is None else float(quantities[sym].dof)) for sym in correlated}
    finite = {d for d in dofs.values() if d != math.inf}
    if len(finite) > 1 or (finite and any(d == math.inf for d in dofs.values())):
        raise Skip("correlated inputs of different degrees of freedom (GTC accepts only one ensemble with a common ν)")
    values = {}
    ensemble = sorted(correlated)
    if finite:
        members = GTC.multiple_ureal(
            [float(quantities[s].estimate) for s in ensemble],
            [math.sqrt(float(quantities[s].variance)) for s in ensemble],
            next(iter(finite)),
            label_seq=ensemble,
        )
        values.update(dict(zip(ensemble, members)))
    for sym, q in quantities.items():
        if q.kind == "influences" or sym in values:
            continue
        df = math.inf if q.dof is None else float(q.dof)
        u = math.sqrt(float(q.variance))
        values[sym] = GTC.ureal(float(q.estimate), u, df=df, label=sym, independent=sym not in correlated)
    for a, b, r in pairs:
        if values[a].u > 0 and values[b].u > 0:
            GTC.set_correlation(float(r), values[a], values[b])
    for sym, q in quantities.items():
        if q.kind != "influences":
            continue
        total = float(q.estimate)
        for name, c in q.sensitivities.items():
            total = total + float(c) * (values[name] - float(quantities[name].estimate))
        values[sym] = total
    return values


def evaluate(formula, values):
    scope = dict(FUNCTIONS, _pi=math.pi, **values)
    with_math = python_formula(formula)
    result = eval(with_math, {"__builtins__": {}}, scope)  # noqa: S307
    if not hasattr(result, "u"):
        result = GTC.ureal(float(result), 0.0)
    return result


def close(a, b, tolerance):
    if a == b:
        return True
    scale = max(abs(a), abs(b))
    return scale == 0 or abs(a - b) <= tolerance * scale


def dof_close(engine_text, gtc_df):
    if engine_text == "Infinity":
        return gtc_df == math.inf or gtc_df > 1e6
    nu = float(Decimal(engine_text))
    if gtc_df == math.inf:
        return nu > 1e6
    return close(nu, gtc_df, 1e-9)


CAUSES = {
    "threshold": "GTC takes the normal quantile above 10^5 degrees of freedom (reporting.inf_dof); the engine takes Student's t at every finite ν, within 5e-34 of mpmath",
    "correlated": "the rules for correlated inputs with finite ν differ: the engine's generalised Welch-Satterthwaite (SPEC 4.3, Castrup 2010 Eq. 46), GTC the common ν of the ensemble (Willink 2007, 4.1)",
    "zero": "u_c is exactly zero: the engine reports ν_eff infinite (SPEC 4.3), GTC's Welch-Satterthwaite divides zero by zero",
    "binary64": "GTC evaluates at the binary64 estimates in binary64 (a cancellation, a sensitivity that is exactly zero, a periodic function of a large argument); the oracle, which evaluates exactly, gives the engine's figure",
}


def compare_model(result, gtc, label, where, found, correlated=False):
    uc = float(Decimal(result["combinedStandardUncertainty"]))
    zero = result["combinedVariance"] == "0"
    if not close(uc, gtc.u, 1e-12):
        found.append({"where": where, "what": f"{label}u_c", "engine": result["combinedStandardUncertainty"], "gtc": repr(gtc.u), "cause": "binary64"})
    if not dof_close(result["effectiveDegreesOfFreedom"], gtc.df):
        cause = "zero" if zero else ("correlated" if correlated else "binary64")
        found.append({"where": where, "what": f"{label}ν_eff", "engine": result["effectiveDegreesOfFreedom"], "gtc": repr(gtc.df), "cause": cause})
    nu = result.get("coverageDegreesOfFreedom")
    p = result.get("coverageProbability")
    if nu is not None and p is not None:
        df = math.inf if nu == "Infinity" else float(Decimal(nu))
        try:
            k = reporting.k_factor(df, float(Decimal(p)) * 100)
        except RuntimeError:
            # GTC's k_factor refuses fewer than one degree of freedom; the
            # engine's fractional rule takes k there (SPEC 4.3).
            NOT_COMPARED["k below one degree of freedom (GTC's k_factor refuses it)"] = NOT_COMPARED.get("k below one degree of freedom (GTC's k_factor refuses it)", 0) + 1
            return
        if not close(float(Decimal(result["coverageFactor"])), k, 1e-9):
            cause = "threshold" if df > reporting.inf_dof else "unexplained"
            found.append({"where": where, "what": f"{label}k", "engine": result["coverageFactor"], "gtc": repr(k), "cause": cause})


def cases():
    for name in ("generated.jsonl", "published.jsonl", "sources.jsonl", "joint.jsonl"):
        for index, line in enumerate((ORACLE / "cases" / name).read_text().splitlines()):
            try:
                request = wire.parse_json(line)
            except Exception:  # noqa: BLE001 - a raw edge case that is not JSON
                continue
            if isinstance(request, dict) and request.get("op") in ("model.evaluate", "model.evaluateJoint"):
                yield f"{name}:{index + 1}", line, request
    ledger = json.loads((HERE.parent / "ledger" / "ledger.json").read_text())
    for example in ledger["examples"]:
        for index, request in enumerate(example["requests"]):
            if request.get("op") in ("model.evaluate", "model.evaluateJoint"):
                line = json.dumps(request)
                yield f"ledger:{example['id']}[{index}]", line, wire.parse_json(line)


def main():
    driver = sys.argv[1]
    out = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else None
    rows = list(cases())
    answers = subprocess.run([driver], input="\n".join(line for _, line, _ in rows) + "\n", capture_output=True, text=True, check=True).stdout.splitlines()
    tally = {"compared": 0, "agree": 0, "differ": 0, "engineRefused": 0, "skipped": {}}
    differences = []
    for (where, _, request), answer in zip(rows, answers):
        response = json.loads(answer)
        if not response["ok"]:
            tally["engineRefused"] += 1
            continue
        result = response["result"]
        try:
            joint = request["op"] == "model.evaluateJoint"
            inp = request["input"]
            case = wire.read_model(inp, joint=joint)
            values = elementary(case, inp["quantities"])
            correlated = bool(case.get("correlations") or case.get("covariances"))
            found = []
            if joint:
                outputs = []
                for measurand, engine_m in zip(inp["measurands"], result["measurands"]):
                    y = evaluate(measurand["formula"], values)
                    values[measurand["name"]] = y
                    outputs.append(y)
                    compare_model(engine_m, y, f"{measurand['name']}.", where, found, correlated)
                scale = max([float(Decimal(row[i])) for i, row in enumerate(result["covariance"])] + [1e-300])
                for k, yk in enumerate(outputs):
                    for l, yl in enumerate(outputs):
                        cov = GTC.get_covariance(yk, yl) if k != l else yk.u * yk.u
                        if abs(float(Decimal(result["covariance"][k][l])) - cov) > 1e-12 * scale:
                            found.append({"where": where, "what": f"covariance[{k}][{l}]", "engine": result["covariance"][k][l], "gtc": repr(cov), "cause": "unexplained"})
                        r_engine = result["correlation"][k][l]
                        if r_engine is not None and k != l:
                            r = GTC.get_correlation(yk, yl)
                            if abs(float(Decimal(r_engine)) - r) > 1e-12:
                                found.append({"where": where, "what": f"correlation[{k}][{l}]", "engine": r_engine, "gtc": repr(r), "cause": "unexplained"})
            else:
                y = evaluate(inp["formula"], values)
                compare_model(result, y, "", where, found, correlated)
        except Skip as reason:
            tally["skipped"][str(reason)] = tally["skipped"].get(str(reason), 0) + 1
            continue
        except (OverflowError, ValueError, ZeroDivisionError, ArithmeticError, wire.OracleError) as error:
            key = f"GTC cannot evaluate it in binary64 ({type(error).__name__})"
            tally["skipped"][key] = tally["skipped"].get(key, 0) + 1
            continue
        tally["compared"] += 1
        if joint:
            tally["jointCompared"] = tally.get("jointCompared", 0) + 1
            if not found:
                tally["jointAgree"] = tally.get("jointAgree", 0) + 1
        if found:
            tally["differ"] += 1
            differences.extend(found)
        else:
            tally["agree"] += 1
    by_what = {}
    by_cause = {}
    for d in differences:
        key = d["what"].split(".")[-1].split("[")[0]
        by_what[key] = by_what.get(key, 0) + 1
        by_cause[d["cause"]] = by_cause.get(d["cause"], 0) + 1
    joint = sum(1 for _, _, request in rows if request.get("op") == "model.evaluateJoint")
    report = {
        "gtc": GTC.version,
        "models": len(rows),
        "jointEvaluations": joint,
        **tally,
        "figuresNotCompared": NOT_COMPARED,
        "differencesByFigure": by_what,
        "differencesByCause": by_cause,
        "causes": CAUSES,
        "differences": differences,
    }
    text = json.dumps(report, ensure_ascii=False, indent=1)
    if out:
        Path(out).write_text(text + "\n")
    print(json.dumps({k: v for k, v in report.items() if k != "differences"}, ensure_ascii=False, indent=1))
    # --check <recorded report>: no difference without a cause, and the counts
    # of the recorded run (a change of either is a finding to explain).
    if "--check" in sys.argv:
        recorded = json.loads(Path(sys.argv[sys.argv.index("--check") + 1]).read_text())
        keys = ("models", "compared", "agree", "differ", "engineRefused", "skipped", "differencesByCause")
        changed = [key for key in keys if recorded.get(key) != report.get(key)]
        unexplained = by_cause.get("unexplained", 0)
        if changed or unexplained:
            print(f"differs from the recorded run in {changed}; {unexplained} unexplained", file=sys.stderr)
            sys.exit(1)


if __name__ == "__main__":
    main()
