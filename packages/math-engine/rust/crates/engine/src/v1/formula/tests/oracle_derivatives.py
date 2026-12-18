"""The oracle's value and sensitivities for each generated case.

    uv run --with mpmath --with sympy python oracle_derivatives.py ORACLE_DIR CASES OUT

Reads `{"id", "formula", "values": {name: decimal text}, "wanted": [name]}`
per line and writes `{"id", "ok": true, "value": "n/d", "derivatives":
{name: "n/d"}}` or `{"id", "ok": false, "code", "params"}`: exact fractions,
from `formula.py`'s parser and `evaluate_with_sensitivities` (the value
first, then each wanted quantity in name order).
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from decimal import Decimal
from fractions import Fraction


def setup(oracle_dir):
    sys.path.insert(0, oracle_dir)
    sys.setrecursionlimit(100000)


def frac(q):
    return f"{q.numerator}/{q.denominator}"


def run(line):
    import formula as F
    from rn34 import OracleError

    case = json.loads(line)
    env = {k: Fraction(Decimal(v)) for k, v in case["values"].items()}
    try:
        ast = F.parse(case["formula"])
        value, coefficients = F.evaluate_with_sensitivities(ast, env, sorted(set(case["wanted"])), {})
        derivatives = {name: frac(c) for name, c in coefficients.items()}
        return json.dumps({"id": case["id"], "ok": True, "value": frac(value), "derivatives": derivatives})
    except OracleError as error:
        params = {k: str(v) for k, v in error.params.items()}
        return json.dumps({"id": case["id"], "ok": False, "code": error.code, "params": params})
    except F.NeedExplicit as need:
        return json.dumps({"id": case["id"], "ok": False, "code": "ERR_NON_DIFFERENTIABLE_MODEL", "params": {"quantity": need.var}})


def main():
    oracle_dir, cases, out = sys.argv[1:4]
    with open(cases) as f:
        lines = [line for line in f if line.strip()]
    with ProcessPoolExecutor(initializer=setup, initargs=(oracle_dir,)) as pool:
        results = list(pool.map(run, lines, chunksize=16))
    with open(out, "w") as f:
        for r in results:
            f.write(r + "\n")


if __name__ == "__main__":
    main()
