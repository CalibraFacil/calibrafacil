"""The reference columns of the dossier's three-decimal table of coverage
factors (the table apps/site parses), computed without the engine.

    uv run --with mpmath python3 validation/math-engine/v1.2.0/g2-reference.py          # print the rows
    uv run --with mpmath python3 validation/math-engine/v1.2.0/g2-reference.py --check  # compare with dossier.tex

k is the two-sided Student's t quantile: P(|T| > k) = 1 - p at nu degrees of
freedom, with p = 0.95, 0.9545 and 0.99 exactly. mpmath at 60 digits: the
closed forms tan(pi p / 2) at nu = 1 and p sqrt(2 / (1 - p^2)) at nu = 2;
otherwise bisection (260 steps on [0, 1000]) of the regularized incomplete
beta function I_x(nu/2, 1/2) with x = nu / (nu + k^2), which is the two-sided
tail; sqrt(2) erfinv(p) at nu = infinity. Each value is rounded half to even
to three decimals and written with a decimal comma, as the dossier prints it.
"""

import pathlib
import re
import sys
from decimal import ROUND_HALF_EVEN, Decimal

import mpmath as mp

mp.mp.dps = 60
P = ["0.95", "0.9545", "0.99"]


def coverage_factor(p, nu):
    p = mp.mpf(p)
    if nu is None:
        return mp.sqrt(2) * mp.erfinv(p)
    if nu == 1:
        return mp.tan(mp.pi * p / 2)
    if nu == 2:
        return p * mp.sqrt(2 / (1 - p * p))
    nu = mp.mpf(nu)
    tail = 1 - p
    lo, hi = mp.mpf(0), mp.mpf(1000)
    for _ in range(260):
        mid = (lo + hi) / 2
        if mp.betainc(nu / 2, mp.mpf(1) / 2, 0, nu / (nu + mid * mid), regularized=True) > tail:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def three(value):
    return str(Decimal(mp.nstr(value, 40)).quantize(Decimal("0.001"), rounding=ROUND_HALF_EVEN)).replace(".", ",")


def main():
    tex = (pathlib.Path(__file__).parent / "dossier.tex").read_text()
    rows = re.findall(r"^\s*(\d+|\\\(\\infty\\\))\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*\\\\", tex, re.M)
    if not rows:
        raise SystemExit("no rows of the three-decimal table in dossier.tex")
    failures = 0
    for row in rows:
        nu = None if row[0].startswith("\\(") else int(row[0])
        mine = [three(coverage_factor(p, nu)) for p in P]
        printed = [row[1], row[3], row[5]]
        line = f"{'inf' if nu is None else nu}: " + " ".join(mine)
        if "--check" in sys.argv and mine != printed:
            failures += 1
            line += f"   dossier: {' '.join(printed)}"
        print(line)
    if failures:
        raise SystemExit(f"{failures} rows differ from the dossier's reference columns")
    if "--check" in sys.argv:
        print(f"{len(rows)} rows: the reference columns of dossier.tex are these values")


if __name__ == "__main__":
    main()
