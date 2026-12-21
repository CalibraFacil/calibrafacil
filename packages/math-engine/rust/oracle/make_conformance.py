"""Conformance data that other projects published, as oracle cases.

    uv run --with mpmath --with sympy --with python-flint python oracle/make_conformance.py <boost-test-dir> <intel-readtest.in>

- **Boost.Math** `test/erf_inv_data.ipp`, `erfc_inv_data.ipp` and
  `erfc_inv_big_data.ipp` (Boost Software License 1.0, `conformance/LICENSE-boost.txt`):
  400 arguments of the inverse error functions with their values to about 40
  digits. Each becomes a `statistics.normalQuantile` request at
  `p = (1 + x)/2` (erf⁻¹) or `p = z/2` (erfc⁻¹), whose quantile is
  `√2·erf⁻¹(x)` or `−√2·erfc⁻¹(z)`. The expected answer is decided
  rigorously by Arb (`arb_reference.py`, FLINT's ball arithmetic): the
  candidate is Boost's value rounded to 34 digits, and it is accepted when
  the Arb enclosures of the tail at its two rounding boundaries lie on
  either side of the exact probability, as the engine itself decides a
  quantile; otherwise its neighbours, up to two units of the 34th digit
  away, are tried, and a case none of them brackets stops this script (Boost
  would then be wrong by more than its digits). The Python oracle is not
  used for these: its normal quantile at p ≈ 10⁻⁴³¹³ takes more than ten
  minutes a case.
- **Intel Decimal Floating-Point Math Library 2.0 Update 2**
  `TESTS/readtest.in` (BSD-3-Clause, `conformance/LICENSE-intel.txt`): the
  BID128 arguments of `exp`, `log`, `log10`, `sqrt`, `pow`, `sin`, `cos`,
  `tan`, `asin`, `acos`, `atan` in rounding mode 0, inside the engine's
  range, as `formula.evaluate` requests. Intel's own results are not
  correctly rounded by design (its lines carry their ulp errors), so only the
  arguments are used; the expected answers are the oracle's.

The General Decimal Arithmetic test cases (`decTest`) carry an IBM and Mike
Cowlishaw copyright with no named licence: they are not copied here but
fetched, verified by digest and run by `conformance/dectest.sh` in the
weekly workflow.

Writes `cases/conformance/{boost-erf-inv,intel-bid128}.jsonl`, the matching
`expected/conformance/*.jsonl`, and `expected/conformance/boost-erf-inv-check.json`
(per Boost file: how many cases, and how many of Boost's values round to
the decided quantile itself rather than to a neighbour).
"""

import json
import re
import sys
from decimal import ROUND_HALF_EVEN, Context, Decimal
from fractions import Fraction
from pathlib import Path

import arb_reference as arb
import wire

HERE = Path(__file__).resolve().parent
WIDE = Context(prec=500, Emax=999999, Emin=-999999)
BOOST_FILES = (("erf_inv_data.ipp", "erf"), ("erfc_inv_data.ipp", "erfc"), ("erfc_inv_big_data.ipp", "erfc"))
INTEL_FORMULAS = {
    "exp": "exp(a)",
    "log": "log(a)",
    "log10": "log10(a)",
    "sqrt": "sqrt(a)",
    "sin": "sin(a)",
    "cos": "cos(a)",
    "tan": "tan(a)",
    "asin": "asin(a)",
    "acos": "acos(a)",
    "atan": "atan(a)",
    "pow": "a^b",
}


def boost_rows(path):
    text = path.read_text()
    for match in re.finditer(r"\{\{\s*SC_\(([^)]*)\),\s*SC_\(([^)]*)\)", text):
        yield match.group(1), match.group(2)


def boost_cases(directory):
    cases = []
    for name, kind in BOOST_FILES:
        for index, (argument, value) in enumerate(boost_rows(Path(directory) / name)):
            x = Decimal(argument)
            p = WIDE.divide(1 + x, 2) if kind == "erf" else WIDE.divide(x, 2)
            if not 0 < p < 1:
                continue
            digits = len(value.split("e")[0].replace("-", "").replace(".", "").lstrip("0"))
            sign = 1 if kind == "erf" else -1
            cases.append((f"boost-{name.split('.')[0]}-{index:03d}", str(p.normalize(WIDE)), sign, value, digits))
    return cases


def bid128(text):
    v = int(text, 16)
    sign = v >> 127
    if (v >> 122) & 0x1F in (0x1E, 0x1F):
        return None
    if (v >> 125) & 3 == 3:
        exponent = (v >> 111) & 0x3FFF
        coefficient = (1 << 113) | (v & ((1 << 111) - 1))
    else:
        exponent = (v >> 113) & 0x3FFF
        coefficient = v & ((1 << 113) - 1)
    if coefficient >= 10**34:
        coefficient = 0
    return Decimal((sign, tuple(int(d) for d in str(coefficient)), exponent - 6176))


def intel_cases(path):
    cases, seen = [], set()
    for line in open(path, encoding="latin-1"):
        match = re.match(r"^bid128_(\w+)\s+(\d+)\s+((?:\[[0-9a-fA-F]+\]\s*)+)", line)
        if not match or match.group(1) not in INTEL_FORMULAS or match.group(2) != "0":
            continue
        hexes = re.findall(r"\[([0-9a-fA-F]+)\]", match.group(3))
        count = 2 if match.group(1) == "pow" else 1
        arguments = [bid128(h) for h in hexes[:count]]
        if len(arguments) < count or any(a is None for a in arguments):
            continue
        if any(a != 0 and abs(a.adjusted()) > 4800 for a in arguments):
            continue
        key = (match.group(1), tuple(arguments))
        if key in seen:
            continue
        seen.add(key)
        cases.append((f"intel-{match.group(1)}-{len(cases):03d}", match.group(1), [str(a) for a in arguments]))
    return cases


def write(name, rows):
    (HERE / "cases" / "conformance").mkdir(parents=True, exist_ok=True)
    (HERE / "expected" / "conformance").mkdir(parents=True, exist_ok=True)
    with open(HERE / "cases" / "conformance" / f"{name}.jsonl", "w") as f, open(HERE / "expected" / "conformance" / f"{name}.jsonl", "w") as g:
        for case_id, line, out in rows:
            f.write(line + "\n")
            g.write(json.dumps(dict({"id": case_id}, **out), separators=(",", ":")) + "\n")


RN34 = Context(prec=34, rounding=ROUND_HALF_EVEN, Emax=999999, Emin=-999999)


def decided_quantile(p, sign, value):
    """The RN34 quantile at `p`, decided by Arb around Boost's value (module
    documentation), as text, and how far (in units of the 34th digit) from
    Boost's own rounding it was; None when no candidate is bracketed."""
    p = Fraction(Decimal(p))
    alpha, negative = (p, True) if p < Fraction(1, 2) else (1 - p, False)
    if alpha <= 0:
        return None
    wide = Context(prec=80, Emax=999999, Emin=-999999)
    boost = RN34.plus(wide.multiply(Decimal(value), wide.sqrt(Decimal(2))))
    _, coefficient, exponent = arb.rn34(abs(Fraction(boost)))
    for move in (0, 1, -1, 2, -2):
        candidate = coefficient + move
        if arb.bracket(lambda t: arb.upper_tail(t, None), alpha, candidate, exponent):
            return arb.text(-1 if negative else 1, candidate, exponent), move
    return None


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    boost_dir, readtest = sys.argv[1], sys.argv[2]
    rows, check, problems = [], {}, []
    for case_id, p, sign, value, digits in boost_cases(boost_dir):
        line = json.dumps({"op": "statistics.normalQuantile", "input": {"cumulativeProbability": p}}, separators=(",", ":"))
        decided = decided_quantile(p, sign, value)
        source = case_id.rsplit("-", 1)[0]
        tally = check.setdefault(source, {"cases": 0, "boostRoundsToIt": 0, "boostOneOrTwoAway": 0})
        tally["cases"] += 1
        if decided is None:
            problems.append(case_id)
            continue
        text, move = decided
        tally["boostRoundsToIt" if move == 0 else "boostOneOrTwoAway"] += 1
        rows.append((case_id, line, {"ok": True, "result": {"quantile": text}}))
    if problems:
        raise SystemExit(f"Arb brackets no candidate near Boost's value: {problems[:5]}")
    write("boost-erf-inv", rows)
    with open(HERE / "expected" / "conformance" / "boost-erf-inv-check.json", "w") as f:
        json.dump(check, f, indent=1)
        f.write("\n")
    rows = []
    for case_id, function, arguments in intel_cases(readtest):
        values = dict(zip("ab", arguments))
        line = wire.dumps_request(wire.formula_request(INTEL_FORMULAS[function], values))
        rows.append((case_id, line, wire.handle_text(line)))
    write("intel-bid128", rows)
    ok = sum(1 for _, _, out in rows if out["ok"])
    print(f"Boost: {sum(t['cases'] for t in check.values())} quantiles decided by Arb: {check}")
    print(f"Intel: {len(rows)} arguments, {ok} answered, {len(rows) - ok} refused by the oracle")


if __name__ == "__main__":
    main()
