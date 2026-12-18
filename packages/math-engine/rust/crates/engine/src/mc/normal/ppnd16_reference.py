"""Reference values of the normal quantile for the tests of AS 241 (PPND16).

Writes ppnd16_reference.bin: for k = 0 .. 99_999 the 8 bytes (little endian) of
the double nearest to x_k, the exact solution of Phi(x) = p_k, where p_k is the
double that the recipe below (mirrored in tests.rs) gives. The solution is
found with mpmath at 50 digits by Newton's method on the smaller tail, from the
double start of scipy; every value is then checked by a bracket
(Phi(x(1-eps)) < P < Phi(x(1+eps)), eps = 1e-30).

    uv run --with mpmath --with scipy python3 ppnd16_reference.py
"""
import struct
import sys

import mpmath as mp
from scipy.stats import norm

mp.mp.dps = 50
N = 100_000


def bits(x):
    return struct.unpack("<Q", struct.pack("<d", x))[0]


def from_bits(b):
    return struct.unpack("<d", struct.pack("<Q", b))[0]


def pow2(e):
    return from_bits((1023 - e) << 52) if e <= 1022 else None


def recipe(k):
    if k < 40_000:
        return (2 * k + 1) / 80_000.0
    if k < 70_000:
        j = k - 40_000
        e = 3 + j // 600
        mant = 1.0 + (j % 600) / 600.0
        return mant * pow2(e)
    if k < 95_000:
        j = k - 70_000
        e = 3 + j // 500
        mant = 1.0 + (j % 500) / 500.0
        return 1.0 - mant * pow2(e)
    if k < 97_000:
        j = k - 95_000
        e = 54 + j // 3
        mant = 1.0 + (j % 3) / 3.0
        return mant * pow2(e)
    if k < 99_000:
        j = k - 97_000
        return from_bits(bits(0.075) + j - 1000)
    j = k - 99_000
    return from_bits(bits(0.925) + j - 500)


def quantile(p):
    pm = mp.mpf(p)
    upper = p > 0.5
    tail = (mp.mpf(1) - pm) if upper else pm
    start = norm.ppf(float(tail)) if p != 0.5 else 0.0
    t = mp.mpf(start)
    for _ in range(60):
        f = mp.ncdf(t) - tail
        if abs(f) <= tail * mp.mpf(10) ** -45:
            break
        t = t - f / mp.npdf(t)
    lo, hi = t * (1 + mp.mpf(10) ** -30), t * (1 - mp.mpf(10) ** -30)
    assert (mp.ncdf(lo) - tail) * (mp.ncdf(hi) - tail) < 0, p
    return float(-t if upper else t)


with open("ppnd16_reference.bin", "wb") as out:
    for k in range(N):
        p = recipe(k)
        assert 0.0 < p < 1.0, (k, p)
        out.write(struct.pack("<d", quantile(p)))
print("wrote", N, "values", file=sys.stderr)
