"""Cases of curve.fit (contracts 1.3 and 1.4, SPEC 4.5), with the oracle's answers.

    uv run --with mpmath --with sympy python make_fit.py

Writes cases/fit.jsonl and expected/fit.jsonl:

- 400 generated fits: polynomials of degree 0 to 4 (with and without the
  constant term, about a third about a centre), linear models of one to three
  regressors, 3 to 24 points; the uncertainty of y stated on every point, from
  relative weights, or from the residuals with unit weights, a third each;
  predictions at two to four points, a coverage probability with either rule
  or a coverage factor on two in three;
- GUM H.3 (the thermometer) and the eleven NIST StRD linear-regression sets
  (the engine's copies, ../crates/engine/src/calc/tests/strd/);
- refusals the calculation finds: a singular design (repeated x), and too few
  points for the residuals;
- 150 generated fits whose observations share influences (contract 1.4):
  one to three shared quantities, standard (some of finite degrees of
  freedom, two of them correlated on a third of the cases) or rectangular,
  each point stating its own uncertainty and influences on some or all of
  them; EURAMET cg-18 example H1 by C2.2 (U(m_ref) = s sᵀ); and the
  uncorrelated limit (a shared quantity of zero variance).

The oracle (wire.op_fit) solves the normal equations on Fractions; the engine
by fraction-free elimination on integers. With shared influences the oracle
forms V = D + C U Cᵀ and inverts it outright; the engine never forms V⁻¹
(Woodbury's identity on the shared quantities).
"""

import json
import random
import re
from pathlib import Path

import wire

SEED = 20261222
HERE = Path(__file__).resolve().parent
STRD = HERE.parent / "crates" / "engine" / "src" / "calc" / "tests" / "strd"


def dec(rng, lo, hi, digits):
    value = rng.uniform(lo, hi)
    return f"{value:.{digits}f}"


def generated(index):
    rng = random.Random(SEED * 1000 + index)
    linear = rng.random() < 0.25
    intercept = rng.random() < 0.8
    if linear:
        regressors = rng.randint(1, 3)
        model = {"kind": "linear", "regressors": regressors}
        p = regressors + int(intercept)
    else:
        degree = rng.randint(0 if intercept else 1, 4)
        model = {"kind": "polynomial", "degree": degree}
        if rng.random() < 0.33:
            model["center"] = dec(rng, -5, 25, rng.randint(0, 2))
        p = degree + int(intercept)
    if not intercept:
        model["intercept"] = False
    mode = rng.choice(["stated", "weights", "residuals"])
    n = rng.randint(p + 1, max(p + 2, 24))
    digits = rng.randint(1, 5)
    points = []
    coefficients = [rng.uniform(-3, 3) for _ in range(p + 1)]
    for _ in range(n):
        if linear:
            xs = [dec(rng, -10, 10, digits) for _ in range(model["regressors"])]
            mean = coefficients[0] + sum(c * float(x) for c, x in zip(coefficients[1:], xs))
            point = {"regressors": xs}
        else:
            x = dec(rng, -2, 30, digits)
            mean = sum(c * float(x) ** k for k, c in enumerate(coefficients[:3]))
            point = {"x": x}
        point["y"] = f"{mean + rng.gauss(0, 0.1):.{rng.randint(2, 6)}f}"
        if mode == "stated":
            point["standardUncertainty"] = dec(rng, 0.01, 0.5, 3)
            if float(point["standardUncertainty"]) == 0:
                point["standardUncertainty"] = "0.01"
        elif mode == "weights":
            point["weight"] = dec(rng, 0.1, 5, 2)
            if float(point["weight"]) == 0:
                point["weight"] = "1"
        points.append(point)
    request = {"op": "curve.fit", "input": {"model": model, "points": points}}
    asked = rng.randint(0, 4)
    if asked:
        if linear:
            request["input"]["evaluateAtRegressors"] = [[dec(rng, -10, 10, 2) for _ in range(model["regressors"])] for _ in range(asked)]
        else:
            request["input"]["evaluateAt"] = [dec(rng, -2, 30, 2) for _ in range(asked)]
    choice = rng.random()
    if choice < 0.33:
        request["input"]["coverageProbability"] = rng.choice(["0.95", "0.9545", "0.99"])
        request["input"]["degreesOfFreedomRule"] = rng.choice(["truncated", "fractional"])
    elif choice < 0.66:
        request["input"]["coverageFactor"] = rng.choice(["2", "1.96", "3"])
    return request


def generated_shared(index):
    rng = random.Random(SEED * 7000 + index)
    request = generated(10000 + index)
    request["input"].pop("coverageProbability", None)
    request["input"].pop("degreesOfFreedomRule", None)
    request["input"].pop("coverageFactor", None)
    count = rng.randint(1, 3)
    symbols = [f"s{j}" for j in range(count)]
    quantities = {}
    standard = []
    for symbol in symbols:
        if rng.random() < 0.75:
            spec = {"estimate": "0", "uncertainty": {"kind": "standard", "standardUncertainty": dec(rng, 0.01, 0.3, 2)}}
            if spec["uncertainty"]["standardUncertainty"] == "0.00":
                spec["uncertainty"]["standardUncertainty"] = "0.05"
            if rng.random() < 0.5:
                spec["degreesOfFreedom"] = str(rng.randint(4, 60))
            standard.append(symbol)
        else:
            spec = {"estimate": "0", "uncertainty": {"kind": "rectangular", "halfWidth": dec(rng, 0.01, 0.3, 2)}}
            if spec["uncertainty"]["halfWidth"] == "0.00":
                spec["uncertainty"]["halfWidth"] = "0.05"
        quantities[symbol] = spec
    request["input"]["quantities"] = quantities
    if len(standard) >= 2 and rng.random() < 0.33:
        request["input"]["relationships"] = [{"kind": "correlation", "between": standard[:2], "value": rng.choice(["0.5", "-0.3", "0.9", "1"])}]
    used = set()
    for point in request["input"]["points"]:
        point.pop("weight", None)
        point["standardUncertainty"] = dec(rng, 0.01, 0.5, 3)
        if float(point["standardUncertainty"]) == 0:
            point["standardUncertainty"] = "0.01"
        influences = {}
        for symbol in symbols:
            if rng.random() < 0.7:
                influences[symbol] = rng.choice(["1", "-1", dec(rng, -2, 2, 2)])
                used.add(symbol)
        if influences:
            point["influences"] = influences
    for symbol in symbols:
        if symbol not in used:
            request["input"]["points"][0].setdefault("influences", {})[symbol] = "1"
    choice = rng.random()
    if choice < 0.5:
        request["input"]["coverageProbability"] = rng.choice(["0.95", "0.9545", "0.99"])
        request["input"]["degreesOfFreedomRule"] = rng.choice(["truncated", "fractional"])
    elif choice < 0.75:
        request["input"]["coverageFactor"] = rng.choice(["2", "1.96"])
    return request


def shared_published():
    indication = ["0", "50.0004", "100.0006", "150.0009", "220.0014"]
    error = ["0", "0.0004", "0.0007", "0.0010", "0.0013"]
    own = ["0.000118", "0.000124", "0.000134", "0.000149", "0.000175"]
    reference = ["0", "0.000107", "0.000205", "0.000312", "0.000459"]
    points = []
    for x, y, u, s in zip(indication, error, own, reference):
        point = {"x": x, "y": y, "standardUncertainty": u}
        if s != "0":
            point["influences"] = {"reference": s}
        points.append(point)
    yield "cg18-h1-gls", {
        "op": "curve.fit",
        "input": {
            "model": {"kind": "polynomial", "degree": 1, "intercept": False},
            "points": points,
            "quantities": {"reference": {"estimate": "0", "uncertainty": {"kind": "standard", "standardUncertainty": "1"}}},
            "evaluateAt": ["100"],
            "coverageFactor": "2",
            "parameterNames": ["a1"],
        },
    }
    plain = {"model": {"kind": "polynomial", "degree": 1}, "points": [{"x": str(x), "y": y, "standardUncertainty": u} for x, y, u in zip(range(5), ["0.1", "1.2", "1.9", "3.2", "3.9"], ["0.1", "0.2", "0.1", "0.3", "0.2"])], "evaluateAt": ["2.5"], "coverageProbability": "0.95", "degreesOfFreedomRule": "truncated"}
    yield "fit-uncorrelated-limit-plain", {"op": "curve.fit", "input": plain}
    limit = json.loads(json.dumps(plain))
    limit["quantities"] = {"z": {"estimate": "0", "uncertainty": {"kind": "standard", "standardUncertainty": "0"}}}
    for point in limit["points"]:
        point["influences"] = {"z": "1"}
    yield "fit-uncorrelated-limit-shared", {"op": "curve.fit", "input": limit}


def strd(name, model):
    lines = (STRD / f"{name}.dat").read_text().splitlines()
    start = max(i for i, line in enumerate(lines) if line.startswith("Data:"))

    def number(token):
        token = token.lstrip("+").rstrip(".")
        if token.startswith("-."):
            return "-0." + token[2:]
        if token.startswith("."):
            return "0." + token[1:]
        return token

    rows = [[number(t) for t in line.split()] for line in lines[start + 1 :] if line.strip()]
    if model["kind"] == "linear":
        points = [{"regressors": row[1:], "y": row[0]} for row in rows]
    else:
        points = [{"x": row[1], "y": row[0]} for row in rows]
    return {"op": "curve.fit", "input": {"model": model, "points": points}}


def published():
    readings = ["21.521", "22.012", "22.512", "23.003", "23.507", "23.999", "24.513", "25.002", "25.503", "26.010", "26.511"]
    corrections = ["-0.171", "-0.169", "-0.166", "-0.159", "-0.164", "-0.165", "-0.156", "-0.157", "-0.159", "-0.161", "-0.160"]
    yield "gum-h3", {
        "op": "curve.fit",
        "input": {
            "model": {"kind": "polynomial", "degree": 1, "center": "20"},
            "points": [{"x": t, "y": b} for t, b in zip(readings, corrections)],
            "evaluateAt": ["30"],
            "coverageProbability": "0.95",
            "degreesOfFreedomRule": "truncated",
            "parameterNames": ["y1", "y2"],
            "observationPrefix": "b",
        },
    }
    models = {
        "Norris": {"kind": "polynomial", "degree": 1},
        "Pontius": {"kind": "polynomial", "degree": 2},
        "NoInt1": {"kind": "polynomial", "degree": 1, "intercept": False},
        "NoInt2": {"kind": "polynomial", "degree": 1, "intercept": False},
        "Filip": {"kind": "polynomial", "degree": 10},
        "Longley": {"kind": "linear", "regressors": 6},
        "Wampler1": {"kind": "polynomial", "degree": 5},
        "Wampler2": {"kind": "polynomial", "degree": 5},
        "Wampler3": {"kind": "polynomial", "degree": 5},
        "Wampler4": {"kind": "polynomial", "degree": 5},
        "Wampler5": {"kind": "polynomial", "degree": 5},
    }
    for name, model in models.items():
        yield f"strd-{name}", strd(name, model)


def refusals():
    yield "fit-singular", {"op": "curve.fit", "input": {"model": {"kind": "polynomial", "degree": 2}, "points": [{"x": 1, "y": 1}, {"x": 1, "y": 2}, {"x": 2, "y": 3}, {"x": 2, "y": 5}]}}
    yield "fit-collinear", {"op": "curve.fit", "input": {"model": {"kind": "linear", "regressors": 2}, "points": [{"regressors": [1, 2], "y": 1}, {"regressors": [2, 4], "y": 2}, {"regressors": [3, 6], "y": 2}, {"regressors": [4, 8], "y": 3}]}}
    yield "fit-few", {"op": "curve.fit", "input": {"model": {"kind": "polynomial", "degree": 2}, "points": [{"x": 1, "y": 1}, {"x": 2, "y": 2}, {"x": 3, "y": 2}]}}


def main():
    rows = []
    for index in range(400):
        line = wire.dumps_request(generated(index))
        rows.append((f"fit-{index:05d}", line, wire.handle_text(line)))
    for case_id, request in list(published()) + list(refusals()):
        line = wire.dumps_request(request)
        rows.append((case_id, line, wire.handle_text(line)))
    for index in range(150):
        line = wire.dumps_request(generated_shared(index))
        rows.append((f"fit-shared-{index:05d}", line, wire.handle_text(line)))
    for case_id, request in shared_published():
        line = wire.dumps_request(request)
        rows.append((case_id, line, wire.handle_text(line)))
    with open(HERE / "cases" / "fit.jsonl", "w") as f, open(HERE / "expected" / "fit.jsonl", "w") as g:
        for case_id, line, out in rows:
            f.write(line + "\n")
            g.write(json.dumps(dict({"id": case_id}, **out), separators=(",", ":")) + "\n")
    ok = sum(1 for _, _, o in rows if o["ok"])
    print(f"fit: {len(rows)} cases, {ok} ok, {len(rows) - ok} refused")


if __name__ == "__main__":
    main()
