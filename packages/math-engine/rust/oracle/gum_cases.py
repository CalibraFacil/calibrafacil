"""Turns the oracle's cases into the line format read by the tests of
crates/engine/src/v1/gum (tests/oracle.rs).

    uv run --with mpmath --with sympy python oracle/gum_cases.py OUT_DIR

writes OUT_DIR/published.txt, generated.txt, generated-sample.txt (the
edge cases and every 20th generated model), typeA.txt, typeB.txt and
welchSatterthwaite.txt. All but generated.txt are committed as
crates/engine/src/v1/gum/tables/. The uncertainty layer takes the sensitivities as
given, so each model case carries the oracle's own exact sensitivity
coefficients (formula.evaluate_with_sensitivities, as exact fractions).
Quantities are written in the UTF-16 order of their symbols, the order of
the budget. Every number is an exact fraction `n/d` (or an integer).

A case is a block of lines:

    case <file>:<id>
    op model | typeA | typeB | ws
    names <symbol> ...                               (model, ws: in index order)
    cover p <p> | cover k <k>                        (model)
    q <kind> <dof> <estimate> <sensitivity> <params>  (model; dof `-` = default, `inf`; estimate `-`)
    rel corr|cov <i> <j> <value>                      (model)
    obs <x1> ... <xn>                                 (typeA)
    src <kind> <params>                               (typeB)
    t <scaledUncertainty> <dof>                       (ws)
    r <i> <j> <value>                                 (ws)
    expect ok | expect error <CODE> [<param>=<value> ...]
    x <field> <text>                                  (expected result field)
    row <symbol> <variance> <u> <dof> <sensitivity> <contribution> <share>
    end

Source params: standard `u`; typeA `n x1 … xn`; normal `U k`; a bound is
`h a` or `l lower upper`; custom adds the divisor after the bound.

Cases outside the uncertainty layer (formula errors, request errors) are
counted and left out; the counts are printed.
"""

import json
import os
import sys
from decimal import Decimal
from fractions import Fraction

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import formula as F  # noqa: E402
import model  # noqa: E402
import wire  # noqa: E402

MINE = {
    "ERR_INVALID_COVARIANCE",
    "ERR_COVARIANCE_NOT_PSD",
}


def fr(x):
    q = x if isinstance(x, Fraction) else Fraction(Decimal(str(x)))
    if q.denominator == 1:
        return str(q.numerator)
    return f"{q.numerator}/{q.denominator}"


def read_lines(path):
    with open(path) as f:
        return [line for line in f.read().splitlines() if line.strip()]


def bound(src):
    if "halfWidth" in src:
        return ["h", fr(src["halfWidth"])]
    lim = src["limits"]
    return ["l", fr(lim["lower"]), fr(lim["upper"])]


def source_params(src):
    kind = src["kind"]
    if kind == "standard":
        return [fr(src["standardUncertainty"])]
    if kind == "typeA":
        obs = src["observations"]
        return [str(len(obs))] + [fr(o) for o in obs]
    if kind == "normal":
        return [fr(src["expandedUncertainty"]), fr(src["coverageFactor"])]
    out = bound(src)
    if kind == "custom":
        out.append(fr(src["divisor"]))
    return out


def dof_text(spec):
    if "degreesOfFreedom" not in spec:
        return "-"
    d = spec["degreesOfFreedom"]
    if isinstance(d, str) and not isinstance(d, wire.Num) and d == "Infinity":
        return "inf"
    return fr(d)


def sensitivities(inp):
    case = wire.read_model(inp)
    names = list(case["quantities"])
    qs = {nm: model.read_quantity(nm, case["quantities"][nm], "q") for nm in names}
    ast = F.parse(case["formula"])
    est = {nm: qs[nm].estimate for nm in names}
    explicit = {nm: qs[nm].sensitivity for nm in names if qs[nm].sensitivity is not None}
    _, coeff = F.evaluate_with_sensitivities(ast, est, names, explicit)
    return coeff


def expect_lines(exp):
    if exp["ok"]:
        return ["expect ok"]
    err = exp["error"]
    params = " ".join(f"{k}={v}" for k, v in sorted(err.get("params", {}).items()))
    return [f"expect error {err['code']} {params}".rstrip()]


def model_block(tag, req, exp, counts):
    inp = req["input"]
    if req.get("op") != "model.evaluate" or (not exp["ok"] and exp["error"]["code"] not in MINE):
        counts["outside"] += 1
        return None
    quantities = inp["quantities"]
    names = sorted(quantities, key=lambda s: s.encode("utf-16-be"))
    index = {nm: i for i, nm in enumerate(names)}
    try:
        coeff = sensitivities(inp)
    except Exception:
        if exp["ok"]:
            raise
        coeff = {nm: Fraction(1) for nm in names}
    out = [f"case {tag}", "op model", "names " + " ".join(names)]
    if "coverageProbability" in inp:
        out.append(f"cover p {fr(inp['coverageProbability'])}")
    else:
        out.append(f"cover k {fr(inp['coverageFactor'])}")
    for nm in names:
        spec = quantities[nm]
        src = spec["uncertainty"]
        est = fr(spec["estimate"]) if "estimate" in spec else "-"
        fields = ["q", src["kind"], dof_text(spec), est, fr(coeff[nm])] + source_params(src)
        out.append(" ".join(fields))
    for rel in inp.get("relationships", []):
        a, b = rel["between"]
        kind = "corr" if rel["kind"] == "correlation" else "cov"
        out.append(f"rel {kind} {index[a]} {index[b]} {fr(rel['value'])}")
    out.extend(expect_lines(exp))
    if exp["ok"]:
        r = exp["result"]
        out.append(f"x combinedVariance {r['combinedVariance']}")
        out.append(f"x combinedStandardUncertainty {r['combinedStandardUncertainty']}")
        out.append(f"x effectiveDegreesOfFreedom {r['effectiveDegreesOfFreedom']}")
        out.append(f"x coverageFactor {r['coverageFactor']}")
        out.append(f"x expandedUncertainty {r['expandedUncertainty']}")
        for row in r["budget"]:
            share = "null" if row["share"] is None else row["share"]
            out.append(
                " ".join(
                    [
                        "row",
                        row["symbol"],
                        row["variance"],
                        row["standardUncertainty"],
                        row["degreesOfFreedom"],
                        row["sensitivity"],
                        row["contribution"],
                        share,
                    ]
                )
            )
    out.append("end")
    counts["written"] += 1
    return out


def type_a_block(tag, req, exp, counts):
    out = [f"case {tag}", "op typeA", "obs " + " ".join(fr(o) for o in req["input"]["observations"])]
    out.extend(expect_lines(exp))
    if exp["ok"]:
        for k, v in exp["result"].items():
            out.append(f"x {k} {v}")
    out.append("end")
    counts["written"] += 1
    return out


def type_b_block(tag, req, exp, counts):
    src = req["input"]
    out = [f"case {tag}", "op typeB", " ".join(["src", src["kind"]] + source_params(src))]
    out.extend(expect_lines(exp))
    if exp["ok"]:
        for k, v in exp["result"].items():
            out.append(f"x {k} {v}")
    out.append("end")
    counts["written"] += 1
    return out


def ws_block(tag, req, exp, counts):
    if not exp["ok"] and exp["error"]["code"] not in MINE:
        counts["outside"] += 1
        return None
    inp = req["input"]
    terms = inp["terms"]
    names = list(terms)
    index = {nm: i for i, nm in enumerate(names)}
    out = [f"case {tag}", "op ws", "names " + " ".join(names)]
    for nm in names:
        t = terms[nm]
        out.append(f"t {fr(t['scaledUncertainty'])} {dof_text(t)}")
    for item in inp.get("correlations", []):
        a, b = item["between"]
        out.append(f"r {index[a]} {index[b]} {fr(item['value'])}")
    out.extend(expect_lines(exp))
    if exp["ok"]:
        for k, v in exp["result"].items():
            out.append(f"x {k} {v}")
    out.append("end")
    counts["written"] += 1
    return out


def convert(cases_path, expected_path, block, out_path, prefix):
    cases = read_lines(cases_path)
    expected = read_lines(expected_path)
    if len(cases) != len(expected):
        raise SystemExit(f"{cases_path}: {len(cases)} cases, {len(expected)} expected")
    counts = {"written": 0, "outside": 0, "unreadable": 0}
    lines = []
    for raw, exp_line in zip(cases, expected):
        exp = json.loads(exp_line)
        tag = f"{prefix}:{exp.get('id')}"
        try:
            req = wire.parse_json(raw)
            if not isinstance(req, dict) or not isinstance(req.get("input"), dict):
                raise ValueError("no input")
        except Exception:
            counts["unreadable"] += 1
            continue
        try:
            got = block(tag, req, exp, counts)
        except Exception:
            if exp["ok"]:
                raise
            counts["unreadable"] += 1
            continue
        if got:
            lines.extend(got)
    with open(out_path, "w") as f:
        f.write("\n".join(lines) + "\n")
    print(f"{out_path}: {counts}")
    return lines


def sample(lines, every):
    """The edge cases and every `every`-th generated case."""
    out, block, n = [], [], 0
    for line in lines:
        block.append(line)
        if line == "end":
            tag = block[0]
            if ":edge-" in tag or n % every == 0:
                out.extend(block)
            if ":edge-" not in tag:
                n += 1
            block = []
    return out


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    c = os.path.join(HERE, "cases")
    e = os.path.join(HERE, "expected")
    convert(f"{c}/published.jsonl", f"{e}/published.jsonl", model_block, f"{out}/published.txt", "published")
    generated = convert(f"{c}/generated.jsonl", f"{e}/generated.jsonl", model_block, f"{out}/generated.txt", "generated")
    with open(f"{out}/generated-sample.txt", "w") as f:
        f.write("\n".join(sample(generated, 20)) + "\n")
    s = "statistics"
    convert(f"{c}/{s}/typeA.jsonl", f"{e}/{s}/typeA.jsonl", type_a_block, f"{out}/typeA.txt", "typeA")
    convert(f"{c}/{s}/typeB.jsonl", f"{e}/{s}/typeB.jsonl", type_b_block, f"{out}/typeB.txt", "typeB")
    convert(
        f"{c}/{s}/welchSatterthwaite.jsonl",
        f"{e}/{s}/welchSatterthwaite.jsonl",
        ws_block,
        f"{out}/welchSatterthwaite.txt",
        "ws",
    )


if __name__ == "__main__":
    main()
