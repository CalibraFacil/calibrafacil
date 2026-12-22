"""EURAMET cg-18 v4.0 C2.2 on example H1's data (option 1, buoyancy by
7.1.2-5e: the table H1.4/A's line is fitted to), straight line through zero,
with U(e) = s sᵀ + diag(u²(I)) (C2.2-3a, C2.2-3b): exact fractions, the full
matrix inverted, nothing shared with the engine. Prints the
reference figures; with the path of the engine's native program as its argument, also sends the
request and checks the engine's figures against them.

    python3 validation/math-engine/v1.4.0/h1_gls.py [<calibra-math-engine-module>]

The square roots are taken at 60 digits and rounded to 34 (none of these four lies near a rounding
boundary at that precision)."""

import json
import subprocess
import sys
from decimal import Decimal, ROUND_HALF_EVEN, localcontext
from fractions import Fraction as F

indication = ["0", "50.0004", "100.0006", "150.0009", "220.0014"]
error = ["0", "0.0004", "0.0007", "0.0010", "0.0013"]
u_indication = ["0.000118", "0.000124", "0.000134", "0.000149", "0.000175"]
u_reference = ["0", "0.000107", "0.000205", "0.000312", "0.000459"]

n = len(indication)
x = [F(v) for v in indication]
e = [F(v) for v in error]
s = [F(v) for v in u_reference]
ui = [F(v) for v in u_indication]
V = [[s[i] * s[j] + (ui[i] ** 2 if i == j else 0) for j in range(n)] for i in range(n)]


def inverse(m):
    size = len(m)
    a = [row[:] + [F(int(i == j)) for j in range(size)] for i, row in enumerate(m)]
    for k in range(size):
        pivot = next(r for r in range(k, size) if a[r][k] != 0)
        a[k], a[pivot] = a[pivot], a[k]
        p = a[k][k]
        a[k] = [v / p for v in a[k]]
        for i in range(size):
            if i != k and a[i][k] != 0:
                f = a[i][k]
                a[i] = [vi - f * vk for vi, vk in zip(a[i], a[k])]
    return [row[size:] for row in a]


P = inverse(V)
X = [[xi] for xi in x]  # through zero: one column
XtP = [[sum(X[i][k] * P[i][j] for i in range(n)) for j in range(n)] for k in range(1)]
N = [[sum(XtP[k][j] * X[j][l] for j in range(n)) for l in range(1)] for k in range(1)]
Ninv = inverse(N)
rhs = [sum(XtP[k][j] * e[j] for j in range(n)) for k in range(1)]
a1 = sum(Ninv[0][l] * rhs[l] for l in range(1))
residual = [e[i] - a1 * x[i] for i in range(n)]
chi2 = sum(residual[i] * P[i][j] * residual[j] for i in range(n) for j in range(n))


def rn34(value):
    with localcontext() as c:
        c.prec = 34
        c.rounding = ROUND_HALF_EVEN
        d = (Decimal(value.numerator) / Decimal(value.denominator)).normalize()
        if d == d.to_integral_value() and d.adjusted() < 34:
            d = d.quantize(Decimal(1))
        return str(d)


def root34(value):
    with localcontext() as c:
        c.prec = 60
        d = (Decimal(value.numerator) / Decimal(value.denominator)).sqrt()
    with localcontext() as c:
        c.prec = 34
        c.rounding = ROUND_HALF_EVEN
        return str((+d).normalize())


reference = {
    "a1": rn34(a1),
    "u(a1)": root34(Ninv[0][0]),
    "chi2": rn34(chi2),
    "u(Eappr) at 100 g": root34(F("100") ** 2 * Ninv[0][0]),
}
# The weighted fit H1.4/A makes (p_j = 1/u²(E_j), correlation left out).
w = [1 / (ui[i] ** 2 + s[i] ** 2) for i in range(1, n)]
wls = sum(w[i - 1] * x[i] * e[i] for i in range(1, n)) / sum(w[i - 1] * x[i] ** 2 for i in range(1, n))
reference["wls a1"] = rn34(wls)
reference["wls u(a1)"] = root34(1 / sum(w[i - 1] * x[i] ** 2 for i in range(1, n)))

points = []
for i in range(n):
    point = {"x": indication[i], "y": error[i], "standardUncertainty": u_indication[i]}
    if s[i] != 0:
        point["influences"] = {"reference": u_reference[i]}
    points.append(point)
request = {
    "op": "curve.fit",
    "input": {
        "model": {"kind": "polynomial", "degree": 1, "intercept": False},
        "points": points,
        "quantities": {"reference": {"estimate": "0", "uncertainty": {"kind": "standard", "standardUncertainty": "1"}}},
        "evaluateAt": ["100"],
        "parameterNames": ["a1"],
    },
}
print(json.dumps(reference, indent=1))
if len(sys.argv) > 1:
    out = subprocess.run([sys.argv[1]], input=(json.dumps(request) + "\n").encode(), capture_output=True).stdout
    result = json.loads(out)["result"]
    print(json.dumps({k: result[k] for k in ("parameters", "residualSumOfSquares", "predictions")}, indent=1))
    engine = result["parameters"][0]
    assert engine["value"] == reference["a1"], (engine, reference)
    assert engine["standardUncertainty"] == reference["u(a1)"]
    assert result["residualSumOfSquares"] == reference["chi2"]
    assert result["predictions"][0]["standardUncertainty"] == reference["u(Eappr) at 100 g"]
    print("the engine agrees with the exact fractions")
