"""Cases of what contract 1.2 added (SPEC 4.1 and 4.4), with the oracle's answers.

    uv run --with mpmath --with sympy python make_sources.py

Writes

- cases/sources.jsonl: `model.evaluate` requests whose quantities use the new
  sources (a standard uncertainty by its variance; Type A by a stated standard
  deviation or variance, or a series averaged over other readings; trapezoidal;
  curvilinear trapezoid) beside the old ones, and quantities stated by their
  influences, with and without relationships between the elementary ones; the
  second-order assessment is on, its exact figures in
  expected/sources-second-order-stability.jsonl;
- cases/sources-ops.jsonl: `uncertainty.typeB` of the new kinds,
  `uncertainty.typeA` averaged over other readings, and refused requests, each
  with exactly one fault;
- cases/joint.jsonl: `model.evaluateJoint` requests (generated, the published
  examples of GUM-6 10.5 and GUM H.2, refusals, and 60 whose measurands
  state their own coverage, contract 1.4), the second-order
  assessment off (each measurand's is `model.evaluate`'s of its formula written
  out, which the engine's tests hold equal).
"""

import json
import multiprocessing
import random
import time
from pathlib import Path

import wire

SEED = 20261221
HERE = Path(__file__).resolve().parent
SYMBOLS = ["a", "b", "c", "d", "e", "f"]



def worker_count():
    """The worker processes: ORACLE_JOBS, 6 by default (the machine is shared
    with other suites; the answers do not depend on it)."""
    import os

    return max(1, int(os.environ.get("ORACLE_JOBS", "6")))

def dec(rng, lo=-3, hi=1, digits=None):
    nd = digits or rng.choice([1, 2, 3, 4, 6])
    mant = rng.randrange(10 ** (nd - 1), 10**nd) if nd > 1 else rng.randrange(1, 10)
    return f"{mant}e{rng.randrange(lo, hi + 1) - nd + 1}"


def estimate(rng):
    return dec(rng, 0, 2, rng.choice([2, 3, 5, 8]))


def bound(rng, src):
    if rng.random() < 0.6:
        src["halfWidth"] = dec(rng, -3, 0)
    else:
        lo = rng.randrange(-500, 500)
        width = rng.randrange(1, 300)
        scale = rng.choice([1000, 10000])
        src["limits"] = {"lower": str(lo / scale) if lo % scale else str(lo // scale), "upper": str((lo + width) / scale)}
    return src


def half_width_of(src):
    from decimal import Decimal

    if "halfWidth" in src:
        return Decimal(src["halfWidth"])
    return (Decimal(src["limits"]["upper"]) - Decimal(src["limits"]["lower"])) / 2


def source(rng, new_only=False):
    kinds = ["standardVariance", "typeASummaryS", "typeASummaryV", "typeAAveraged", "trapezoidal", "curvilinearTrapezoid"]
    if not new_only:
        kinds += ["standard", "typeA", "normal", "rectangular", "triangular"]
    kind = rng.choice(kinds)
    q = {}
    if kind == "standardVariance":
        q["uncertainty"] = {"kind": "standard", "variance": dec(rng, -6, -1)}
    elif kind == "standard":
        q["uncertainty"] = {"kind": "standard", "standardUncertainty": dec(rng, -3, 0)}
    elif kind in ("typeASummaryS", "typeASummaryV"):
        member = "standardDeviation" if kind == "typeASummaryS" else "variance"
        q["uncertainty"] = {"kind": "typeA", member: dec(rng, -4, -1), "averagedReadings": rng.choice([1, 2, 3, 4, 5, 10])}
        q["degreesOfFreedom"] = rng.choice([2, 3, 4, 5, 9, 14, 19, 29, "4.5", "Infinity"])
    elif kind in ("typeA", "typeAAveraged"):
        n = rng.choice([2, 3, 4, 5, 6, 10])
        base = rng.randrange(1000, 9999)
        obs = [str((base + rng.randrange(-30, 31)) / 1000) for _ in range(n)]
        q["uncertainty"] = {"kind": "typeA", "observations": obs}
        if kind == "typeAAveraged":
            m = rng.choice([x for x in (1, 2, 3, 4, 5, 8, 20) if x != n])
            q["uncertainty"]["averagedReadings"] = m
            q["estimate"] = str(base / 1000)
        elif rng.random() < 0.3:
            q["uncertainty"]["averagedReadings"] = n
    elif kind == "normal":
        q["uncertainty"] = {"kind": "normal", "expandedUncertainty": dec(rng, -3, 0), "coverageFactor": rng.choice(["2", "1.96", "2.5"])}
    elif kind in ("rectangular", "triangular"):
        q["uncertainty"] = bound(rng, {"kind": kind})
    elif kind == "trapezoidal":
        q["uncertainty"] = bound(rng, {"kind": "trapezoidal"})
        q["uncertainty"]["beta"] = rng.choice(["0", "1", "0.5", "0.25", "0.8", "0.333", "0.9"])
    else:
        src = bound(rng, {"kind": "curvilinearTrapezoid"})
        a = half_width_of(src)
        fraction = rng.choice(["0", "0.1", "0.25", "0.5", "1"])
        from decimal import Decimal

        src["limitHalfWidth"] = format((a * Decimal(fraction)).normalize(), "f")
        q["uncertainty"] = src
    if "estimate" not in q and not (q["uncertainty"]["kind"] == "typeA" and "observations" in q["uncertainty"] and q["uncertainty"].get("averagedReadings", len(q["uncertainty"]["observations"])) == len(q["uncertainty"]["observations"])):
        q["estimate"] = estimate(rng)
    if "degreesOfFreedom" not in q and rng.random() < 0.25 and q["uncertainty"]["kind"] != "typeA":
        q["degreesOfFreedom"] = rng.choice([3, 8, 12, 50, "Infinity"])
    return q


TEMPLATES = [
    "{0}+{1}",
    "{0}*{1}",
    "{0}/{1}",
    "{0}*{1}+{2}",
    "({0}-{1})*{2}",
    "sqrt({0})*{1}",
    "{0}*exp({1}/10000)",
    "log({0})+{1}^2",
    "{0}*(1+{1}*({2}-20))",
    "{0}+{1}+{2}+{3}",
    "{0}*{1}/{2}",
    "{0}^2/{1}",
]


def formula(rng, names):
    while True:
        t = rng.choice(TEMPLATES)
        count = max(int(ch) for ch in t if ch.isdigit()) + 1
        if count <= len(names):
            chosen = rng.sample(names, count)
            return t.format(*chosen), set(chosen)


def coverage(rng, inp, index):
    if rng.random() < 0.8:
        inp["coverageProbability"] = rng.choice(["0.95", "0.9545", "0.99", "0.6827"])
        inp["degreesOfFreedomRule"] = "truncated" if index % 2 == 0 else "fractional"
    else:
        inp["coverageFactor"] = rng.choice(["2", "1.96", "3"])


def stated(rng, quantities, elementary):
    """A quantity stated by its influences over 1 to 3 elementary quantities."""
    keys = rng.sample(elementary, rng.randrange(1, min(3, len(elementary)) + 1))
    return {"estimate": estimate(rng), "uncertainty": {"kind": "influences", "sensitivities": {k: dec(rng, -1, 1) if rng.random() < 0.8 else "-" + dec(rng, -1, 1) for k in keys}}}


def relationships(rng, names):
    pairs = [(names[i], names[j]) for i in range(len(names)) for j in range(i + 1, len(names))]
    rng.shuffle(pairs)
    return [{"kind": "correlation", "between": [a, b], "value": rng.choice(["0.3", "-0.4", "0.5", "0.9", "-0.2", "0.7"])} for a, b in pairs[: rng.randrange(1, min(3, len(pairs)) + 1)]]


def model_case(index):
    rng = random.Random(f"{SEED}-model-{index}")
    for _ in range(200):
        n = rng.randrange(2, 6)
        names = SYMBOLS[:n]
        quantities = {nm: source(rng, new_only=(i == 0)) for i, nm in enumerate(names)}
        text, used = formula(rng, names)
        inp = {"formula": text, "quantities": {}}
        for nm in names:
            if nm in used:
                inp["quantities"][nm] = quantities[nm]
        elementary = sorted(inp["quantities"])
        if rng.random() < 0.3 and elementary:
            q = stated(rng, inp["quantities"], elementary)
            inp["quantities"]["s"] = q
            inp["formula"] = f"({inp['formula']})+s" if rng.random() < 0.5 else f"s*({inp['formula']})"
        if rng.random() < 0.2 and len(elementary) > 1:
            inp["relationships"] = relationships(rng, elementary)
        coverage(rng, inp, index)
        request = {"op": "model.evaluate", "input": inp}
        line = wire.dumps_request(request)
        out = wire.handle_text(line)
        if out["ok"]:
            return line, out, dict(wire.SIDE.get("secondOrder", {}))
    raise RuntimeError(f"no valid case for {index}")


def joint_case(index):
    rng = random.Random(f"{SEED}-joint-{index}")
    for _ in range(200):
        n = rng.randrange(2, 6)
        names = SYMBOLS[:n]
        quantities = {nm: source(rng) for nm in names}
        measurands = []
        made = []
        used = set()
        for k in range(rng.randrange(2, 5)):
            pool = names + made if made and rng.random() < 0.6 else names
            text, chosen = formula(rng, pool)
            used |= chosen
            name = f"m{k}"
            measurands.append({"name": name, "formula": text})
            made.append(name)
        inp = {"quantities": {nm: q for nm, q in quantities.items() if nm in used}, "measurands": measurands}
        elementary = sorted(inp["quantities"])
        if rng.random() < 0.25 and elementary:
            inp["quantities"]["s"] = stated(rng, inp["quantities"], elementary)
            measurands.append({"name": f"m{len(measurands)}", "formula": f"s*{rng.choice(made)}"})
        if rng.random() < 0.3 and len(elementary) > 1:
            inp["relationships"] = relationships(rng, elementary)
        coverage(rng, inp, index)
        request = {"op": "model.evaluateJoint", "options": {"secondOrder": False}, "input": inp}
        line = wire.dumps_request(request)
        out = wire.handle_text(line)
        if out["ok"]:
            return line, out
    raise RuntimeError(f"no valid joint case for {index}")


def joint_coverage_case(index):
    """A generated joint case (from joint_case's sequence beyond the first
    300) whose measurands state their own coverage on about half of them
    (contract 1.4): a probability with either rule, or a factor."""
    rng = random.Random(f"{SEED}-joint-coverage-{index}")
    line, _ = joint_case(10000 + index)
    request = json.loads(line)
    for measurand in request["input"]["measurands"]:
        if rng.random() < 0.5:
            continue
        if rng.random() < 0.7:
            measurand["coverageProbability"] = rng.choice(["0.95", "0.9545", "0.99"])
            measurand["degreesOfFreedomRule"] = rng.choice(["truncated", "fractional"])
        else:
            measurand["coverageFactor"] = rng.choice(["2", "1.645", "3"])
    line = wire.dumps_request(request)
    return line, wire.handle_text(line)


def published_joint():
    """GUM-6 10.5 (the resistors in series) and GUM H.2 (R, X, Z)."""
    rows = []
    q = {"RS": {"estimate": "1000", "uncertainty": {"kind": "standard", "standardUncertainty": "0.1"}}}
    ms = []
    for i in range(1, 11):
        q[f"a{i}"] = {"estimate": "1", "uncertainty": {"kind": "standard", "standardUncertainty": "0"}}
        ms.append({"name": f"R{i}", "formula": f"a{i}*RS"})
    ms.append({"name": "Rref", "formula": "+".join(f"R{i}" for i in range(1, 11))})
    rows.append(("gum6-10.5-resistors", {"op": "model.evaluateJoint", "options": {"secondOrder": False}, "input": {"quantities": q, "measurands": ms, "coverageProbability": "0.95", "degreesOfFreedomRule": "truncated"}}))
    V = ["5.007", "4.994", "5.005", "4.990", "4.999"]
    current = ["19.663", "19.639", "19.640", "19.685", "19.678"]
    phase = ["1.0456", "1.0438", "1.0468", "1.0428", "1.0433"]
    h2 = {
        "quantities": {
            "V": {"uncertainty": {"kind": "typeA", "observations": V}},
            "I": {"uncertainty": {"kind": "typeA", "observations": current}},
            "phi": {"uncertainty": {"kind": "typeA", "observations": phase}},
        },
        "relationships": [
            {"kind": "covariance", "between": ["V", "I"], "value": "-1.08e-5"},
            {"kind": "covariance", "between": ["V", "phi"], "value": "2.07e-6"},
            {"kind": "covariance", "between": ["I", "phi"], "value": "-4.595e-6"},
        ],
        "measurands": [{"name": "R", "formula": "1000*V/I*cos(phi)"}, {"name": "X", "formula": "1000*V/I*sin(phi)"}, {"name": "Z", "formula": "1000*V/I"}],
        "coverageFactor": "2",
    }
    rows.append(("gum-h2-joint", {"op": "model.evaluateJoint", "options": {"secondOrder": False}, "input": h2}))
    return rows


X = {"estimate": "1", "uncertainty": {"kind": "standard", "standardUncertainty": "0.1"}}


def refusals():
    """Requests with exactly one fault each."""
    m = lambda quantities, formula="x", **rest: {"op": "model.evaluate", "input": dict({"formula": formula, "quantities": quantities, "coverageFactor": "2"}, **rest)}
    j = lambda quantities, measurands, **rest: {"op": "model.evaluateJoint", "input": dict({"quantities": quantities, "measurands": measurands, "coverageFactor": "2"}, **rest)}
    stated = lambda keys, **extra: dict({"estimate": "1", "uncertainty": {"kind": "influences", "sensitivities": keys}}, **extra)
    return [
        ("standard-neither", {"op": "uncertainty.typeB", "input": {"kind": "standard"}}),
        ("standard-both", {"op": "uncertainty.typeB", "input": {"kind": "standard", "standardUncertainty": "0.1", "variance": "0.01"}}),
        ("standard-negative-variance", {"op": "uncertainty.typeB", "input": {"kind": "standard", "variance": "-0.01"}}),
        ("trapezoid-beta-above-one", {"op": "uncertainty.typeB", "input": {"kind": "trapezoidal", "halfWidth": "1", "beta": "1.5"}}),
        ("trapezoid-beta-missing", {"op": "uncertainty.typeB", "input": {"kind": "trapezoidal", "halfWidth": "1"}}),
        ("ctrap-d-above-a", {"op": "uncertainty.typeB", "input": {"kind": "curvilinearTrapezoid", "halfWidth": "0.1", "limitHalfWidth": "0.2"}}),
        ("ctrap-d-negative", {"op": "uncertainty.typeB", "input": {"kind": "curvilinearTrapezoid", "halfWidth": "0.1", "limitHalfWidth": "-0.01"}}),
        ("typeb-influences", {"op": "uncertainty.typeB", "input": {"kind": "influences", "sensitivities": {"x": "1"}}}),
        ("typea-summary-without-readings", m({"x": {"estimate": "1", "degreesOfFreedom": 4, "uncertainty": {"kind": "typeA", "standardDeviation": "0.1"}}})),
        ("typea-summary-without-dof", m({"x": {"estimate": "1", "uncertainty": {"kind": "typeA", "standardDeviation": "0.1", "averagedReadings": 3}}})),
        ("typea-summary-without-estimate", m({"x": {"degreesOfFreedom": 4, "uncertainty": {"kind": "typeA", "variance": "0.01", "averagedReadings": 3}}})),
        ("typea-averaged-without-estimate", m({"x": {"uncertainty": {"kind": "typeA", "observations": ["1", "2"], "averagedReadings": 3}}})),
        ("typea-two-spreads", m({"x": {"estimate": "1", "degreesOfFreedom": 4, "uncertainty": {"kind": "typeA", "standardDeviation": "0.1", "variance": "0.01", "averagedReadings": 3}}})),
        ("typea-no-spread", m({"x": {"estimate": "1", "degreesOfFreedom": 4, "uncertainty": {"kind": "typeA", "averagedReadings": 3}}})),
        ("typea-readings-zero", m({"x": {"estimate": "1", "degreesOfFreedom": 4, "uncertainty": {"kind": "typeA", "standardDeviation": "0.1", "averagedReadings": 0}}})),
        ("influences-unknown", m({"x": X, "q": stated({"y": "1"})}, "x+q")),
        ("influences-derived", m({"x": X, "p": stated({"x": "1"}), "q": stated({"p": "1"})}, "p+q")),
        ("influences-dof", m({"x": X, "q": stated({"x": "1"}, degreesOfFreedom=3)}, "q")),
        ("influences-sensitivity", m({"x": X, "q": stated({"x": "1"}, sensitivity="2")}, "q")),
        ("influences-relationship", m({"x": X, "q": stated({"x": "1"})}, "x+q", relationships=[{"kind": "correlation", "between": ["x", "q"], "value": "0.5"}])),
        ("influences-unused", m({"x": X, "q": stated({"x": "1"})}, "x")),
        ("influences-without-estimate", m({"x": X, "q": {"uncertainty": {"kind": "influences", "sensitivities": {"x": "1"}}}}, "q")),
        ("joint-unknown-name", j({"x": X}, [{"name": "a", "formula": "b+x"}, {"name": "b", "formula": "x"}])),
        ("joint-name-repeated", j({"x": X}, [{"name": "a", "formula": "x"}, {"name": "a", "formula": "x"}])),
        ("joint-name-of-quantity", j({"x": X}, [{"name": "x", "formula": "x"}])),
        ("joint-unused", j({"x": X, "y": X}, [{"name": "a", "formula": "x"}])),
        ("joint-sensitivity", j({"x": dict(X, sensitivity="2")}, [{"name": "a", "formula": "x"}])),
        ("joint-no-measurand", j({"x": X}, [])),
        ("joint-syntax", j({"x": X}, [{"name": "a", "formula": "x+"}])),
        ("joint-doubling", j({"x": X}, [{"name": "m0", "formula": "x"}] + [{"name": f"m{i}", "formula": f"m{i - 1}+m{i - 1}"} for i in range(1, 20)])),
    ]


def ops_cases():
    rng = random.Random(f"{SEED}-ops")
    rows = []
    for i in range(150):
        src = source(rng, new_only=True)["uncertainty"]
        if src["kind"] == "typeA":
            continue
        rows.append((f"typeB-{i:04d}", {"op": "uncertainty.typeB", "input": src}))
    for i in range(50):
        n = rng.choice([2, 3, 5, 10])
        obs = [str(rng.randrange(1000, 1100) / 100) for _ in range(n)]
        rows.append((f"typeA-averaged-{i:04d}", {"op": "uncertainty.typeA", "input": {"observations": obs, "averagedReadings": rng.choice([1, 2, 3, n, 7])}}))
    return rows + [(name, req) for name, req in refusals()]


def write(name, rows, sides=None):
    with open(HERE / "cases" / f"{name}.jsonl", "w") as f, open(HERE / "expected" / f"{name}.jsonl", "w") as g:
        for case_id, line, out in rows:
            f.write(line + "\n")
            g.write(json.dumps(dict({"id": case_id}, **out), separators=(",", ":")) + "\n")
    if sides is not None:
        with open(HERE / "expected" / f"{name}-second-order-stability.jsonl", "w") as h:
            for case_id, side in sides.items():
                h.write(json.dumps(dict({"id": case_id}, **side), separators=(",", ":")) + "\n")
    ok = sum(1 for _, _, o in rows if o["ok"])
    print(f"{name}: {len(rows)} cases, {ok} ok, {len(rows) - ok} refused")


def main():
    t0 = time.time()
    with multiprocessing.Pool(worker_count()) as pool:
        models = pool.map(model_case, range(600), chunksize=8)
        joints = pool.map(joint_case, range(300), chunksize=8)
        joint_coverages = pool.map(joint_coverage_case, range(60), chunksize=4)
    rows = [(f"src-{i:05d}", line, out) for i, (line, out, side) in enumerate(models)]
    sides = {f"src-{i:05d}": side for i, (line, out, side) in enumerate(models) if side}
    with_figures = {cid for cid, _, o in rows if o["ok"] and "secondOrder" in o["result"]}
    if with_figures != set(sides):
        raise RuntimeError("second-order figures and stability rows differ")
    write("sources", rows, sides)
    ops = []
    for case_id, request in ops_cases():
        line = wire.dumps_request(request)
        ops.append((case_id, line, wire.handle_text(line)))
    write("sources-ops", ops)
    joint_rows = [(f"joint-{i:05d}", line, out) for i, (line, out) in enumerate(joints)]
    for case_id, request in published_joint():
        line = wire.dumps_request(request)
        joint_rows.append((case_id, line, wire.handle_text(line)))
    joint_rows += [(f"joint-coverage-{i:05d}", line, out) for i, (line, out) in enumerate(joint_coverages)]
    write("joint", joint_rows)
    print(f"{time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
