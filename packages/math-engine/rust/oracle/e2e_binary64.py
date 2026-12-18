"""Explains a second-order mismatch between the engine and the oracle.

    uv run --with mpmath --with sympy python oracle/e2e_binary64.py \
        <cases.jsonl> <expected.jsonl> <responses.jsonl> <line> [<line> ...]

The engine evaluates the second-order assessment (SPEC 6) in binary64 at the
binary64 numbers nearest to the estimates; the oracle evaluates it at 80 and
120 digits at the exact estimates. For each line given, this script sends the
oracle the same request with every estimate replaced by the exact value of the
double nearest to it (and the standard uncertainties likewise), so that the
oracle computes at the point the engine computes at. When the oracle's answer
there agrees with the engine's to the 6 digits, the difference is the rounding
of the inputs to binary64, which SPEC 6 accepts; when it does not, the rest is
the binary64 arithmetic of the assessment itself (or a defect), and the script
prints both so that the magnitudes can be compared.
"""

import json
import os
import sys
from decimal import ROUND_HALF_EVEN, Context, Decimal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import wire  # noqa: E402

SIX = Context(prec=6, rounding=ROUND_HALF_EVEN)


def exact_double(text):
    return format(Decimal(float(Decimal(text))), "f") if Decimal(text) != 0 else "0"


def six(text):
    if text is None:
        return None
    d = SIX.plus(Decimal(text)).normalize()
    return str(d)


def main():
    cases_path, expected_path, responses_path = sys.argv[1:4]
    lines = [int(x) for x in sys.argv[4:]]
    cases = open(cases_path).read().splitlines()
    expected = open(expected_path).read().splitlines()
    responses = open(responses_path).read().splitlines()
    for number in lines:
        request = json.loads(cases[number - 1])
        oracle = json.loads(expected[number - 1])
        engine = json.loads(responses[number - 1])
        budget = {line["symbol"]: line for line in engine["result"]["budget"]}
        for symbol, quantity in request["input"]["quantities"].items():
            quantity["estimate"] = exact_double(budget[symbol]["estimate"])
        line = json.dumps(request)
        answer = wire.handle_line(line) if hasattr(wire, "handle_line") else None
        if answer is None:
            import io
            import subprocess

            here = os.path.dirname(os.path.abspath(__file__))
            out = subprocess.run(
                [sys.executable, os.path.join(here, "oracle.py")],
                input=line + "\n",
                capture_output=True,
                text=True,
                check=True,
            ).stdout
            answer = json.loads(out.splitlines()[0])
        at_doubles = (answer.get("result") or {}).get("secondOrder")
        engine_second = engine["result"].get("secondOrder")
        exact_second = oracle["result"].get("secondOrder")
        print(f"line {number} {oracle.get('id')}")
        for key in ["estimateShift", "variance", "standardUncertainty", "relativeIncrease"]:
            e = (engine_second or {}).get(key)
            x = (exact_second or {}).get(key)
            d = (at_doubles or {}).get(key)
            verdict = "inputs" if e == six(d) else ("same" if e == six(x) else "arith")
            print(f"  {key:20} engine {e!s:22} oracle@exact {six(x)!s:22} oracle@doubles {six(d)!s:22} {verdict}")


if __name__ == "__main__":
    main()
