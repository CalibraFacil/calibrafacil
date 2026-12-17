"""Reference values for packages/math-engine/src/numeric/elementary.spec.ts.

    uv run --with mpmath python packages/math-engine/scripts/elementary-reference.py

Prints, at 20 significant digits, exp, log, log1p and log10 computed with
mpmath at 60 significant digits. None of it uses the engine. The arguments are
the doubles nearest the decimal literals, as the engine receives them:
mpf(float(x)).
"""

from mpmath import mp, mpf, exp, log, log10, log1p, nstr

mp.dps = 60


def lit(value):
    return nstr(value, 20, min_fixed=-5, max_fixed=5).replace("e-0", "e-").replace("e+0", "e+")


TABLES = [
    ("exp", exp, ["-745", "-708.4", "-100.25", "-20", "-1.5", "-0.6931471805599453", "-0.35", "-1e-5", "1e-10", "0.1", "0.34657359027997264", "0.5", "1", "1.0397207708399179", "2.5", "10", "37.5", "100", "500.123", "709.78"]),
    ("log", log, ["5e-324", "2.2250738585072014e-308", "1e-300", "1e-10", "0.001", "0.1", "0.5", "0.7071067811865476", "0.9999999", "1.0000001", "1.25", "1.4142135623730951", "2", "2.718281828459045", "3.14159", "10", "1000", "123456.789", "1e100", "1.7976931348623157e308"]),
    ("log1p", log1p, ["-0.999999", "-0.9", "-0.5", "-0.2928932188134525", "-0.1", "-1e-5", "-1e-10", "-1e-20", "1e-20", "1e-10", "1e-5", "0.01", "0.1", "0.41421356237309503", "0.5", "1", "3", "1e5", "1e16", "1e300"]),
    ("log10", log10, ["5e-324", "1e-300", "1e-10", "0.001", "0.02", "0.3", "0.5", "0.9", "1.1", "2", "3", "7", "9.99", "20", "50", "1234.5", "65536", "1e15", "3e22", "1.7976931348623157e308"]),
]

for name, function, arguments in TABLES:
    print(f"{name}: [x, {name}(x)]")
    for x in arguments:
        print(f"    [{x}, {lit(function(mpf(float(x))))}],")
