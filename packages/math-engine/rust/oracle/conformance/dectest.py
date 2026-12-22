"""The General Decimal Arithmetic test cases (decTest 2.62) against the engine.

    python3 oracle/conformance/dectest.py <unzipped dectest dir> <native driver>

The files are not in the repository (their notice names a copyright and no
licence; README.md), so `dectest.sh` fetches them and checks their digest
first. Two runs:

1. **Direct**: every case at `precision: 34` and `rounding: half_even` of
   add, subtract, multiply, divide, fma, exp, ln, log10, power and tosci
   (to-scientific-string, as the identity formula: RN34 of the input), with
   finite operands and result and no overflow, underflow, subnormal or
   invalid flag, as a `formula.evaluate` request; the engine's value must be
   the case's result (as a decimal; the engine writes its own text, SPEC
   2.3). An operand beyond the engine's input range is refused as
   `ERR_INVALID_NUMBER` (PROTOCOL 1), which is counted, not failed.
2. **Retargeted**: every finite positive operand of exp, ln, log10 and
   squareroot, at any precision, with the reference recomputed by Python's
   `decimal` at 34 digits, half even (correctly rounded by its
   specification).

Exit status 1 on any difference, or any refusal other than an operand out
of range.
"""

import json
import os
import re
import subprocess
import sys
from collections import Counter
from decimal import ROUND_HALF_EVEN, Context, Decimal, InvalidOperation

DIRECT = {
    "exp": "exp(a)",
    "ln": "log(a)",
    "log10": "log10(a)",
    "power": "a^b",
    "divide": "a/b",
    "multiply": "a*b",
    "add": "a+b",
    "subtract": "a-b",
    "fma": "a*b+c",
    "tosci": "a",
}
RN34 = Context(prec=34, rounding=ROUND_HALF_EVEN, Emax=999999, Emin=-999999)
RETARGET = {
    "exp": ("exp(a)", RN34.exp),
    "ln": ("log(a)", RN34.ln),
    "log10": ("log10(a)", RN34.log10),
    "squareroot": ("sqrt(a)", RN34.sqrt),
}
REFUSED_FLAGS = {"overflow", "underflow", "subnormal", "invalid_operation", "division_by_zero", "division_impossible", "division_undefined", "conversion_syntax"}


def parse(path):
    context = {"precision": None, "rounding": None}
    for line in open(path, encoding="latin-1"):
        text = "" if line.lstrip().startswith("--") else line.split("--")[0].strip()
        if not text:
            continue
        directive = re.match(r"^(\w+):\s*(\S+)", text)
        if directive and "->" not in text:
            context[directive.group(1).lower()] = directive.group(2).lower()
            continue
        if "->" not in text:
            continue
        left, right = text.split("->", 1)
        tokens = re.findall(r"'[^']*'|\"[^\"]*\"|\S+", left)
        result = re.findall(r"'[^']*'|\"[^\"]*\"|\S+", right)
        strip = lambda t: t[1:-1] if t[:1] in "'\"" else t
        yield {
            "id": tokens[0],
            "op": tokens[1].lower(),
            "args": [strip(t) for t in tokens[2:]],
            "result": strip(result[0]) if result else "",
            "flags": {f.lower() for f in result[1:]},
            "precision": context["precision"],
            "rounding": context["rounding"],
        }


def finite(text):
    lowered = text.lower()
    if "nan" in lowered or "inf" in lowered or text.startswith("#"):
        return False
    try:
        return Decimal(text).is_finite()
    except InvalidOperation:
        return False


def run(driver, requests):
    out = subprocess.run([driver], input="\n".join(requests) + "\n", capture_output=True, text=True, check=True).stdout.splitlines()
    if len(out) != len(requests):
        raise SystemExit(f"{len(requests)} requests, {len(out)} responses")
    return [json.loads(line) for line in out]


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    directory, driver = sys.argv[1], sys.argv[2]
    files = sorted(f for f in os.listdir(directory) if f.endswith(".decTest"))
    direct = []
    for name in files:
        for case in parse(os.path.join(directory, name)):
            if case["op"] not in DIRECT or case["precision"] != "34" or case["rounding"] != "half_even":
                continue
            if not all(finite(x) for x in case["args"] + [case["result"]]) or case["flags"] & REFUSED_FLAGS:
                continue
            direct.append(case)
    requests = [json.dumps({"op": "formula.evaluate", "input": {"formula": DIRECT[c["op"]], "values": dict(zip("abc", c["args"]))}}) for c in direct]
    counts, failures = Counter(), []
    for case, response in zip(direct, run(driver, requests)):
        if not response.get("ok"):
            code = response["error"]["code"]
            counts[(case["op"], code)] += 1
            if code != "ERR_INVALID_NUMBER":
                failures.append((case["id"], case["args"], case["result"], code))
            continue
        if Decimal(response["result"]["value"]) == Decimal(case["result"]):
            counts[(case["op"], "agree")] += 1
        else:
            counts[(case["op"], "DIFFER")] += 1
            failures.append((case["id"], case["args"], case["result"], response["result"]["value"]))
    seen, retargeted = set(), []
    for name in ("exp.decTest", "ln.decTest", "log10.decTest", "squareroot.decTest", "dqBase.decTest"):
        for case in parse(os.path.join(directory, name)):
            if case["op"] not in RETARGET or not case["args"] or not finite(case["args"][0]):
                continue
            x = Decimal(case["args"][0])
            if x.is_zero() or (case["op"] != "exp" and x < 0) or (case["op"], case["args"][0]) in seen:
                continue
            seen.add((case["op"], case["args"][0]))
            try:
                reference = RETARGET[case["op"]][1](x)
            except ArithmeticError:
                continue
            if reference.is_finite() and not reference.is_zero() and abs(reference.adjusted()) <= 4800:
                retargeted.append((case["op"], case["args"][0], reference))
    requests = [json.dumps({"op": "formula.evaluate", "input": {"formula": RETARGET[o][0], "values": {"a": a}}}) for o, a, _ in retargeted]
    for (op, argument, reference), response in zip(retargeted, run(driver, requests)):
        key = f"{op} (retargeted)"
        if not response.get("ok"):
            code = response["error"]["code"]
            counts[(key, code)] += 1
            if code != "ERR_INVALID_NUMBER":
                failures.append((op, argument, str(reference), code))
            continue
        if Decimal(response["result"]["value"]) == reference:
            counts[(key, "agree")] += 1
        else:
            counts[(key, "DIFFER")] += 1
            failures.append((op, argument, str(reference), response["result"]["value"]))
    for key in sorted(counts):
        print(f"{key[0]}\t{key[1]}\t{counts[key]}")
    agree = sum(v for k, v in counts.items() if k[1] == "agree")
    refused = sum(v for k, v in counts.items() if k[1] == "ERR_INVALID_NUMBER")
    print(f"decTest: {len(direct)} direct and {len(retargeted)} retargeted cases: {agree} agree, {refused} operands beyond the input range, {len(failures)} failures")
    for failure in failures[:40]:
        print("FAILURE", failure)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
