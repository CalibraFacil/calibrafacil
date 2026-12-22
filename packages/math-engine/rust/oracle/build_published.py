import decimal
import json
import sys
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

import mpmath

import formula as F
import model
import rn34
import wire

decimal.getcontext().prec = 120
HERE = Path(__file__).resolve().parent

GUM = "JCGM 100:2008 (GUM)"
J101 = "JCGM 101:2008"
G5 = "JCGM GUM-5:2026"
EA = "EA-4/02 M:2022"


def dtext(q):
    return rn34.text(q)


def u_of_variance(var):
    return dtext(rn34.f_sqrt(var))


def quantity(est, source, **kw):
    d = {"source": source}
    if est is not None:
        d["estimate"] = str(est)
    d.update(kw)
    return d


def std(est, u, **kw):
    return quantity(est, {"kind": "standardUncertainty", "u": str(u)}, **kw)


def std_var(est, var, **kw):
    return std(est, u_of_variance(Fraction(var)), **kw)


def cert(est, U, k, **kw):
    return quantity(est, {"kind": "normal", "expandedUncertainty": str(U), "coverageFactor": str(k)}, **kw)


def rect(est, a, **kw):
    return quantity(est, {"kind": "rectangular", "halfWidth": str(a)}, **kw)


def tri(est, a, **kw):
    return quantity(est, {"kind": "triangular", "halfWidth": str(a)}, **kw)


def ush(est, a, **kw):
    return quantity(est, {"kind": "uShaped", "halfWidth": str(a)}, **kw)


def typea(obs, est=None, **kw):
    return quantity(est, {"kind": "typeA", "observations": [str(o) for o in obs]}, **kw)


def D(s):
    return Fraction(Decimal(str(s)))


def mean_var(obs):
    xs = [D(o) for o in obs]
    n = len(xs)
    m = sum(xs) / n
    return m, sum((x - m) ** 2 for x in xs) / (n - 1)


def sample_cov_of_means(a, b):
    xs, ys = [D(v) for v in a], [D(v) for v in b]
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / (n * (n - 1))


EXAMPLES = []
RESULTS = {}
SIDES = {}


def example(eid, title, source, case, checks, note=None):
    case = dict({"id": eid}, **case)
    if "coverageProbability" not in case and "coverageFactor" not in case:
        case["coverageProbability"] = "0.95"
    # Contract 1.1: the rule the publications follow. EA-4/02 E2 c)
    # truncates ν_eff, and so do the GUM's (H.1.6) and JCGM 101's (Table 11)
    # worked examples, as GUM G.6.4 allows.
    # An example whose ν_eff is below 1 (GUM H.2, which states u_c and no
    # coverage factor) has no table value to truncate to: it takes the
    # fractional rule, and its note says so.
    if "coverageProbability" in case and "degreesOfFreedomRule" not in case:
        case["degreesOfFreedomRule"] = "truncated"
        if not model.run_case(case)["ok"] and model.run_case(case)["error"]["code"] == "ERR_DEGREES_OF_FREEDOM_BELOW_ONE":
            case["degreesOfFreedomRule"] = "fractional"
            note = ((note + "; ") if note else "") + "nu_eff is below 1, where no table has a value: the fractional rule"
    EXAMPLES.append({"id": eid, "title": title, "source": source, "case": case, "checks": checks, "note": note})
    out = model.run_case(case)
    if not out["ok"]:
        raise RuntimeError(f"{eid}: {out['error']}")
    RESULTS[eid] = out["result"]
    return out["result"]


def chk(label, path, published, explanation=None, scale=None, tolerance=None, note=None):
    return {"label": label, "path": path, "published": published, "explanation": explanation, "scale": scale, "tolerance": tolerance, "note": note}


def B(sym, field):
    return f"budget[{sym}].{field}"


def lo(r):
    return str(Decimal(r["estimate"]) - Decimal(r["expandedUncertainty"]))


def hi(r):
    return str(Decimal(r["estimate"]) + Decimal(r["expandedUncertainty"]))


def so_lo(r):
    s = r["secondOrder"]
    k = Decimal(r["coverage"]["factor"])
    return str(Decimal(s["estimate"]) - k * Decimal(s["standardUncertainty"]))


def so_hi(r):
    s = r["secondOrder"]
    k = Decimal(r["coverage"]["factor"])
    return str(Decimal(s["estimate"]) + k * Decimal(s["standardUncertainty"]))


def so_lo_first(r):
    s = r["secondOrder"]
    k = Decimal(r["coverage"]["factor"])
    return str(Decimal(r["estimate"]) - k * Decimal(s["standardUncertainty"]))


def so_hi_first(r):
    s = r["secondOrder"]
    k = Decimal(r["coverage"]["factor"])
    return str(Decimal(r["estimate"]) + k * Decimal(s["standardUncertainty"]))


def build_gum_h1():
    d_case = {
        "formula": "dbar + d1 + d2",
        "quantities": {
            "dbar": std_var(0, Fraction(169, 5), degreesOfFreedom=24),
            "d1": cert(0, 10, "2.57", degreesOfFreedom=5),
            "d2": cert(0, 20, 3, degreesOfFreedom=8),
        },
    }
    rd = example(
        "gum-h1-d",
        "End-gauge calibration, uncertainty of the measured difference d (sub-model of H.3)",
        f"{GUM} H.1.3.2 and H.1.6 2), pp. 81 and 84",
        d_case,
        [
            chk("u(d)", "standardUncertainty", "9.7", note="the GUM adds the rounded contributions 5,8, 3,9 and 6,7 (93 nm^2); exact 9,6636 nm"),
            chk("nu_eff(d)", "effectiveDegreesOfFreedom", "25.6"),
        ],
    )
    t_case = {
        "formula": "theta0 + delta",
        "quantities": {"theta0": std(0, "0.2"), "delta": ush(0, "0.5")},
    }
    rt = example(
        "gum-h1-theta",
        "End-gauge calibration, uncertainty of the temperature deviation theta (sub-model of H.3.4)",
        f"{GUM} H.1.3.4, p. 82",
        t_case,
        [chk("u(theta)", "standardUncertainty", "0.41", note="exact 0,4062"), chk("u^2(theta)", "combinedVariance", "0.165")],
    )
    case = {
        "formula": "lS + d - lS * (dalpha * theta + alphaS * dtheta)",
        "quantities": {
            "lS": cert(50000623, 75, 3, degreesOfFreedom=18),
            "d": std(215, rd["standardUncertainty"], degreesOfFreedom=rd["effectiveDegreesOfFreedom"]),
            "alphaS": rect("0.0000115", "0.000002"),
            "theta": std("-0.1", rt["standardUncertainty"]),
            "dalpha": rect(0, "0.000001", degreesOfFreedom=50),
            "dtheta": rect(0, "0.05", degreesOfFreedom=2),
        },
        "coverageProbability": "0.99",
    }
    r = example(
        "gum-h1",
        "End-gauge calibration (model H.3, lengths in nm, first order and the second-order terms of Amendment 1)",
        f"{GUM} H.1, pp. 79-85, with {GUM} Amd.1:2026 H.1.7",
        case,
        [
            chk("l (nm)", "estimate", "50000838"),
            chk("u(lS)", B("lS", "standardUncertainty"), "25"),
            chk("u(d)", B("d", "standardUncertainty"), "9.7"),
            chk("u(dalpha) (1/degC)", B("dalpha", "standardUncertainty"), "0.58e-6"),
            chk("u(dtheta) (degC)", B("dtheta", "standardUncertainty"), "0.029"),
            chk("contribution |c| u (dalpha) (nm)", lambda r: str(abs(Decimal(r["budget"][4]["sensitivity"])) * Decimal(r["budget"][4]["standardUncertainty"])), "2.9"),
            chk("contribution |c| u (dtheta) (nm)", lambda r: str(abs(Decimal(r["budget"][5]["sensitivity"])) * Decimal(r["budget"][5]["standardUncertainty"])), "16.6"),
            chk("u_c^2 (nm^2)", "combinedVariance", "1002", note="the GUM adds rounded contributions (1 002); exact 1 002,2", tolerance="2"),
            chk("u_c (nm)", "standardUncertainty", "32"),
            chk("nu_eff", "effectiveDegreesOfFreedom", "16.7", note="the GUM then truncates to 16 for the table lookup", tolerance="0.2"),
            chk("U99 (nm)", "expandedUncertainty", "93", "the GUM multiplies the rounded u_c = 32 nm by t99(16) = 2,92 after truncating nu_eff = 16,7 to 16; the oracle takes the same k = t99(16) (truncated rule) but multiplies the unrounded u_c = 31,66 nm by it: 92,5 nm"),
            chk("second-order u_c (nm)", "secondOrder.standardUncertainty", "34", note="the inputs are not all normal, so SPEC 6 marks the assessment not applicable; the number is the GUM's own second-order evaluation"),
            chk("second-order estimate shift (nm)", "secondOrder.estimateShift", "0", note="the first expression of Note 1 to 4.1.4 is zero: l is unaffected (Amd. 1 H.1.7)"),
        ],
    )
    case101 = {
        "formula": "Ls + D + d1 + d2 - Ls * (dalpha * (theta0 + Delta) + alphaS * dtheta) - 50000000",
        "quantities": {
            "Ls": std(50000623, 25, degreesOfFreedom=18),
            "D": std(215, 6, degreesOfFreedom=24),
            "d1": std(0, 4, degreesOfFreedom=5),
            "d2": std(0, 7, degreesOfFreedom=8),
            "alphaS": rect("0.0000115", "0.000002"),
            "theta0": std("-0.1", "0.2"),
            "Delta": ush(0, "0.5"),
            "dalpha": rect(0, "0.000001", degreesOfFreedom=50),
            "dtheta": rect(0, "0.05", degreesOfFreedom=2),
        },
        "coverageProbability": "0.99",
    }
    example(
        "j101-table11-gauge-block",
        "Gauge block calibration, model (37) with the information of Table 10, GUM uncertainty framework",
        f"{J101} 9.5, Table 11, p. 55",
        case101,
        [
            chk("delta L (nm)", "estimate", "838"),
            chk("u(delta L) (nm)", "standardUncertainty", "32"),
            chk("99 % interval low (nm)", lo, "745", note="JCGM 101 rounds nu_eff towards zero (k = 2,92), as the truncated rule does; it then uses the rounded u = 32 nm (838 -/+ 93), the oracle u = 31,66 nm (838 -/+ 92,8), and both round to the published integers"),
            chk("99 % interval high (nm)", hi, "931", note="as the low end"),
        ],
    )


def build_gum_h2():
    V = ["5.007", "4.994", "5.005", "4.990", "4.999"]
    I = ["19.663", "19.639", "19.640", "19.685", "19.678"]
    P = ["1.0456", "1.0438", "1.0468", "1.0428", "1.0433"]
    models = {"R": "1000 * V / I * cos(phi)", "X": "1000 * V / I * sin(phi)", "Z": "1000 * V / I"}
    published = {"R": ("127.732", "0.071", "0.195"), "X": ("219.847", "0.295", "0.201"), "Z": ("254.260", "0.236", "0.204")}
    quantities = lambda name: {"V": typea(V), "I": typea(I), "phi": typea(P, **({"sensitivity": "0"} if name == "Z" else {}))}
    for name in ("R", "X", "Z"):
        est, u1, u0 = published[name]
        example(
            f"gum-h2-{name}-published-r",
            f"Simultaneous resistance and reactance, approach 1, output {name}, published correlation coefficients",
            f"{GUM} H.2.3, Tables H.2 and H.3, pp. 86-87",
            {
                "formula": models[name],
                "quantities": quantities(name),
                "correlations": [{"a": "V", "b": "I", "r": "-0.36"}, {"a": "V", "b": "phi", "r": "0.86"}, {"a": "I", "b": "phi", "r": "-0.65"}],
            },
            [
                chk(f"{name} (ohm)", "estimate", est),
                chk(f"u_c({name}) (ohm)", "standardUncertainty", u1, "the correlation coefficients of Table H.2 are printed to two decimals (-0,36, 0,86, -0,65); the exact sample covariances give the published digit (next case)" if name == "R" else ("the correlation coefficients of Table H.2 are printed to two decimals; with the exact sample covariances the value is 0,2956, see the next case" if name == "X" else "the correlation coefficients of Table H.2 are printed to two decimals; with the exact sample covariances the value is 0,2363 (next case)")),
            ],
        )
        cov = lambda a, b: dtext(sample_cov_of_means(a, b))
        example(
            f"gum-h2-{name}-sample-covariances",
            f"Simultaneous resistance and reactance, approach 1, output {name}, exact sample covariances of the means",
            f"{GUM} H.2.3 (Equation (17) in 5.2.3), p. 86",
            {
                "formula": models[name],
                "quantities": quantities(name),
                "covariances": [
                    {"a": "V", "b": "I", "covariance": cov(V, I)},
                    {"a": "V", "b": "phi", "covariance": cov(V, P)},
                    {"a": "I", "b": "phi", "covariance": cov(I, P)},
                ],
            },
            [
                chk(f"{name} (ohm)", "estimate", est),
                chk(f"u_c({name}) (ohm)", "standardUncertainty", u1, "Table H.3 prints 0,295, which is the value of approach 2 (Table H.4, s(X) = 0,2955 from the five unrounded per-set values); evaluating Equation (16) with the exact sample covariances gives 0,2956. The GUM states the two approaches differ by the second-order terms of H.10" if name == "X" else None),
            ],
        )
        example(
            f"gum-h2-{name}-uncorrelated",
            f"Simultaneous resistance and reactance, output {name}, correlations set to zero",
            f"{GUM} H.2.4, Table H.5, p. 89",
            {"formula": models[name], "quantities": quantities(name)},
            [chk(f"u_c({name}) (ohm)", "standardUncertainty", u0)],
        )
    printed = {
        "R": ["127.67", "127.89", "127.51", "127.71", "127.88"],
        "X": ["220.32", "219.79", "220.64", "218.97", "219.51"],
        "Z": ["254.64", "254.29", "254.84", "253.49", "254.04"],
    }
    for name in ("R", "X", "Z"):
        est, u1, u0 = published[name]
        exact_rows = [dtext(F.ev(F.parse(models[name].replace("V", "v").replace("I", "i").replace("phi", "p")), {"v": D(a), "i": D(b), "p": D(c)})) for a, b, c in zip(V, I, P)]
        example(
            f"gum-h2-{name}-approach2",
            f"Simultaneous resistance and reactance, approach 2, output {name}: mean and experimental standard deviation of the mean of the five individual values (unrounded)",
            f"{GUM} H.2.4, Table H.4, p. 88",
            {"formula": "y", "quantities": {"y": typea(exact_rows)}},
            [chk(f"{name} (ohm)", "estimate", est), chk(f"s({name}) (ohm)", "standardUncertainty", u1)],
        )
        example(
            f"gum-h2-{name}-approach2-printed-rows",
            f"Simultaneous resistance and reactance, approach 2, output {name}, from the five individual values as printed (two decimals)",
            f"{GUM} H.2.4, Table H.4, p. 88",
            {"formula": "y", "quantities": {"y": typea(printed[name])}},
            [
                chk(f"{name} (ohm)", "estimate", est, "the five individual values of Table H.4 are printed to two decimals; the document's mean comes from the unrounded values (219,8469)" if name == "X" else None),
                chk(f"s({name}) (ohm)", "standardUncertainty", u1, "same: s(Z) from the rounded rows is 0,2370, from the unrounded values 0,2362" if name == "Z" else None),
            ],
        )


def build_gum_h3():
    t = ["21.521", "22.012", "22.512", "23.003", "23.507", "23.999", "24.513", "25.002", "25.503", "26.010", "26.511"]
    b = ["-0.171", "-0.169", "-0.166", "-0.159", "-0.164", "-0.165", "-0.156", "-0.157", "-0.159", "-0.161", "-0.160"]
    n = len(t)
    th = [D(x) - 20 for x in t]
    bb = [D(x) for x in b]
    S = sum(th)
    S2 = sum(x * x for x in th)
    Dn = n * S2 - S * S
    y1 = (sum(bb) * S2 - sum(x * y for x, y in zip(bb, th)) * S) / Dn
    y2 = (n * sum(x * y for x, y in zip(bb, th)) - sum(bb) * S) / Dn
    s2 = sum((bk - y1 - y2 * tk) ** 2 for bk, tk in zip(bb, th)) / (n - 2)
    vy1 = s2 * S2 / Dn
    vy2 = n * s2 / Dn
    cov = -s2 * S / Dn
    example(
        "gum-h3-fit",
        "Calibration of a thermometer, intercept y1 of the least-squares line",
        f"{GUM} H.3.3, Table H.6, p. 91",
        {"formula": "y1", "quantities": {"y1": std_var(dtext(y1), vy1, degreesOfFreedom=n - 2)}},
        [chk("y1 (degC)", "estimate", "-0.1712"), chk("s(y1) (degC)", "standardUncertainty", "0.0029")],
    )
    example(
        "gum-h3-slope",
        "Calibration of a thermometer, slope y2 of the least-squares line",
        f"{GUM} H.3.3, p. 90",
        {"formula": "y2", "quantities": {"y2": std_var(dtext(y2), vy2, degreesOfFreedom=n - 2)}},
        [chk("y2", "estimate", "0.00218"), chk("s(y2)", "standardUncertainty", "0.00067")],
    )
    example(
        "gum-h3-b30",
        "Calibration of a thermometer, predicted correction at 30 degC from the correlated intercept and slope",
        f"{GUM} H.3.4, Equation (H.15), pp. 91-92",
        {
            "formula": "y1 + y2 * (30 - 20)",
            "quantities": {"y1": std_var(dtext(y1), vy1, degreesOfFreedom=n - 2), "y2": std_var(dtext(y2), vy2, degreesOfFreedom=n - 2)},
            "covariances": [{"a": "y1", "b": "y2", "covariance": dtext(cov)}],
        },
        [
            chk("b(30 degC) (degC)", "estimate", "-0.1494"),
            chk("u_c^2 (degC^2)", "combinedVariance", "17.1e-6"),
            chk("u_c (degC)", "standardUncertainty", "0.0041"),
            chk("nu_eff (the GUM states n - 2 = 9)", "effectiveDegreesOfFreedom", "9", "y1 and y2 are both functions of the one s^2 (9 degrees of freedom): the GUM gives nu = n - 2 directly; the generalized Welch-Satterthwaite relation of SPEC 4.3, which treats the two as correlated estimates with 9 degrees of freedom each, gives 3,20 (k = 3,07 instead of 2,26)"),
        ],
    )
    tbar = Fraction(sum(D(x) for x in t), n)
    y1p = y1 + y2 * (tbar - 20)
    vy1p = vy1 * (1 - cov * cov / (vy1 * vy2))
    example(
        "gum-h3-b30-uncorrelated",
        "Calibration of a thermometer, predicted correction at 30 degC with the correlation removed by t0 = mean temperature",
        f"{GUM} H.3.5, Equations (H.16) and (H.17), p. 92",
        {
            "formula": "y1p + y2 * (30 - tbar)",
            "quantities": {
                "y1p": std_var(dtext(y1p), vy1p, degreesOfFreedom=n - 2),
                "y2": std_var(dtext(y2), vy2, degreesOfFreedom=n - 2),
                "tbar": std(dtext(tbar), 0),
            },
        },
        [
            chk("b(30 degC) (degC)", "estimate", "-0.1494"),
            chk("u_c (degC)", "standardUncertainty", "0.0041"),
            chk("y1' (degC)", B("y1p", "estimate"), "-0.1625"),
            chk("u(y1')", B("y1p", "standardUncertainty"), "0.0011"),
            chk("nu_eff (the GUM states 9)", "effectiveDegreesOfFreedom", "9", "Welch-Satterthwaite with two components of 9 degrees of freedom each is 9 (u1^2 + u2^2)^2 / (u1^4 + u2^4) >= 9; the GUM keeps nu = n - 2 because both derive from one s^2", tolerance="0.5"),
        ],
    )


def build_gum_h4():
    CS = [15380, 14978, 14394, 13254, 12516, 11058]
    CB = [4054, 3922, 4200, 3830, 3956, 3980]
    CX = [41432, 38706, 35860, 32238, 29640, 26356]
    tS = ["243.74", "984.53", "1723.87", "2463.17", "3217.56", "3956.83"]
    tX = ["367.37", "1107.66", "1846.99", "2586.28", "3340.68", "4079.94"]
    lam = "0.000125894"
    rs, rx, rr = [], [], []
    for i in range(6):
        env = {"c": Fraction(CS[i]), "cb": Fraction(CB[i]), "cx": Fraction(CX[i]), "ts": D(tS[i]), "tx": D(tX[i]), "l": D(lam)}
        rs.append(dtext(F.ev(F.parse("(c - cb) / 60 * exp(l * ts)"), env)))
        rx.append(dtext(F.ev(F.parse("(cx - cb) / 60 * exp(l * tx)"), env)))
        rr.append(dtext(F.ev(F.parse("(cx - cb) / (c - cb) * exp(l * (tx - ts))"), env)))
    example(
        "gum-h4-rates",
        "Measurement of activity, decay-corrected and background-corrected counting rate of the sample (mean of six cycles)",
        f"{GUM} H.4.2, Tables H.7 and H.8, pp. 94-96",
        {"formula": "Rx", "quantities": {"Rx": typea(rx)}},
        [chk("Rx mean (1/min)", "estimate", "652.60"), chk("s(Rx), experimental standard deviation of the mean", "standardUncertainty", "6.42")],
    )
    example(
        "gum-h4-approach1",
        "Measurement of activity, approach 1: ratio of the means with the observed correlation of Rx and Rs",
        f"{GUM} H.4.3.1, Equations (H.22a) and (H.22b), p. 97",
        {
            "formula": "AS * mS * Rx / (mx * RS)",
            "quantities": {"AS": std("0.1368", "0.0018"), "mS": std("5.0192", "0.0050"), "mx": std("5.0571", "0.0010"), "Rx": typea(rx), "RS": typea(rs)},
            "covariances": [{"a": "Rx", "b": "RS", "covariance": dtext(sample_cov_of_means(rx, rs))}],
        },
        [
            chk("Ax (Bq/g)", "estimate", "0.4300", "the GUM multiplies by the printed ratio of means 3,167 (rounded from 3,1666); the exact product is 0,42995"),
            chk("u_c(Ax) (Bq/g)", "standardUncertainty", "0.0083"),
            chk("u_c(Ax)/Ax", lambda r: str(Decimal(r["standardUncertainty"]) / Decimal(r["estimate"])), "1.93e-2", "the GUM divides its rounded u_c = 0,0083 by 0,4300 (1,93e-2); unrounded 0,008334 / 0,42995 = 1,938e-2"),
        ],
    )
    example(
        "gum-h4-approach2",
        "Measurement of activity, approach 2: mean of the six per-cycle ratios",
        f"{GUM} H.4.3.2, Equations (H.23a) and (H.23b), p. 97",
        {"formula": "AS * mS * R / mx", "quantities": {"AS": std("0.1368", "0.0018"), "mS": std("5.0192", "0.0050"), "mx": std("5.0571", "0.0010"), "R": typea(rr)}},
        [
            chk("Ax (Bq/g)", "estimate", "0.4304"),
            chk("u_c(Ax) (Bq/g)", "standardUncertainty", "0.0084"),
            chk("u_c(Ax)/Ax", lambda r: str(Decimal(r["standardUncertainty"]) / Decimal(r["estimate"])), "1.95e-2"),
        ],
    )


def build_gum_h5_h6():
    daily = ["10.000172", "10.000116", "10.000013", "10.000144", "10.000106", "10.000031", "10.000060", "10.000125", "10.000163", "10.000041"]
    s_jk = [60, 77, 111, 101, 67, 93, 80, 73, 88, 86]
    J, K = 10, 5
    m, s2_daily = mean_var(daily)
    sa2 = K * s2_daily * 10**12
    sb2 = Fraction(sum(Fraction(x) ** 2 for x in s_jk), J)
    var_pooled = ((J - 1) * sa2 + J * (K - 1) * sb2) / (J * K * (J * K - 1)) / 10**12
    example(
        "gum-h5-pooled",
        "Analysis of variance, between-day effect rejected: s(V) from the pooled estimate",
        f"{GUM} H.5.2.5, Equations (H.28a) and (H.28b), Table H.9, pp. 101-102",
        {"formula": "V", "quantities": {"V": std_var(dtext(m), var_pooled, degreesOfFreedom=49)}},
        [chk("V (V)", "estimate", "10.000097"), chk("s(V) (V)", "standardUncertainty", "0.000013", note="the GUM computes from the rounded s_a = 128 uV and s_b = 85 uV", tolerance="1e-6"), chk("nu", B("V", "degreesOfFreedom"), "49")],
    )
    example(
        "gum-h5-between-day",
        "Analysis of variance, between-day effect accepted: s(V) from the ten daily means",
        f"{GUM} H.5.2.6, Equation (H.32), Table H.9, p. 103",
        {"formula": "V", "quantities": {"V": typea(daily)}},
        [chk("V (V)", "estimate", "10.000097"), chk("s(V) (V)", "standardUncertainty", "0.000018"), chk("nu", B("V", "degreesOfFreedom"), "9")],
    )
    d = Fraction(360, 10)
    var_d = Fraction(45, 100) ** 2 / 5 + Fraction(1, 10) ** 2 / 12
    var_dc = Fraction(10, 100) ** 2 / 6 + Fraction(11, 100) ** 2 / 6
    a_b = Fraction(15, 1000) * 36 / 2
    example(
        "gum-h6-hardness",
        "Hardness, Rockwell C: h = 100 - d - Delta_c - Delta_b - Delta_S in Rockwell scale units",
        f"{GUM} H.6.2 to H.6.5, Equations (H.33a) and (H.38), Table H.10, pp. 105-108",
        {
            "formula": "100 - d - dc - db - dS",
            "quantities": {
                "d": std_var("36.0", var_d),
                "dc": std_var(0, var_dc),
                "db": tri(0, dtext(a_b)),
                "dS": std(0, "0.5"),
            },
        },
        [chk("h (Rockwell scale units)", "estimate", "64.0"), chk("u_c^2", "combinedVariance", "0.307"), chk("u_c", "standardUncertainty", "0.55")],
    )


def build_j101():
    ones = {f"X{i}": std(0, 1) for i in range(1, 5)}
    cases = [
        ("j101-table2-additive-gaussian", "Additive model, four standard Gaussian inputs", "Table 2, p. 36", {k: std(0, 1) for k in ones}, "1.96", "3.92"),
        ("j101-table3-additive-rectangular", "Additive model, four rectangular inputs of unit standard deviation", "Table 3, p. 37", {k: std(0, 1) for k in ones}, "1.96", "3.92"),
        ("j101-table4-additive-rectangular-wide", "Additive model, fourth input of standard deviation ten", "Table 4, p. 38", dict({k: std(0, 1) for k in list(ones)[:3]}, X4=std(0, 10)), "1.96", "19.9"),
    ]
    for cid, title, loc, q, k, half in cases:
        u = "10.1" if cid.endswith("wide") else "2.00"
        example(
            cid,
            title + ", GUM uncertainty framework (k = 1.96)",
            f"{J101} 9.2, {loc}",
            {"formula": "X1 + X2 + X3 + X4", "quantities": q, "coverageProbability": "0.95"},
            [
                chk("y", "estimate", "0.00" if u == "2.00" else "0.0"),
                chk("u(y)", "standardUncertainty", u),
                chk("95 % interval low", lo, "-" + half),
                chk("95 % interval high", hi, half),
            ],
        )
    m_r = "100000.000"
    example(
        "j101-table6-mass-calibration",
        "Mass calibration, model (24), GUF1 and GUF2 (mg)",
        f"{J101} 9.3, Tables 5 and 6, pp. 40-41",
        {
            "formula": "(mR + dmR) * (1 + (rhoa - 1.2) * (1 / rhoW - 1 / rhoR)) - 100000",
            "quantities": {
                "mR": std(m_r, "0.050"),
                "dmR": std("1.234", "0.020"),
                "rhoa": rect("1.20", "0.10"),
                "rhoW": rect("8000", "1000"),
                "rhoR": rect("8000", "50"),
            },
            "coverageProbability": "0.95",
        },
        [
            chk("GUF1 delta m (mg)", "estimate", "1.2340"),
            chk("GUF1 u(delta m) (mg)", "standardUncertainty", "0.0539"),
            chk("GUF1 95 % interval low (mg)", lo, "1.1285"),
            chk("GUF1 95 % interval high (mg)", hi, "1.3395"),
            chk("GUF2 delta m (mg)", "secondOrder.estimate", "1.2340"),
            chk("GUF2 u(delta m) (mg)", "secondOrder.standardUncertainty", "0.0750"),
            chk("GUF2 95 % interval low (mg)", so_lo_first, "1.0870", "JCGM 101 forms the interval from the printed u = 0,0750 (1,96 x 0,0750 = 0,1470 gives 1,0870); the unrounded second-order u is 0,07497 (half-width 0,14693 gives 1,08707)"),
            chk("GUF2 95 % interval high (mg)", so_hi_first, "1.3810", "JCGM 101 forms the interval from the printed u = 0,0750 (1,96 x 0,0750 = 0,1470); the unrounded second-order u is 0,07497 (half-width 0,14693)"),
        ],
    )
    for x1, label in (("0.000", "x1 = 0.000"), ("0.010", "x1 = 0.010"), ("0.050", "x1 = 0.050")):
        pub = {
            "0.000": ("0", "0", "50", "50", "[-98, 98]", "[0, 0]", "[-48, 148]"),
            "0.010": ("100", "100", "150", "112", "[-96, 296]", "[-119, 319]", "[-70, 370]"),
            "0.050": ("2500", "500", "2550", "502", "[1520, 3480]", "[1515, 3485]", "[1566, 3534]"),
        }[x1]
        r = example(
            f"j101-table8-comparison-loss-{x1}",
            f"Comparison loss, uncorrelated, {label}, u(x1) = u(x2) = 0.005 (units 1e-6)",
            f"{J101} 9.4.2, Table 8, p. 45, and {G5} 16.3, Table 16.1, p. 108",
            {"formula": "x1^2 + x2^2", "quantities": {"x1": std(x1, "0.005"), "x2": std(0, "0.005")}, "coverageProbability": "0.95"},
            [
                chk("G1 estimate", "estimate", pub[0], scale="1000000"),
                chk("G1 u(delta y)", "standardUncertainty", pub[1], scale="1000000"),
                chk("G1 interval low", lo, {"0.000": "0", "0.010": "-96", "0.050": "1520"}[x1], scale="1000000"),
                chk("G1 interval high", hi, {"0.000": "0", "0.010": "296", "0.050": "3480"}[x1], scale="1000000"),
                chk("G2 estimate (GUM-5:2026 Table 16.1; JCGM 101 Table 8 did not give it)", "secondOrder.estimate", pub[2], scale="1000000"),
                chk("G2 u(delta y)", "secondOrder.standardUncertainty", pub[3], scale="1000000"),
                chk("G2 interval low, centred on y (JCGM 101 Table 8)", so_lo_first, {"0.000": "-98", "0.010": "-119", "0.050": "1515"}[x1], scale="1000000"),
                chk("G2 interval high, centred on y (JCGM 101 Table 8)", so_hi_first, {"0.000": "98", "0.010": "319", "0.050": "3485"}[x1], scale="1000000"),
                chk("G2 interval low, centred on y2 (GUM-5:2026 Table 16.1)", so_lo, {"0.000": "-48", "0.010": "-70", "0.050": "1566"}[x1], scale="1000000", explanation=None if x1 == "0.000" else "GUM-5:2026 forms the interval from the rounded u(delta y) printed in the table (1,96 x 112 and 1,96 x 502); unrounded u2 is 111,8 and 502,5"),
                chk("G2 interval high, centred on y2 (GUM-5:2026 Table 16.1)", so_hi, {"0.000": "148", "0.010": "370", "0.050": "3534"}[x1], scale="1000000", explanation=None if x1 == "0.000" else "same: the printed interval follows from the rounded u(delta y)"),
            ],
        )
    for x1 in ("0.000", "0.010", "0.050"):
        pub = {"0.000": ("0", "0", "[0, 0]"), "0.010": ("100", "100", "[-96, 296]"), "0.050": ("2500", "500", "[1520, 3480]")}[x1]
        example(
            f"j101-table9-comparison-loss-r0.9-{x1}",
            f"Comparison loss, correlated r(x1, x2) = 0.9, x1 = {x1} (GUF column, units 1e-6)",
            f"{J101} 9.4.3, Table 9, p. 48",
            {
                "formula": "x1^2 + x2^2",
                "quantities": {"x1": std(x1, "0.005"), "x2": std(0, "0.005")},
                "correlations": [{"a": "x1", "b": "x2", "r": "0.9"}],
                "coverageProbability": "0.95",
            },
            [
                chk("GUF estimate", "estimate", pub[0], scale="1000000"),
                chk("GUF u(delta y)", "standardUncertainty", pub[1], scale="1000000"),
                chk("GUF interval low", lo, pub[2].split(", ")[0][1:], scale="1000000"),
                chk("GUF interval high", hi, pub[2].split(", ")[1][:-1], scale="1000000"),
            ],
        )


def build_ea():
    s = 5
    r2 = example(
        "ea402-s2",
        "S2: weight of nominal value 10 kg (mg)",
        f"{EA} Supplement 1, S2, pp. 29-31",
        {
            "formula": "mS + mD + dm + mC + B",
            "quantities": {
                "mS": cert(10000005, 45, 2),
                "mD": rect(0, 15),
                "dm": std_var(20, Fraction(625, 3)),
                "mC": rect(0, 10),
                "B": rect(0, 10),
            },
            "coverageFactor": "2",
        },
        [
            chk("m_X (mg)", "estimate", "10000025"),
            chk("u(mS)", B("mS", "standardUncertainty"), "22.5"),
            chk("u(mD)", B("mD", "standardUncertainty"), "8.66"),
            chk("u(dm)", B("dm", "standardUncertainty"), "14.4"),
            chk("u(mC)", B("mC", "standardUncertainty"), "5.77"),
            chk("u(B)", B("B", "standardUncertainty"), "5.77"),
            chk("c(mS)", B("mS", "sensitivity"), "1.0"),
            chk("u_c (mg)", "standardUncertainty", "29.2", "the document adds the rounded contributions (22,5; 8,66; 14,4; 5,77; 5,77 gives 29,24, printed 29,2); unrounded they give 29,26"),
            chk("U (mg)", "expandedUncertainty", "58", "U = 2 x 29,26 = 58,5; the document prints 2 x 29,2 = 58"),
        ],
    )
    example(
        "ea402-s3",
        "S3: nominal 10 kOhm standard resistor (ohm)",
        f"{EA} Supplement 1, S3, pp. 31-34",
        {
            "formula": "(RS + dRD + dRTS) * rC * r - dRTX",
            "quantities": {
                "RS": cert("10000.053", "0.005", 2),
                "dRD": rect("0.020", "0.010"),
                "dRTS": rect(0, "0.00275"),
                "dRTX": rect(0, "0.0055"),
                "rC": tri("1.0000000", "0.000001"),
                "r": typea(["1.0000104", "1.0000107", "1.0000106", "1.0000103", "1.0000105"]),
            },
            "coverageFactor": "2",
        },
        [
            chk("R_X (ohm)", "estimate", "10000.178"),
            chk("u(RS)", B("RS", "standardUncertainty"), "0.0025"),
            chk("u(dRD)", B("dRD", "standardUncertainty"), "0.0058"),
            chk("u(dRTS)", B("dRTS", "standardUncertainty"), "0.0016"),
            chk("u(dRTX)", B("dRTX", "standardUncertainty"), "0.0032"),
            chk("u(rC)", B("rC", "standardUncertainty"), "0.41e-6"),
            chk("u(r)", B("r", "standardUncertainty"), "0.07e-6"),
            chk("c(rC)", B("rC", "sensitivity"), "10000"),
            chk("c(r)", B("r", "sensitivity"), "10000"),
            chk("u_c (ohm)", "standardUncertainty", "0.00833"),
            chk("U (ohm)", "expandedUncertainty", "0.017"),
        ],
    )
    example(
        "ea402-s4",
        "S4: gauge block of nominal length 50 mm (nm, K)",
        f"{EA} Supplement 1, S4, pp. 34-37",
        {
            "formula": "lS + lD + dl + lC - L * (alpha * dT + prod) - lV",
            "quantities": {
                "lS": cert(50000020, 30, 2),
                "lD": tri(0, 30),
                "dl": std_var(-94, Fraction(144, 5)),
                "lC": rect(0, 32),
                "L": std(50000000, 0),
                "alpha": std("0.0000115", 0),
                "dT": rect(0, "0.05"),
                "prod": std_var(0, Fraction(4, 10**12) / 6 * Fraction(1, 4) / 3),
                "lV": rect(0, "6.7"),
            },
            "coverageFactor": "2",
        },
        [
            chk("l_X (nm)", "estimate", "49999926"),
            chk("u(lS)", B("lS", "standardUncertainty"), "15.0"),
            chk("u(lD)", B("lD", "standardUncertainty"), "12.2"),
            chk("u(dl)", B("dl", "standardUncertainty"), "5.37"),
            chk("u(lC)", B("lC", "standardUncertainty"), "18.5"),
            chk("u(dT) (K)", B("dT", "standardUncertainty"), "0.0289"),
            chk("u(prod)", B("prod", "standardUncertainty"), "0.236e-6"),
            chk("u(lV)", B("lV", "standardUncertainty"), "3.87"),
            chk("c(dT) (nm/K)", B("dT", "sensitivity"), "-575"),
            chk("c(prod) (nm)", B("prod", "sensitivity"), "-50e6"),
            chk("c(lV)", B("lV", "sensitivity"), "-1.0"),
            chk("u_c (nm)", "standardUncertainty", "34.3"),
            chk("U (nm)", "expandedUncertainty", "69"),
        ],
    )
    furnace = {
        "formula": "tS + CS * (V1 + V2 + VR) - (CS / CS0) * t0S + tC + tD + tF",
        "quantities": {
            "tS": std("1000.5", "0.10"),
            "CS": std("0.077", 0),
            "CS0": std("0.189", 0),
            "V1": cert(0, "2.0", 2),
            "V2": rect(0, "0.5"),
            "VR": rect(0, 2),
            "t0S": rect(0, "0.1"),
            "tC": cert(0, "0.3", 2),
            "tD": rect(0, "0.3"),
            "tF": rect(0, 1),
        },
        "coverageFactor": "2",
    }
    rf = example(
        "ea402-s5a",
        "S5, stage 1: furnace temperature (degC)",
        f"{EA} Supplement 1, S5, pp. 37-42",
        furnace,
        [
            chk("t_X (degC)", "estimate", "1000.5"),
            chk("u(V1)", B("V1", "standardUncertainty"), "1.00"),
            chk("u(V2)", B("V2", "standardUncertainty"), "0.29"),
            chk("u(VR)", B("VR", "standardUncertainty"), "1.15"),
            chk("u(t0S)", B("t0S", "standardUncertainty"), "0.058"),
            chk("u(tC)", B("tC", "standardUncertainty"), "0.15"),
            chk("u(tD)", B("tD", "standardUncertainty"), "0.173"),
            chk("u(tF)", B("tF", "standardUncertainty"), "0.577"),
            chk("c(V1) (degC/uV)", B("V1", "sensitivity"), "0.077"),
            chk("c(t0S)", B("t0S", "sensitivity"), "-0.407"),
            chk("u_c (degC)", "standardUncertainty", "0.641"),
            chk("U (degC)", "expandedUncertainty", "1.3"),
        ],
    )
    example(
        "ea402-s5b",
        "S5, stage 2: emf of the thermocouple (uV)",
        f"{EA} Supplement 1, S5, pp. 37-42",
        {
            "formula": "ViX + V1 + V2 + VR + VLX + dt / CX - t0X / CX0",
            "quantities": {
                "ViX": std("36248", "1.6"),
                "V1": cert(0, "2.0", 2),
                "V2": rect(0, "0.5"),
                "VR": rect(0, 2),
                "VLX": rect(0, 5),
                "dt": std("-0.5", rf["standardUncertainty"]),
                "CX": std("0.026", 0),
                "CX0": std("0.039", 0),
                "t0X": rect(0, "0.1"),
            },
            "coverageFactor": "2",
        },
        [
            chk("V_X (uV)", "estimate", "36229", note="the document prints the deviation t as 0,5 degC but its own result V_X = 36 229 uV requires -0,5 degC (36248 + 38,5 x (-0,5)); the sign is taken from the arithmetic"),
            chk("u(VLX)", B("VLX", "standardUncertainty"), "2.9"),
            chk("u(dt)", B("dt", "standardUncertainty"), "0.641"),
            chk("c(dt) (uV/degC)", B("dt", "sensitivity"), "38.5"),
            chk("c(t0X)", B("t0X", "sensitivity"), "-25.6"),
            chk("u_c (uV)", "standardUncertainty", "25.0"),
            chk("U (uV)", "expandedUncertainty", "50"),
        ],
    )
    k_s6 = "2"
    r6 = example(
        "ea402-s6",
        "S6: power sensor at 19 GHz",
        f"{EA} Supplement 1, S6, pp. 42-46",
        {
            "formula": "(KS + KD) * (MSr * MXc) / (MSc * MXr) * pCr * pCc * p",
            "quantities": {
                "KS": cert("0.957", "0.011", 2),
                "KD": rect("-0.001", "0.002"),
                "MSr": ush(1, "0.0008"),
                "MSc": ush(1, "0.014"),
                "MXr": ush(1, "0.0008"),
                "MXc": ush(1, "0.0168"),
                "pCr": std_var(1, Fraction(2, 10**6)),
                "pCc": std_var(1, Fraction(2, 10**8)),
                "p": typea(["0.9772", "0.9671", "0.9836"]),
            },
            "coverageFactor": "2",
        },
        [
            chk("K_X", "estimate", "0.933"),
            chk("u(KS)", B("KS", "standardUncertainty"), "0.0055"),
            chk("u(KD)", B("KD", "standardUncertainty"), "0.0012"),
            chk("u(MSr)", B("MSr", "standardUncertainty"), "0.0006"),
            chk("u(MSc)", B("MSc", "standardUncertainty"), "0.0099"),
            chk("u(MXc)", B("MXc", "standardUncertainty"), "0.0119"),
            chk("u(pCr)", B("pCr", "standardUncertainty"), "0.0014"),
            chk("u(pCc)", B("pCc", "standardUncertainty"), "0.0001"),
            chk("u(p)", B("p", "standardUncertainty"), "0.0048"),
            chk("c(KS)", B("KS", "sensitivity"), "0.976"),
            chk("c(MSr)", B("MSr", "sensitivity"), "0.933"),
            chk("c(MSc)", B("MSc", "sensitivity"), "-0.933"),
            chk("c(MXr)", B("MXr", "sensitivity"), "-0.933"),
            chk("c(MXc)", B("MXc", "sensitivity"), "0.933"),
            chk("c(p)", B("p", "sensitivity"), "0.956"),
            chk("U", "expandedUncertainty", "0.032"),
            chk("nu_eff (the document says about 310)", "effectiveDegreesOfFreedom", "310", tolerance="5"),
            chk("u_c", "standardUncertainty", "0.01623", "the printed contributions of S6.11 add to 0,01619 and the raw data give 0,01618: 0,016 23 is not reproducible from either (document inconsistency, 0,3 %)"),
        ],
    )
    example(
        "ea402-s7",
        "S7: coaxial step attenuator at 30 dB (dB)",
        f"{EA} Supplement 1, S7, pp. 46-50",
        {
            "formula": "LS + dLS + LD + LM + LK + Lib - Lia + L0b - L0a",
            "quantities": {
                "LS": typea(["30.033", "30.058", "30.018", "30.052"]),
                "dLS": cert("0.003", "0.005", 2),
                "LD": rect(0, "0.002"),
                "LM": std(0, "0.0198"),
                "LK": rect(0, "0.003"),
                "Lia": rect(0, "0.0005"),
                "Lib": rect(0, "0.0005"),
                "L0a": std(0, "0.002"),
                "L0b": std(0, "0.002"),
            },
            "coverageFactor": "2",
        },
        [
            chk("L_X (dB)", "estimate", "30.043"),
            chk("u(dLS)", B("dLS", "standardUncertainty"), "0.0025"),
            chk("u(LD)", B("LD", "standardUncertainty"), "0.0012"),
            chk("u(LK)", B("LK", "standardUncertainty"), "0.0017"),
            chk("u(Lia)", B("Lia", "standardUncertainty"), "0.0003"),
            chk("u(Lib)", B("Lib", "standardUncertainty"), "0.0003"),
            chk("c(Lia)", B("Lia", "sensitivity"), "-1.0"),
            chk("c(Lib)", B("Lib", "sensitivity"), "1.0"),
            chk("c(L0a)", B("L0a", "sensitivity"), "-1.0"),
            chk("c(L0b)", B("L0b", "sensitivity"), "1.0"),
            chk("nu_eff (the document says about 100)", "effectiveDegreesOfFreedom", "100", tolerance="50"),
            chk("u(LS)", B("LS", "standardUncertainty"), "0.0090", "the document divides the rounded s(LS) = 0,018 by sqrt 4; the readings give s = 0,01827 and u = 0,00913"),
            chk("u_c", "standardUncertainty", "0.0223", "S7.12 prints the contribution of Lib as 0,0019 although u(Lib) = 0,0003 and c = 1,0; with 0,0003 (and u(LS) = 0,00913) the model gives 0,02223"),
            chk("U", "expandedUncertainty", "0.0446", "the document prints U = 2 x the rounded u_c of 0,0223 (which carries the Lib misprint); the model gives 2 x 0,02223 = 0,04446"),
        ],
    )
    example(
        "ea402-s9",
        "S9: hand-held digital multimeter at 100 V DC (V), k = 1.65 as the document derives for a rectangular output",
        f"{EA} Supplement 2, S9, pp. 55-58",
        {
            "formula": "ViX - VS + dViX - dVS",
            "quantities": {"ViX": std("100.1", 0), "VS": cert("100.0", "0.002", 2), "dViX": rect(0, "0.05"), "dVS": rect(0, "0.011")},
            "coverageFactor": "1.65",
        },
        [
            chk("E_X (V)", "estimate", "0.1"),
            chk("u(VS)", B("VS", "standardUncertainty"), "0.001"),
            chk("u(dViX)", B("dViX", "standardUncertainty"), "0.029"),
            chk("u(dVS)", B("dVS", "standardUncertainty"), "0.0064"),
            chk("c(VS)", B("VS", "sensitivity"), "-1.0"),
            chk("c(dViX)", B("dViX", "sensitivity"), "1.0"),
            chk("c(dVS)", B("dVS", "sensitivity"), "-1.0"),
            chk("u_c (V)", "standardUncertainty", "0.030"),
            chk("U (V)", "expandedUncertainty", "0.05"),
        ],
    )
    example(
        "ea402-s10",
        "S10: vernier calliper (um), k = 1.83 as the document derives for a trapezoidal output",
        f"{EA} Supplement 2, S10, pp. 58-64",
        {
            "formula": "liX - lS + LS * alpha * dT + dliX + dlM",
            "quantities": {
                "liX": std(150100, 0),
                "lS": rect(150000, "0.8"),
                "LS": std(150000, 0),
                "alpha": std("0.0000115", 0),
                "dT": rect(0, 2),
                "dliX": rect(0, 25),
                "dlM": rect(0, 50),
            },
            "coverageFactor": "1.83",
        },
        [
            chk("E_X (mm)", "estimate", "0.10", scale="0.001"),
            chk("u(lS) (um)", B("lS", "standardUncertainty"), "0.46"),
            chk("u(dT) (K)", B("dT", "standardUncertainty"), "1.15"),
            chk("u(dliX)", B("dliX", "standardUncertainty"), "14"),
            chk("u(dlM)", B("dlM", "standardUncertainty"), "29"),
            chk("c(lS)", B("lS", "sensitivity"), "-1.0"),
            chk("c(dT) (um/K)", B("dT", "sensitivity"), "1.7"),
            chk("u_c (um)", "standardUncertainty", "32"),
            chk("U (mm)", "expandedUncertainty", "0.06", scale="0.001"),
        ],
    )
    example(
        "ea402-s11",
        "S11: temperature block calibrator at 180 degC (mK), k = 1.81",
        f"{EA} Supplement 2, S11, pp. 64-67",
        {
            "formula": "tS + dtS + dtD - dti + dtR + dtA + dtH + dtV",
            "quantities": {
                "tS": cert(180100, 30, 2),
                "dtS": std(0, 10),
                "dtD": rect(0, 40),
                "dti": rect(0, 50),
                "dtR": rect(0, 100),
                "dtA": rect(0, 250),
                "dtH": rect(0, 50),
                "dtV": rect(0, 30),
            },
            "coverageFactor": "1.81",
        },
        [
            chk("t_X (degC)", "estimate", "180.1", scale="0.001"),
            chk("u(tS) (mK)", B("tS", "standardUncertainty"), "15"),
            chk("u(dtD)", B("dtD", "standardUncertainty"), "23"),
            chk("u(dti)", B("dti", "standardUncertainty"), "29"),
            chk("u(dtR)", B("dtR", "standardUncertainty"), "58"),
            chk("u(dtA)", B("dtA", "standardUncertainty"), "144"),
            chk("u(dtH)", B("dtH", "standardUncertainty"), "29"),
            chk("u(dtV)", B("dtV", "standardUncertainty"), "17"),
            chk("c(dti)", B("dti", "sensitivity"), "-1.0"),
            chk("u_c (mK)", "standardUncertainty", "164"),
            chk("U (degC)", "expandedUncertainty", "0.3", scale="0.001"),
        ],
    )
    volume = {
        "formula": "(ViS + dViS) * (1 + aS * (tS - 20)) * (1 + aW * (tX - tS)) * (1 - bW * (pX - pS))",
        "quantities": {
            "ViS": cert("200.00", "0.2", 2),
            "dViS": rect(0, "0.02"),
            "aS": rect("0.000051", "0.0000005"),
            "tS": rect(15, 2),
            "aW": rect("0.00015", "0.000005"),
            "tX": rect(16, 2),
            "bW": rect("0.00000046", "0.000000005"),
            "pX": rect(500, 50),
            "pS": std(0, 0),
        },
        "coverageFactor": "2",
    }
    r12a = example(
        "ea402-s12a",
        "S12, stage 1: household water meter, volume V_X (l), non-linear model",
        f"{EA} Supplement 2, S12, pp. 67-72",
        volume,
        [
            chk("V_X (l)", "estimate", "199.93"),
            chk("u(ViS)", B("ViS", "standardUncertainty"), "0.10"),
            chk("u(dViS)", B("dViS", "standardUncertainty"), "0.0115"),
            chk("u(aS)", B("aS", "standardUncertainty"), "0.29e-6"),
            chk("u(tS)", B("tS", "standardUncertainty"), "1.15"),
            chk("u(aW)", B("aW", "standardUncertainty"), "2.9e-6"),
            chk("u(tX)", B("tX", "standardUncertainty"), "1.15"),
            chk("u(bW)", B("bW", "standardUncertainty"), "2.9e-9"),
            chk("u(pX)", B("pX", "standardUncertainty"), "29"),
            chk("c(aS)", B("aS", "sensitivity"), "-1000"),
            chk("c(tS)", B("tS", "sensitivity"), "-0.0198"),
            chk("c(aW)", B("aW", "sensitivity"), "200"),
            chk("c(tX)", B("tX", "sensitivity"), "0.0300"),
            chk("c(bW)", B("bW", "sensitivity"), "-1.00e5"),
            chk("c(pX)", B("pX", "sensitivity"), "-9.2e-5"),
            chk("u_c (l)", "standardUncertainty", "0.109"),
        ],
    )
    r12b = example(
        "ea402-s12b",
        "S12, stage 2: relative error e_X of the water meter",
        f"{EA} Supplement 2, S12, pp. 67-72",
        {
            "formula": "(ViX + dV2 - dV1) / VX - 1",
            "quantities": {
                "ViX": std("200.0", 0),
                "dV1": rect(0, "0.1"),
                "dV2": rect(0, "0.1"),
                "VX": std(r12a["estimate"], r12a["standardUncertainty"]),
            },
            "coverageProbability": "0.9545",
        },
        [
            chk("e_X", "estimate", "0.0003"),
            chk("u(dV1)", B("dV1", "standardUncertainty"), "0.058"),
            chk("c(dV1) (1/l)", B("dV1", "sensitivity"), "-5.0e-3"),
            chk("c(dV2) (1/l)", B("dV2", "sensitivity"), "5.0e-3"),
            chk("c(VX) (1/l)", B("VX", "sensitivity"), "-5.0e-3"),
            chk("u(e_X)", "standardUncertainty", "0.68e-3"),
        ],
    )
    example(
        "ea402-s12c",
        "S12, stage 3: mean relative error e_Xav of three runs, k from the t distribution at p = 95.45 %",
        f"{EA} Supplement 2, S12, pp. 67-72",
        {
            "formula": "eX + drep",
            "quantities": {"eX": std("0.001", r12b["standardUncertainty"]), "drep": typea(["0.0007", "0.0005", "-0.0012"])},
            "coverageProbability": "0.9545",
        },
        [
            chk("e_Xav", "estimate", "0.001"),
            chk("u(drep)", B("drep", "standardUncertainty"), "0.60e-3"),
            chk("u(e_Xav)", "standardUncertainty", "0.91e-3"),
            chk("nu_eff (the document truncates to 10)", "effectiveDegreesOfFreedom", "10", note="the document truncates nu_eff = 10,36 to 10 (E2 c); the oracle keeps the real value", tolerance="0.5"),
            chk("k", "coverage.factor", "2.28", note="EA-4/02 E2(c) truncates nu_eff (10,36) to 10 before entering Table E.1, and so does the truncated rule: k = t(10) = 2,284 (the quantile at the real nu_eff would be 2,273)"),
            chk("U", "expandedUncertainty", "2e-3"),
        ],
    )
    t_sub = example(
        "ea402-s13a",
        "S13, temperature sub-budget (um)",
        f"{EA} Supplement 2, S13, pp. 72-78",
        {"formula": "lTA + lTS + lTX + lTR", "quantities": {"lTA": std(0, "0.018"), "lTS": std(0, "0.053"), "lTX": std(0, "0.12"), "lTR": std(0, "0.066")}, "coverageFactor": "2"},
        [chk("u(dlT) (um)", "standardUncertainty", "0.15")],
    )
    example(
        "ea402-s13b",
        "S13: ring gauge of nominal diameter 90 mm (um)",
        f"{EA} Supplement 2, S13, pp. 72-78",
        {
            "formula": "dS + dlm + dl0 + dli + dlT + dlP + dlE + dlA",
            "quantities": {
                "dS": cert("40000.7", "0.2", 2),
                "dlm": typea(["49999.35", "49999.11", "49999.72", "49999.54", "49999.96"]),
                "dl0": std(0, "0.25"),
                "dli": rect(0, "0.375"),
                "dlT": std(0, t_sub["standardUncertainty"]),
                "dlP": std("0.004", "0.0065"),
                "dlE": rect(0, "0.03"),
                "dlA": rect(0, "0.02"),
            },
            "coverageFactor": "2",
        },
        [
            chk("u(dS) (um)", B("dS", "standardUncertainty"), "0.10"),
            chk("u(dli)", B("dli", "standardUncertainty"), "0.22"),
            chk("u(dlE)", B("dlE", "standardUncertainty"), "0.017"),
            chk("u(dlA)", B("dlA", "standardUncertainty"), "0.012"),
            chk("s of the mean of the five readings", B("dlm", "standardUncertainty"), "0.15"),
            chk("c(dS)", B("dS", "sensitivity"), "1.0"),
            chk("d_X (um)", "estimate", "90000.25", "S13.9 prints the mean of the five readings as 49,999 54 mm (exact 49,999 536) and the budget as 49,999 55: the document propagates its rounded 49,999 55"),
            chk("u_c (um)", "standardUncertainty", "0.411", "the printed 0,30 for u(dl) is not sqrt(0,15^2 + 0,25^2) = 0,29; with the printed contributions the sum is 0,414, and 0,411 is reproducible from neither (document inconsistency, about 1 %)"),
            chk("U (um)", "expandedUncertainty", "0.9", "S13.11 prints U = 2 x 0,411 um = 0,9 um; 2 x 0,411 is 0,82 (0,8) and the printed 0,9 would need k = 2,19 (document inconsistency)"),
        ],
    )


TABLE_G2 = {
    "p": ["0.6827", "0.90", "0.95", "0.9545", "0.99", "0.9973"],
    "rows": {
        1: ["1.84", "6.31", "12.71", "13.97", "63.66", "235.80"],
        2: ["1.32", "2.92", "4.30", "4.53", "9.92", "19.21"],
        3: ["1.20", "2.35", "3.18", "3.31", "5.84", "9.22"],
        4: ["1.14", "2.13", "2.78", "2.87", "4.60", "6.62"],
        5: ["1.11", "2.02", "2.57", "2.65", "4.03", "5.51"],
        6: ["1.09", "1.94", "2.45", "2.52", "3.71", "4.90"],
        7: ["1.08", "1.89", "2.36", "2.43", "3.50", "4.53"],
        8: ["1.07", "1.86", "2.31", "2.37", "3.36", "4.28"],
        9: ["1.06", "1.83", "2.26", "2.32", "3.25", "4.09"],
        10: ["1.05", "1.81", "2.23", "2.28", "3.17", "3.96"],
        11: ["1.05", "1.80", "2.20", "2.25", "3.11", "3.85"],
        12: ["1.04", "1.78", "2.18", "2.23", "3.05", "3.76"],
        13: ["1.04", "1.77", "2.16", "2.21", "3.01", "3.69"],
        14: ["1.04", "1.76", "2.14", "2.20", "2.98", "3.64"],
        15: ["1.03", "1.75", "2.13", "2.18", "2.95", "3.59"],
        16: ["1.03", "1.75", "2.12", "2.17", "2.92", "3.54"],
        17: ["1.03", "1.74", "2.11", "2.16", "2.90", "3.51"],
        18: ["1.03", "1.73", "2.10", "2.15", "2.88", "3.48"],
        19: ["1.03", "1.73", "2.09", "2.14", "2.86", "3.45"],
        20: ["1.03", "1.72", "2.09", "2.13", "2.85", "3.42"],
        25: ["1.02", "1.71", "2.06", "2.11", "2.79", "3.33"],
        30: ["1.02", "1.70", "2.04", "2.09", "2.75", "3.27"],
        35: ["1.01", "1.70", "2.03", "2.07", "2.72", "3.23"],
        40: ["1.01", "1.68", "2.02", "2.06", "2.70", "3.20"],
        45: ["1.01", "1.68", "2.01", "2.06", "2.69", "3.18"],
        50: ["1.01", "1.68", "2.01", "2.05", "2.68", "3.16"],
        100: ["1.005", "1.660", "1.984", "2.025", "2.626", "3.077"],
        "inf": ["1.000", "1.645", "1.960", "2.000", "2.576", "3.000"],
    },
}

TABLE_E1 = {
    1: "13.97", 2: "4.53", 3: "3.31", 4: "2.87", 5: "2.65", 6: "2.52", 7: "2.43", 8: "2.37", 9: "2.32", 10: "2.28",
    11: "2.25", 12: "2.23", 13: "2.21", 14: "2.20", 15: "2.18", 16: "2.17", 17: "2.16", 18: "2.15", 19: "2.14", 20: "2.13",
    25: "2.11", 30: "2.09", 35: "2.07", 40: "2.06", 45: "2.06", 50: "2.05", "inf": "2.00",
}


def normal_coverage(k):
    with mpmath.workdps(60):
        return mpmath.nstr(mpmath.erf(mpmath.mpf(k) / mpmath.sqrt(2)), 30)


G2_EXACT_P = {"0.6827": normal_coverage(1), "0.9545": normal_coverage(2), "0.9973": normal_coverage(3)}
G2_EXPLANATIONS = {
    ("35", "0.90"): "the GUM prints 1,70; the quantile is 1,6896, which rounds to 1,69 (a misprint in Table G.2)",
}


def table_cases():
    cases, checks = [], []
    for nu, row in TABLE_G2["rows"].items():
        for p, printed in zip(TABLE_G2["p"], row):
            cid = f"gum-g2-nu{nu}-p{p}"
            exact_p = G2_EXACT_P.get(p, p)
            args = [exact_p] if nu == "inf" else [exact_p, str(nu)]
            cases.append({"id": cid, "fn": "coverageFactor", "args": args})
            checks.append({"id": cid, "source": f"{GUM} Table G.2, p. 78", "label": f"t_p(nu) nu={nu} p={p}" + (" (p = erf(k/sqrt 2), the columns marked a))" if p in G2_EXACT_P else ""), "published": printed, "explanation": G2_EXPLANATIONS.get((str(nu), p))})
    for nu, printed in TABLE_E1.items():
        cid = f"ea402-e1-nu{nu}"
        args = ["0.9545"] if nu == "inf" else ["0.9545", str(nu)]
        cases.append({"id": cid, "fn": "coverageFactor", "args": args})
        checks.append({"id": cid, "source": f"{EA} Table E.1, p. 24", "label": f"k nu={nu} p=0.9545", "published": printed})
    return cases, checks


def get(result, path):
    if callable(path):
        return path(result)
    if path.startswith("budget["):
        sym = path[len("budget[") : path.index("]")]
        field = path.split("].")[1]
        for row in result["budget"]:
            if row["symbol"] == sym:
                return row[field]
        raise KeyError(path)
    cur = result
    for part in path.split("."):
        cur = cur[part]
    return cur


def compare(mine, published, scale=None, tolerance=None):
    m = Decimal(mine)
    if scale is not None:
        m = m * Decimal(scale)
    p = Decimal(published)
    if tolerance is not None:
        ok = abs(m - p) <= Decimal(tolerance)
        return ok, str(m)
    q = Decimal(1).scaleb(p.as_tuple().exponent)
    rounded = m.quantize(q, rounding=decimal.ROUND_HALF_UP)
    return rounded == p, str(rounded)


def write_all():
    build_gum_h1()
    build_gum_h2()
    build_gum_h3()
    build_gum_h4()
    build_gum_h5_h6()
    build_j101()
    build_ea()
    out_checks = []
    for ex in EXAMPLES:
        r = RESULTS[ex["id"]]
        for c in ex["checks"]:
            mine = get(r, c["path"])
            if mine is None:
                raise RuntimeError(f"{ex['id']}: {c['label']}: no value")
            ok, shown = compare(mine, c["published"], c["scale"], c["tolerance"])
            status = "match" if ok else "difference"
            if ok and c["explanation"]:
                status = "match (explanation obsolete)"
            if not ok and not c["explanation"]:
                status = "UNEXPLAINED"
            out_checks.append(
                {
                    "example": ex["id"],
                    "source": ex["source"],
                    "label": c["label"],
                    "published": c["published"],
                    "oracle": shown,
                    "oracleFull": mine if isinstance(mine, str) else str(mine),
                    "scale": c["scale"],
                    "tolerance": c["tolerance"],
                    "status": status,
                    "explanation": c["explanation"],
                    "note": c.get("note"),
                }
            )
    tcases, tchecks = table_cases()
    treqs = [{"op": "statistics.coverageFactor", "input": dict({"coverageProbability": c["args"][0]}, **({"degreesOfFreedom": c["args"][1]} if len(c["args"]) > 1 else {}), degreesOfFreedomRule="truncated")} for c in tcases]
    tlines = [wire.dumps_request(r) for r in treqs]
    touts = [wire.handle_text(l) for l in tlines]
    for c, o, tc in zip(tcases, touts, tchecks):
        mine = o["result"]["coverageFactor"]
        ok, shown = compare(mine, tc["published"])
        status = "match" if ok else "difference"
        expl = tc.get("explanation")
        if not ok:
            status = "difference" if expl else "UNEXPLAINED"
        elif expl:
            status = "match (explanation obsolete)"
        out_checks.append({"example": tc["id"], "source": tc["source"], "label": tc["label"], "published": tc["published"], "oracle": shown, "oracleFull": mine, "scale": None, "tolerance": None, "status": status, "explanation": expl})
    (HERE / "cases").mkdir(exist_ok=True)
    (HERE / "expected").mkdir(exist_ok=True)
    with open(HERE / "cases" / "published.jsonl", "w") as f, open(HERE / "expected" / "published.jsonl", "w") as g:
        for ex in EXAMPLES:
            case = {k: v for k, v in ex["case"].items() if k != "id"}
            line = wire.dumps_request(wire.case_to_request(case, {}))
            out = wire.handle_text(line)
            if not out["ok"]:
                raise RuntimeError(f"{ex['id']}: {out['error']}")
            f.write(line + "\n")
            g.write(json.dumps(dict({"id": ex["id"]}, **out), separators=(",", ":")) + "\n")
            if wire.SIDE.get("secondOrder"):
                SIDES[ex["id"]] = dict(wire.SIDE["secondOrder"])
    with open(HERE / "cases" / "published-tables.jsonl", "w") as f, open(HERE / "expected" / "published-tables.jsonl", "w") as g:
        for c, line, o in zip(tcases, tlines, touts):
            f.write(line + "\n")
            g.write(json.dumps(dict({"id": c["id"]}, **o), separators=(",", ":")) + "\n")
    with open(HERE / "expected" / "published-second-order-stability.jsonl", "w") as h:
        for name, side in SIDES.items():
            h.write(json.dumps(dict({"id": name}, **side), separators=(",", ":")) + "\n")
    meta = [{"id": ex["id"], "title": ex["title"], "source": ex["source"], "note": ex["note"]} for ex in EXAMPLES]
    with open(HERE / "expected" / "published-checks.json", "w") as f:
        json.dump({"examples": meta, "checks": out_checks}, f, indent=1)
    counts = {}
    for c in out_checks:
        counts[c["status"]] = counts.get(c["status"], 0) + 1
    print(len(EXAMPLES), "examples", len(tcases), "table cells", counts)
    for c in out_checks:
        if c["status"] in ("UNEXPLAINED", "match (explanation obsolete)"):
            print(c["status"], c["example"], c["label"], "published", c["published"], "oracle", c["oracle"], "full", c["oracleFull"][:30])


if __name__ == "__main__":
    write_all()
