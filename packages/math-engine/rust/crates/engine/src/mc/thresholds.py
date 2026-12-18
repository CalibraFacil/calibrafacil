"""The 0.999 quantiles of the asymptotic null distributions that test_support.rs
uses as thresholds: Kolmogorov (sqrt(n) D_n) and Anderson-Darling for a fully
specified distribution (Marsaglia and Marsaglia, "Evaluating the
Anderson-Darling distribution", J. Stat. Software 9(2), 2004).

    uv run --with scipy python3 thresholds.py
"""
import math

from scipy.optimize import brentq
from scipy.stats import kstwobign


def adinf(z):
    if z < 2:
        return z ** -0.5 * math.exp(-1.2337141 / z) * (2.00012 + (0.247105 - (0.0649821 - (0.0347962 - (0.011672 - 0.00168691 * z) * z) * z) * z) * z)
    return math.exp(-math.exp(1.0776 - (2.30695 - (0.43424 - (0.082433 - (0.008056 - 0.0003146 * z) * z) * z) * z) * z))


print("Kolmogorov-Smirnov 0.999:", kstwobign.ppf(0.999))
print("Anderson-Darling 0.999:", brentq(lambda z: adinf(z) - 0.999, 0.5, 30))
