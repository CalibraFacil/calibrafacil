"""Constructed fits whose observations share influences, against GTC.

GTC's type_b.line_fit takes uncertain numbers y_i, fits them by ordinary
least squares and propagates every dependence between them through the
regression formulae. Where the shared part lies in the span of the model's
terms and the own parts are equal (Kruskal's condition: V·Φ in the span of
Φ), generalised least squares and ordinary least squares are the same
estimator, so the engine's parameters, their uncertainties and correlation
must agree with GTC's to binary64. (GTC's line_fit_wls weights by each y_i's
total uncertainty, shared part included, and so is another estimator where
the shared part differs between points.)

Case 1: a shared offset (a reference standard's error) on a line with an
intercept, the shared part dominating. Case 2: a shared relative error,
sensitivity proportional to x, with an intercept.

    cd ~/.cache/calibra-rust && uv run --with GTC python \
        <repo>/packages/math-engine/test/differential/gtc_fit.py <native driver>
"""

import json
import subprocess
import sys

from GTC import ureal, type_b, get_correlation, uncertainty, value

engine = sys.argv[1]
x = [1, 2, 3, 4, 5, 6]
y = ["3.2", "4.3", "7.6", "8.6", "11.7", "12.8"]
own = "0.01"
cases = {
    "offset": ("0.05", [1] * 6),
    "relative": ("0.002", x),
}
failures = 0
for name, (shared_u, sensitivity) in cases.items():
    shared = ureal(0, float(shared_u), label="ref")
    ys = [ureal(float(v), float(own)) + c * shared for v, c in zip(y, sensitivity)]
    fit = type_b.line_fit(x, ys)
    a, b = fit.a_b
    request = {
        "op": "curve.fit",
        "input": {
            "model": {"kind": "polynomial", "degree": 1},
            "points": [
                {"x": xi, "y": yi, "standardUncertainty": own, "influences": {"ref": str(c)}}
                for xi, yi, c in zip(x, y, sensitivity)
            ],
            "quantities": {"ref": {"estimate": "0", "uncertainty": {"kind": "standard", "standardUncertainty": shared_u}}},
        },
    }
    out = subprocess.run([engine], input=(json.dumps(request) + "\n").encode(), capture_output=True).stdout
    result = json.loads(out)["result"]
    p = result["parameters"]
    pairs = [
        ("intercept", float(p[0]["value"]), value(a)),
        ("slope", float(p[1]["value"]), value(b)),
        ("u(intercept)", float(p[0]["standardUncertainty"]), uncertainty(a)),
        ("u(slope)", float(p[1]["standardUncertainty"]), uncertainty(b)),
        ("r", float(result["correlation"][0][1]), get_correlation(a, b)),
    ]
    for label, mine, theirs in pairs:
        relative = abs(mine - theirs) / max(abs(theirs), 1e-300)
        ok = relative <= 1e-12
        failures += not ok
        print(f"{name:9} {label:13} engine {mine:.15g} GTC {theirs:.15g} rel {relative:.1e} {'ok' if ok else 'DIFFERS'}")
sys.exit(1 if failures else 0)
