"""Compares the engine's responses with the oracle's expected results.

    python3 oracle/e2e_compare.py <expected.jsonl> <responses.jsonl> [--json out.json]

Each line of the responses answers the line of the same number of the cases
(the engine's driver writes one response per request, in order). A response is
compared with the expected line as follows:

- a success with a success: the result body member by member, every number as
  text, digit for digit; the engine's `diagnostics`, `inputFingerprint`,
  `resultFingerprint` and `build` are not in the oracle's body and are left
  out, at the result and at each measurand of a joint evaluation (whose
  fingerprints contract 1.4 adds). `secondOrder` is compared through its bounds (SPEC 6): each figure the
  engine wrote is compared with the oracle's exact figure (`exact30` of the
  side file `expected/*second-order-stability.jsonl`; u2^2 as its
  `combinedVariance` plus its `varianceIncrement`) rounded to the power of ten
  the engine wrote it to (`--quanta <file>`, written by the engine's test
  entry `BOUNDS_WRITE`, never guessed from the text) and then to 6 significant
  digits, half to even: equal is a match; within one quantum is counted as a
  one-quantum difference (the engine writes `0` for a figure no larger than
  its bound, and the exact figure may round the other way). The engine's
  refusal (`DIAG_SECOND_ORDER_UNAVAILABLE` with `precision` or `overflow`, no
  `secondOrder`) where the oracle makes the assessment is counted as a
  refusal; the oracle's `binary64Stable` is shown beside it, for information;
- the engine's `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION` with the oracle's
  `dominantNonNormalContribution` (an oracle-only member of the expected
  result): both absent, or the same parameters, digit for digit, with one
  exception counted apart: for a U-shaped contribution the engine may leave
  out the two convolution figures (`convolutionCoverageFactor` and
  `distributionFactorCoverage`) when their own work limit is spent (SPEC 5:
  the rest far below the contribution), every other parameter equal; such a
  case is listed as withheld (`convolutionWithheld` of the JSON report), not
  matched by a guess;
- an error with an error: the code, the path when the oracle gives one, and
  the parameters, every one;
- anything else is a mismatch.

The output is one line per file with the counts, then every mismatch grouped by
a signature (what differs and where), with up to three examples each. The exit
status is 1 when any case differs or the two files have different lengths.
"""

import json
import sys
from collections import OrderedDict, defaultdict
from decimal import ROUND_HALF_EVEN, Context, Decimal

ENGINE_ONLY = {"diagnostics", "inputFingerprint", "resultFingerprint", "build"}
SIX = Context(prec=6, rounding=ROUND_HALF_EVEN)


def text_of(d):
    """SPEC 2.3 text of a Decimal: integers of up to 34 digits in full."""
    d = d.normalize()
    if d == 0:
        return "0"
    sign, digits, exponent = d.as_tuple()
    if exponent > 0 and len(digits) + exponent <= 34:
        d = d.quantize(Decimal(1), context=Context(prec=100))
    return str(d)


def six(text):
    return text_of(SIX.plus(Decimal(text)))


def figure_truth(exact, key):
    if key == "variance" and exact.get("combinedVariance") is not None and exact.get("varianceIncrement") is not None:
        return Decimal(exact["combinedVariance"]) + Decimal(exact["varianceIncrement"])
    value = exact.get(key)
    return None if value is None else Decimal(value)


def compare_second_order(engine, oracle, out, where, context):
    """The four figures through the engine's quanta (see the module text)."""
    exact = context.get("exact") or {}
    quanta = context.get("quanta")
    for key in sorted(set(engine) | set(oracle)):
        a = engine.get(key, "<absent>")
        b = oracle.get(key, "<absent>")
        if a is None or b is None or a == "<absent>" or b == "<absent>":
            if a != b:
                out.append((f"{where}.{key}", "secondOrder-null", a, b))
            continue
        truth = figure_truth(exact, key)
        if truth is None or quanta is None or key not in quanta:
            out.append((f"{where}.{key}", "secondOrder-no-reference", a, b))
            continue
        quantum = quanta[key]
        if quantum is None:
            expected = six(text_of(truth))
            slack = None
        else:
            step = Decimal(1).scaleb(quantum)
            rounded = truth.quantize(step, rounding=ROUND_HALF_EVEN, context=Context(prec=400))
            expected = six(text_of(rounded))
            slack = step
        if a == expected:
            continue
        if slack is not None and abs(Decimal(a) - Decimal(expected)) <= slack:
            context.setdefault("one_quantum", []).append(key)
            continue
        out.append((f"{where}.{key}", "secondOrder-digits", a, f"{expected} (exact {truth}, quantum 1e{quantum})"))


def is_result_level(where):
    """A result, or one measurand's of a joint evaluation (which carries its
    own diagnostics)."""
    import re

    return where == "result" or re.fullmatch(r"result\.measurands\[\d+\]", where) is not None


CONVOLUTION_FIGURES = ("convolutionCoverageFactor", "distributionFactorCoverage")


def dominant_of(engine_result, expected_result, where, found, withheld):
    """The engine's DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION against the oracle's
    `dominantNonNormalContribution`, popped from the expected result; a
    U-shaped contribution whose two convolution figures the engine left out,
    every other parameter equal, is appended to `withheld`."""
    dominant = expected_result.pop("dominantNonNormalContribution", None)
    engine_dominant = next(
        (d.get("params") for d in engine_result.get("diagnostics", []) if d.get("code") == "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION"),
        None,
    )
    if (
        dominant is not None
        and engine_dominant is not None
        and dominant.get("distribution") == "uShaped"
        and all(key in dominant for key in CONVOLUTION_FIGURES)
        and not any(key in engine_dominant for key in CONVOLUTION_FIGURES)
        and {k: v for k, v in dominant.items() if k not in CONVOLUTION_FIGURES} == engine_dominant
    ):
        withheld.append(where)
        return
    if dominant != engine_dominant:
        found.append((f"{where}.diagnostics.DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION", "differs", json.dumps(engine_dominant), json.dumps(dominant)))


def compare(engine, oracle, out, where, context):
    if isinstance(oracle, dict) and isinstance(engine, dict):
        keys = list(oracle.keys())
        for key in engine:
            if key not in oracle and not (is_result_level(where) and key in ENGINE_ONLY):
                keys.append(key)
        for key in keys:
            path = f"{where}.{key}"
            if key not in engine:
                out.append((path, "missing-in-engine", None, oracle[key]))
            elif key not in oracle:
                out.append((path, "extra-in-engine", engine[key], None))
            elif key == "secondOrder" and isinstance(oracle[key], dict) and isinstance(engine[key], dict):
                compare_second_order(engine[key], oracle[key], out, path, context)
            else:
                compare(engine[key], oracle[key], out, path, context)
        return
    if isinstance(oracle, list) and isinstance(engine, list):
        if len(oracle) != len(engine):
            out.append((where, "length", len(engine), len(oracle)))
            return
        for index, (a, b) in enumerate(zip(engine, oracle)):
            compare(a, b, out, f"{where}[{index}]", context)
        return
    if engine != oracle:
        out.append((where, "value", engine, oracle))


def compare_error(engine, oracle, out, where):
    if engine.get("code") != oracle.get("code"):
        out.append((f"{where}.code", "error-code", engine.get("code"), oracle.get("code")))
        return
    if "path" in oracle and engine.get("path") != oracle["path"]:
        out.append((f"{where}.path", "error-path", engine.get("path"), oracle["path"]))
    if dict(engine.get("params", {})) != dict(oracle.get("params", {})):
        out.append((f"{where}.params", "error-params", engine.get("params"), oracle.get("params")))


def strip_step_messages(result):
    for step in result.get("steps", []) or []:
        error = step.get("error")
        if isinstance(error, dict):
            error.pop("message", None)


def normalize_path(path):
    import re

    path = re.sub(r"\[\d+\]", "[i]", path)
    path = re.sub(r"(quantities|values|terms)\.[A-Za-z_][A-Za-z0-9_]*", r"\1.X", path)
    return path


def main():
    expected_path, responses_path = sys.argv[1], sys.argv[2]
    json_out = None
    if "--json" in sys.argv:
        json_out = sys.argv[sys.argv.index("--json") + 1]
    expected = [json.loads(line, object_pairs_hook=OrderedDict) for line in open(expected_path) if line.strip()]
    responses = [json.loads(line, object_pairs_hook=OrderedDict) for line in open(responses_path)]
    import os

    name = os.path.basename(expected_path)
    side = os.path.join(os.path.dirname(expected_path), {"generated.jsonl": "second-order-stability.jsonl", "published.jsonl": "published-second-order-stability.jsonl", "sources.jsonl": "sources-second-order-stability.jsonl"}.get(name, "-"))
    stability = {}
    if os.path.exists(side):
        for line in open(side):
            if line.strip():
                row = json.loads(line)
                stability[row["id"]] = row
    quanta_rows = {}
    if "--quanta" in sys.argv:
        for line in open(sys.argv[sys.argv.index("--quanta") + 1]):
            if line.strip():
                row = json.loads(line)
                quanta_rows[row["id"]] = row["quanta"]
    one_quantum = []
    refusals = []
    convolution_withheld = []
    if len(expected) != len(responses):
        print(f"{expected_path}: {len(expected)} expected lines, {len(responses)} responses")
    groups = defaultdict(list)
    matched = 0
    for index, (oracle, engine) in enumerate(zip(expected, responses)):
        found = []
        case_id = oracle.get("id", str(index))
        context = {}
        if oracle.get("ok") and engine.get("ok"):
            result = dict(engine["result"])
            strip_step_messages(result)
            side_row = stability.get(case_id) or {}
            context = {"exact": side_row.get("exact30"), "quanta": quanta_rows.get(case_id)}
            expected_result = dict(oracle["result"])
            withheld_here = []
            dominant_of(result, expected_result, "result", found, withheld_here)
            if isinstance(expected_result.get("measurands"), list) and isinstance(result.get("measurands"), list):
                expected_result["measurands"] = [dict(m) for m in expected_result["measurands"]]
                for position, (engine_m, expected_m) in enumerate(zip(result["measurands"], expected_result["measurands"])):
                    dominant_of(engine_m, expected_m, f"result.measurands[{position}]", found, withheld_here)
            convolution_withheld += [case_id if where == "result" else f"{case_id} {where}" for where in withheld_here]
            compare(result, expected_result, found, "result", context)
        elif not oracle.get("ok") and not engine.get("ok"):
            compare_error(engine["error"], oracle["error"], found, "error")
        elif oracle.get("ok"):
            error = engine.get("error", {})
            found.append(("response", "engine-refused", f"{error.get('code')} at {error.get('path')} {json.dumps(error.get('params'))}", "ok"))
        else:
            error = oracle.get("error", {})
            found.append(("response", "engine-accepted", "ok", f"{error.get('code')} at {error.get('path')} {json.dumps(error.get('params'))}"))
        if oracle.get("ok") and engine.get("ok"):
            reasons = [d["params"].get("reason") for d in engine["result"].get("diagnostics", []) if d["code"] == "DIAG_SECOND_ORDER_UNAVAILABLE"]
            second = [f for f in found if f[0].startswith("result.secondOrder")]
            if second and set(reasons) & {"precision", "overflow"} and all(f[0] == "result.secondOrder" and f[1] == "missing-in-engine" for f in second):
                found = [f for f in found if not f[0].startswith("result.secondOrder")]
                refusals.append((case_id, reasons, (stability.get(case_id) or {}).get("binary64Stable")))
            if context.get("one_quantum"):
                one_quantum.append((case_id, context["one_quantum"]))
        if not found:
            matched += 1
            continue
        kinds = tuple(sorted({(normalize_path(where), kind) for where, kind, _, _ in found}))
        if found[0][1] in ("engine-refused", "error-code"):
            kinds = kinds + (str(found[0][2]).split(" ")[0],)
        groups[kinds].append((index, case_id, found))
    total = len(expected)
    print(f"{expected_path.split('/')[-1]}: {total} cases, {matched} match, {total - matched} differ")
    if stability:
        print(f"  second order: {len(refusals)} precision/overflow refusals: " + ", ".join(f"{c} ({'/'.join(r)}, oracle binary64Stable {s})" for c, r, s in refusals))
        print(f"  second order: {len(one_quantum)} assessments with a figure one quantum away: " + ", ".join(f"{c} {'/'.join(k)}" for c, k in one_quantum))
    if convolution_withheld:
        print(f"  dominant contribution: {len(convolution_withheld)} U-shaped convolution figures withheld for work")
    for signature, cases in sorted(groups.items(), key=lambda item: -len(item[1])):
        print(f"  {len(cases)} x {signature}")
        for index, case_id, found in cases[:3]:
            for where, kind, a, b in found[:4]:
                print(f"      line {index + 1} {case_id} {where}: engine {json.dumps(a)[:160]} | oracle {json.dumps(b)[:160]}")
    if json_out:
        with open(json_out, "w") as handle:
            json.dump(
                {
                    "file": expected_path,
                    "cases": total,
                    "matched": matched,
                    "secondOrderWithheld": [case_id for case_id, _, _ in refusals],
                    "convolutionWithheld": convolution_withheld,
                    "groups": [
                        {"signature": list(map(str, signature)), "cases": [[index + 1, case_id, found] for index, case_id, found in cases]}
                        for signature, cases in groups.items()
                    ],
                },
                handle,
                indent=1,
                default=str,
            )
    # A difference fails the run, so that e2e_run.sh (and the CI job that
    # calls it) stops on it instead of printing it and passing.
    if matched != total or len(expected) != len(responses):
        sys.exit(1)


if __name__ == "__main__":
    main()
