"""The coverage factor of a dominant rectangular, triangular or U-shaped
contribution with a normal rest (SPEC 5, `statistics.dominantCoverageFactor`),
from two references that share nothing with the engine:

- mpmath: the distribution function of the convolution, in closed form for the
  rectangular and triangular contributions (the integrals of the normal
  distribution function, G and G2 below) and by mpmath's own quadrature for the
  U-shaped one, split where the integrand turns; the factor by findroot, then
  rounded to 34 digits, at two working precisions that must agree;
- Arb (FLINT's ball arithmetic, through python-flint): the coverage at the two
  rounding boundaries around that 34-digit value, as rigorous enclosures (the
  U-shaped one by acb.integral), each wholly on its side of the probability.
  The engine's figure is correct when Arb places the true factor between the
  two boundaries of the 34-digit value.

The coverage of the distribution's own factor (as written, RN34) is likewise
computed by mpmath and enclosed by Arb.

Writes cases/statistics/dominantCoverageFactor.jsonl and
expected/statistics/dominantCoverageFactor.jsonl.

    uv run -q --with mpmath --with python-flint python make_convolution.py
"""

import json
import sys
from decimal import Decimal, ROUND_HALF_EVEN, localcontext
from fractions import Fraction

import flint
import mpmath as mp

SHAPES = {"rectangular": 3, "triangular": 6, "uShaped": 2}
PROBABILITIES = ["0.5", "0.68", "0.9", "0.95", "0.9545", "0.99", "0.9973"]
RATIOS = ["0", "0.001", "0.01", "0.05", "0.1", "0.2", "0.22", "0.3", "0.5", "1", "2"]


def text34(value):
    """RN34 by SPEC 2.3 of an mpf, through Decimal."""
    with localcontext() as context:
        context.prec = 34
        context.rounding = ROUND_HALF_EVEN
        d = (+Decimal(mp.nstr(value, 60, strip_zeros=False))).normalize()
        if d == d.to_integral_value() and d.adjusted() < 34:
            d = d.quantize(Decimal(1))
        return str(d)


# --- mpmath ---------------------------------------------------------------


def g1(z):
    return z * mp.ncdf(z) + mp.npdf(z)


def g2(z):
    return ((z * z + 1) * mp.ncdf(z) + z * mp.npdf(z)) / 2


def coverage_mp(shape, k, ratio):
    """P(|Y| <= k u_c), with the half-width 1."""
    c = SHAPES[shape]
    k = mp.mpf(k)
    rho = mp.mpf(ratio)
    uc = mp.sqrt((1 + rho * rho) / c)
    u = k * uc
    if rho == 0:
        x = min(u, mp.mpf(1))
        if shape == "rectangular":
            return x
        if shape == "triangular":
            return 1 - (1 - x) ** 2
        return 2 * mp.asin(x) / mp.pi
    s = rho / mp.sqrt(c)
    if shape == "rectangular":
        return s * (g1((u + 1) / s) - g1((u - 1) / s)) - 1
    if shape == "triangular":
        return 2 * s * s * (g2((u + 1) / s) - 2 * g2(u / s) + g2((u - 1) / s)) - 1
    f = lambda th: mp.ncdf((u - mp.cos(th)) / s)
    points = [0]
    if u < 1:
        turn = mp.acos(u)
        points += [turn - 8 * s, turn, turn + 8 * s]
    points.append(mp.pi)
    points = sorted(p for p in points if 0 <= p <= mp.pi)
    return 2 * mp.quad(f, points) / mp.pi - 1


def own_factor(shape, p):
    p = mp.mpf(p)
    if shape == "rectangular":
        return p * mp.sqrt(3)
    if shape == "triangular":
        return mp.sqrt(6) * (1 - mp.sqrt(1 - p))
    return mp.sqrt(2) * mp.sin(mp.pi * p / 2)


def factor_mp(shape, p, ratio):
    if Fraction(ratio) == 0:
        return own_factor(shape, p)
    target = mp.mpf(p)
    f = lambda k: coverage_mp(shape, k, ratio) - target
    # A bracket (P(0) = 0 < p, and P(k) >= 1 − 1/k² >= p at k = 1/√(1 − p) + 1),
    # narrowed by bisection to where the secant method converges, then the
    # secant method from there.
    low, high = mp.mpf(0), 1 / mp.sqrt(1 - target) + 1
    for _ in range(40):
        middle = (low + high) / 2
        if f(middle) < 0:
            low = middle
        else:
            high = middle
    return mp.findroot(f, (low, high), solver="anderson")


def twice(function, *args):
    """The 34-digit text at two precisions, which must agree."""
    results = []
    for dps in (50, 70):
        with mp.workdps(dps):
            results.append(text34(function(*args)))
    if results[0] != results[1]:
        raise SystemExit(f"mpmath does not settle {function.__name__}{args}: {results}")
    return results[0]


# --- Arb ------------------------------------------------------------------


def arb_of(fraction):
    return flint.arb(fraction.numerator) / flint.arb(fraction.denominator)


def ncdf(z):
    return (-z / flint.arb(2).sqrt()).erfc() / 2


def npdf(z):
    return (-(z * z) / 2).exp() / (2 * flint.arb.pi()).sqrt()


def coverage_arb(shape, k, ratio):
    c = SHAPES[shape]
    k = arb_of(Fraction(k))
    rho = arb_of(Fraction(ratio))
    uc = ((1 + rho * rho) / c).sqrt()
    u = k * uc
    if Fraction(ratio) == 0:
        x = u
        if shape == "rectangular":
            return x
        if shape == "triangular":
            return 1 - (1 - x) ** 2
        return 2 * x.asin() / flint.arb.pi()
    s = rho / flint.arb(c).sqrt()
    if shape == "rectangular":
        a1 = lambda z: z * ncdf(z) + npdf(z)
        return s * (a1((u + 1) / s) - a1((u - 1) / s)) - 1
    if shape == "triangular":
        a2 = lambda z: ((z * z + 1) * ncdf(z) + z * npdf(z)) / 2
        return 2 * s * s * (a2((u + 1) / s) - 2 * a2(u / s) + a2((u - 1) / s)) - 1
    uu = flint.acb(u)
    ss = flint.acb(s)

    def integrand(th, analytic):
        z = (uu - th.cos()) / ss
        return (-z / flint.acb(2).sqrt()).erfc() / 2

    total = flint.acb.integral(integrand, 0, flint.arb.pi())
    return 2 * total.real / flint.arb.pi() - 1


def boundaries(text):
    d = Decimal(text)
    sign, digits, exponent = d.as_tuple()
    coefficient = int("".join(map(str, digits)))
    width = len(digits)
    shift = 34 - width
    coefficient *= 10**shift
    exponent -= shift
    unit = Fraction(10) ** exponent
    lower_unit = unit / 10 if coefficient == 10**33 else unit
    value = Fraction(coefficient) * unit
    return value - lower_unit / 2, value + unit / 2


def arb_decides(shape, p, ratio, factor_text):
    """Arb places the factor of `p` between the rounding boundaries."""
    flint.ctx.prec = 256
    low, high = boundaries(factor_text)
    target = arb_of(Fraction(p))
    at_low = coverage_arb(shape, low, ratio)
    at_high = coverage_arb(shape, high, ratio)
    return bool(at_low < target) and bool(at_high > target)


def arb_encloses(shape, k_text, ratio, coverage_text):
    flint.ctx.prec = 256
    value = coverage_arb(shape, Fraction(Decimal(k_text)), ratio)
    low, high = boundaries(coverage_text)
    return bool(value > arb_of(low)) and bool(value < arb_of(high))


def main():
    cases = []
    expected = []
    index = 0
    for shape in SHAPES:
        for p in PROBABILITIES:
            for ratio in RATIOS:
                request = {
                    "op": "statistics.dominantCoverageFactor",
                    "input": {"distribution": shape, "coverageProbability": p, "ratio": ratio},
                }
                factor = twice(factor_mp, shape, p, ratio)
                own = twice(own_factor, shape, p)
                coverage = twice(coverage_mp, shape, Fraction(Decimal(own)), ratio)
                if not arb_decides(shape, p, ratio, factor):
                    raise SystemExit(f"Arb does not confirm the factor {shape} {p} {ratio} {factor}")
                if not arb_encloses(shape, own, ratio, coverage):
                    raise SystemExit(f"Arb does not confirm the coverage {shape} {p} {ratio} {coverage}")
                cases.append(json.dumps(request, separators=(",", ":")))
                expected.append(
                    json.dumps(
                        {
                            "id": f"dominantCoverageFactor-{index:05d}",
                            "class": "convolution",
                            "ok": True,
                            "result": {
                                "convolutionCoverageFactor": factor,
                                "distributionCoverageFactor": own,
                                "distributionFactorCoverage": coverage,
                            },
                        },
                        separators=(",", ":"),
                    )
                )
                index += 1
                print(shape, p, ratio, factor, coverage, file=sys.stderr)
    with open("cases/statistics/dominantCoverageFactor.jsonl", "w") as out:
        out.write("\n".join(cases) + "\n")
    with open("expected/statistics/dominantCoverageFactor.jsonl", "w") as out:
        out.write("\n".join(expected) + "\n")


if __name__ == "__main__":
    main()
