"""Analytic and numerically exact reference values for the worked examples of
JCGM 101:2008 clause 9, for the tests in tests.rs. Independent of the Rust
code: scipy and mpmath only.

    uv run --with mpmath --with scipy --with numpy python3 examples_reference.py
"""
import math
import numpy as np
import mpmath as mp
from scipy import integrate, optimize, stats

mp.mp.dps = 40
out = {}

# 9.2.2: four standard normals
z = stats.norm.ppf(0.975)
out["additive_normal_sd"] = 2.0
out["additive_normal_half_width"] = 2 * z

# 9.2.3 / Annex E: four rectangular, unit standard deviation
out["additive_rect_half_width"] = 2 * math.sqrt(3) * (2 - (3 / 5) ** 0.25)

# 9.2.4: three unit-sd rectangular and one with sd 10: CDF of a sum of uniforms
def sum_uniform_cdf(x, halves):
    n = len(halves)
    total = mp.mpf(0)
    for mask in range(2 ** n):
        sign = 1
        shift = mp.mpf(0)
        for i, a in enumerate(halves):
            if mask >> i & 1:
                sign = -sign
                shift -= a
            else:
                shift += a
        t = x + shift
        if t > 0:
            total += sign * t ** n
    denom = mp.factorial(n)
    for a in halves:
        denom *= 2 * a
    return total / denom

halves = [mp.sqrt(3)] * 3 + [10 * mp.sqrt(3)]
f = lambda x: sum_uniform_cdf(x, halves) - mp.mpf("0.975")
root = mp.findroot(f, 17.0)
out["additive_rect_x4_sd"] = math.sqrt(3 + 100)
out["additive_rect_x4_half_width"] = float(root)

# 9.3: mass calibration, exact mean and standard deviation (mg)
mR, umR, dm, udm = 100000.0, 0.050, 1.234, 0.020
muA = mp.mpf(mR) + mp.mpf(dm)
varA = mp.mpf(umR) ** 2 + mp.mpf(udm) ** 2
def inv_mean(c, h):
    return mp.log((c + h) / (c - h)) / (2 * h)
def inv2_mean(c, h):
    return 1 / (c * c - h * h)
cW, hW, cR, hR = mp.mpf(8000), mp.mpf(1000), mp.mpf(8000), mp.mpf("0.05")
var_ra = mp.mpf("0.1") ** 2 / 3
ED2 = inv2_mean(cW, hW) - 2 * inv_mean(cW, hW) * inv_mean(cR, hR) + inv2_mean(cR, hR)
EG2 = 1 + var_ra * ED2
mean_y = muA - mp.mpf(100000)
var_y = (muA ** 2 + varA) * EG2 - muA ** 2
out["mass_mean"] = float(mean_y)
out["mass_sd"] = float(mp.sqrt(var_y))
u1 = math.sqrt(0.05 ** 2 + 0.02 ** 2)
M0 = float(muA)
c_ra_rW = -M0 / 8000.0 ** 2
c_ra_rR = M0 / 8000.0 ** 2
ura, urW, urR = 0.10 / math.sqrt(3), 1000 / math.sqrt(3), 0.05 / math.sqrt(3)
u2 = math.sqrt(u1 ** 2 + (c_ra_rW * ura * urW) ** 2 + (c_ra_rR * ura * urR) ** 2)
out["mass_guf1_sd"] = u1
out["mass_guf2_sd"] = u2

# Numerically exact shortest 95 % interval of the mass calibration output:
# Y - 1.234 = a + (A) g with a ~ N(0, varA) and g = (rho_a - 1.2)(1/rho_W - 1/rho_R)
# -> density of b = A g by quadrature on a fine grid, convolved with the normal.
def mass_interval(p=0.95, n_w=3000, n_r=40, n_a=400, step=2e-5):
    xw, ww = np.polynomial.legendre.leggauss(n_w)
    xr, wr = np.polynomial.legendre.leggauss(n_r)
    xa, wa = np.polynomial.legendre.leggauss(n_a)
    rw = 8000 + 1000 * xw
    rr = 8000 + 0.05 * xr
    ra = 1.2 + 0.1 * xa
    A = float(muA)
    values = []
    weights = []
    for i in range(n_w):
        for j in range(n_r):
            d = 1 / rw[i] - 1 / rr[j]
            b = A * (ra - 1.2) * d
            w = ww[i] / 2 * wr[j] / 2 * (wa / 2)
            values.append(b)
            weights.append(w)
    values = np.concatenate(values)
    weights = np.concatenate(weights)
    lo, hi = -0.7, 0.7
    edges = np.arange(lo, hi + step, step)
    hist, _ = np.histogram(values, bins=edges, weights=weights)
    centers = (edges[:-1] + edges[1:]) / 2
    sd_a = float(mp.sqrt(varA))
    grid = np.arange(-0.5, 0.5 + step, step)
    kernel = stats.norm.pdf(grid, scale=sd_a) * step
    pdf = np.convolve(hist, kernel, mode="same")
    pdf = pdf / pdf.sum()
    cdf = np.cumsum(pdf)
    x = centers + float(mean_y)
    def q(prob):
        return np.interp(prob, cdf, x)
    alphas = np.linspace(0, 1 - p, 20001)
    widths = q(alphas + p) - q(alphas)
    k = int(np.argmin(widths))
    mean = float((pdf * x).sum())
    sd = float(math.sqrt((pdf * (x - mean) ** 2).sum()))
    return float(q(alphas[k])), float(q(alphas[k] + p)), mean, sd

lo, hi, mean, sd = mass_interval()
out["mass_numeric_shortest95"] = (lo, hi)
out["mass_numeric_mean_sd"] = (mean, sd)

# 9.4: comparison loss
def comparison_loss(x1, r, u=0.005, p=0.95):
    mean = x1 ** 2 + 2 * u ** 2
    # F.1 with x2 = 0 and u(x1) = u(x2) = u: 4 u^2 x1^2 + 2 u^4 + 2 u^4 + 4 u^2(x1, x2)
    var = 4 * u ** 2 * x1 ** 2 + 4 * u ** 4 + 4 * (r * u * u) ** 2
    m = x1 / math.sqrt(2)
    s1 = u * math.sqrt(1 + r)
    s2 = u * math.sqrt(1 - r) if r < 1 else 0.0
    if r == 0:
        lam = (x1 / u) ** 2
        cdf = lambda t: stats.ncx2.cdf(t / u ** 2, 2, lam)
        ppf = lambda q: stats.ncx2.ppf(q, 2, lam) * u ** 2
    else:
        def cdf(t):
            if t <= 0:
                return 0.0
            r_t = math.sqrt(t)
            def inner(w):
                h = math.sqrt(max(t - w * w, 0.0))
                return stats.norm.pdf(w, loc=m, scale=s1) * (
                    stats.norm.cdf((h - m) / s2) - stats.norm.cdf((-h - m) / s2))
            return integrate.quad(inner, -r_t, r_t, epsabs=1e-14, epsrel=1e-12, limit=200)[0]
        def ppf(q):
            hi = 10 * (x1 ** 2 + 4 * u ** 2)
            return optimize.brentq(lambda t: cdf(t) - q, 1e-18, hi, xtol=1e-16, rtol=1e-12)
    res = optimize.minimize_scalar(lambda a: ppf(a + p) - ppf(a), bounds=(0.0, 1 - p), method="bounded", options={"xatol": 1e-10})
    a = res.x
    cands = [(ppf(0.0 + p) - 0.0, 0.0, ppf(p)), (ppf(a + p) - ppf(a), ppf(a), ppf(a + p))]
    best = min(cands)
    return mean, math.sqrt(var), best[1], best[2]

for r in (0.0, 0.9):
    for x1 in (0.0, 0.010, 0.050):
        mean, sd, lo, hi = comparison_loss(x1, r)
        out[f"comparison_r{r}_x{x1}"] = (mean, sd, lo, hi)
out["comparison_x0_exact_shortest"] = (0.0, -2 * 0.005 ** 2 * math.log(1 - 0.95))

# 9.5: gauge block, model (37): mean and sd, with the sigmas of Table 10
def gauge(sig, label):
    Ls_mu = 50000623.0
    def t_var(s, nu):
        return s * s * nu / (nu - 2)
    var_sum = t_var(sig[0], 18) + t_var(sig[1], 24) + t_var(sig[2], 5) + t_var(sig[3], 8)
    EL2 = Ls_mu ** 2 + t_var(sig[0], 18)
    var_dal = (2e-6) ** 2 / 12 + (0.1e-6) ** 2 / 9
    var_dth = 0.1 ** 2 / 12 + 0.025 ** 2 / 9
    E_th2 = 0.2 ** 2 + 0.1 ** 2 + 0.5 ** 2 / 2
    E_als2 = 11.5e-6 ** 2 + (4e-6) ** 2 / 12
    var_total = var_sum + EL2 * var_dal * E_th2 + EL2 * E_als2 * var_dth
    out[f"gauge_{label}_mean"] = Ls_mu + 215.0 - 50000000.0
    out[f"gauge_{label}_sd"] = math.sqrt(var_total)
    # GUF
    u1sq = sig[0] ** 2 + sig[1] ** 2 + sig[2] ** 2 + sig[3] ** 2 + (Ls_mu * (-0.1) * 0.0) ** 2
    c_dal = -Ls_mu * (-0.1)
    c_dth = -Ls_mu * 11.5e-6
    uguf = math.sqrt(u1sq + (c_dal) ** 2 * var_dal + c_dth ** 2 * var_dth)
    out[f"gauge_{label}_guf_u"] = uguf
    # Welch-Satterthwaite
    contribs = [(sig[0], 18, 1), (sig[1], 24, 1), (sig[2], 5, 1), (sig[3], 8, 1)]
    dvals = [sig[0] ** 2, sig[1] ** 2, sig[2] ** 2, sig[3] ** 2, c_dal ** 2 * var_dal, c_dth ** 2 * var_dth]
    nus = [18, 24, 5, 8, 50, 2]
    nu_eff = uguf ** 4 / sum(d * d / n for d, n in zip(dvals, nus))
    out[f"gauge_{label}_nu_eff"] = nu_eff
    k99 = stats.t.ppf(0.995, math.floor(nu_eff))
    out[f"gauge_{label}_guf_interval99"] = (838 - k99 * uguf, 838 + k99 * uguf, k99)
    k95 = stats.t.ppf(0.975, math.floor(nu_eff))
    out[f"gauge_{label}_guf_interval95"] = (838 - k95 * uguf, 838 + k95 * uguf, k95)

gauge([25, 6, 4, 7], "table10")
gauge([25, 13 / math.sqrt(5), 10 / 2.57, 20 / 3], "exact_sigma")
for k, v in out.items():
    print(k, v)
