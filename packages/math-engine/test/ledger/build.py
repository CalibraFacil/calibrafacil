"""Writes ledger.json: published worked examples the project did not write,
each printed figure a check with its classification.

    python3 packages/math-engine/test/ledger/build.py <strd-dir> [<strd-linear-dir>]

<strd-dir> holds the NIST StRD univariate files (*.dat, public domain, from
https://www.itl.nist.gov/div898/strd/univ/data/), and <strd-linear-dir> (the
same directory when absent) the linear regression ones (from
https://www.itl.nist.gov/div898/strd/lls/data/; the engine's own copy is
rust/crates/engine/src/calc/tests/strd/). Everything else is
transcribed here from the publication, with the clause and page.

A check names the request (by index in its example), the figure of the
engine's result (`figure`, a path; `ciui:<symbol>` is |c_i|·u_i of that
budget line, the "u_i(y)" column of a budget table; `budget:<symbol>:<member>`
a member of that line), the figure as printed, how the two are compared
(`rounded`: the engine's figure is within half a unit of the printed one's
last digit; `above`: the engine's figure exceeds the printed bound, for a
table that prints ">500"), and the outcome:

- `reproduced`: the engine's figure agrees with the printed one;
- `defect`: a defect of the publication, documented in `note` (what is
  wrong and how it is known), and the engine's figure does not agree;
- `unexplained`: a difference with no explanation (the target is none).

test/ledger.test.ts runs every request through the module and holds each
check to its outcome.
"""

import json
import re
import sys
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent

SOURCES = [
    {
        "id": "strd",
        "title": "NIST Statistical Reference Datasets, univariate summary statistics",
        "citation": "NIST StRD, https://www.itl.nist.gov/div898/strd/univ/ (certified values computed with 500-digit arithmetic, given to 15 significant digits)",
    },
    {
        "id": "m3003",
        "title": "UKAS M3003, The expression of uncertainty and confidence in measurement, edition 6 (2024), Appendix K",
        "citation": "UKAS M3003 ed. 6, Appendix K (c): 'These examples may also be used for the purpose of software validation'",
    },
    {
        "id": "gum6",
        "title": "JCGM GUM-6:2020, Developing and using measurement models",
        "citation": "JCGM GUM-6:2020, 10.5, example 'Calibrated resistors in series', pp. 36-37",
    },
    {
        "id": "jcgm101",
        "title": "JCGM 101:2008, Propagation of distributions using a Monte Carlo method",
        "citation": "JCGM 101:2008, 6.4.3.4, example of a rectangular distribution with inexactly prescribed limits, p. 21",
    },
    {
        "id": "gum",
        "title": "JCGM 100:2008 (GUM), Annex H.2 and H.3",
        "citation": "JCGM 100:2008, H.2 Simultaneous resistance and reactance measurement, Tables H.2 and H.3, pp. 86-87; H.3 Calibration of a thermometer, Table H.6 and H.3.3 to H.3.4, pp. 89-92",
    },
    {
        "id": "strdlinear",
        "title": "NIST Statistical Reference Datasets, linear regression",
        "citation": "NIST StRD, https://www.itl.nist.gov/div898/strd/lls/ (Norris, Pontius, NoInt1, NoInt2, Filip, Longley, Wampler1 to 5; certified values computed with 500-digit arithmetic, given to 15 significant digits)",
    },
    {
        "id": "quam",
        "title": "Eurachem/CITAC Guide CG 4, Quantifying Uncertainty in Analytical Measurement, third edition (QUAM:2012.P1), Appendix A",
        "citation": "QUAM:2012.P1, Example A1, Preparation of a calibration standard, Table A1.1, p. 35",
    },
    {
        "id": "tn1900",
        "title": "NIST Technical Note 1900, Simple Guide for Evaluating and Expressing the Uncertainty of NIST Measurement Results (Possolo, 2015)",
        "citation": "NIST TN 1900, Example E4 Pitot tube, pp. 32-33",
    },
    {
        "id": "emue",
        "title": "EMPIR 17NRM05, Good practice in evaluating measurement uncertainty: Compendium of examples (van der Veen and Cox, eds., 2021)",
        "citation": "EMUE Compendium, 3.5 Simple additive model: calculation of the molar mass of phenol, pp. 12-14",
    },
    {
        "id": "cg18",
        "title": "EURAMET Calibration Guide No. 18, Guidelines on the calibration of non-automatic weighing instruments, version 4.0 (11/2015)",
        "citation": "EURAMET cg-18 v4.0, example H1 (H1.3/A option 1 with the alternative buoyancy contribution of 7.1.2-5e, and H1.4/A), pp. 63 and 66; the regression of C2.2-16a and C2.2-16c",
    },
]


def strd(directory):
    examples = []
    for name in ["NumAcc1", "NumAcc2", "NumAcc3", "NumAcc4", "Michelso", "Mavro", "Lew", "Lottery", "PiDigits"]:
        lines = (Path(directory) / f"{name}.dat").read_text().splitlines()
        mean = sd = None
        for line in lines[:60]:
            found = re.search(r"Sample Mean\s+ybar:\s+(\S+)", line)
            if found:
                mean = found.group(1)
            found = re.search(r"Sample Standard Deviation.*s:\s+(\S+)", line)
            if found:
                sd = found.group(1)
        start = next(i for i, line in enumerate(lines) if re.match(r"^Data:\s+Y", line))
        data = [line.strip() for line in lines[start + 1 :] if re.match(r"^[-+]?[0-9][0-9.eE+-]*$", line.strip())]
        examples.append(
            {
                "id": f"strd-{name}",
                "source": "strd",
                "where": f"{name}.dat, certified values",
                "title": f"{name}: {len(data)} observations",
                "requests": [{"op": "uncertainty.typeA", "input": {"observations": data}}],
                "checks": [
                    {"label": "sample mean", "request": 0, "figure": "mean", "printed": mean, "compare": "rounded", "outcome": "reproduced"},
                    {"label": "sample standard deviation", "request": 0, "figure": "sampleStandardDeviation", "printed": sd, "compare": "rounded", "outcome": "reproduced"},
                ],
            }
        )
    return examples


def std(est, u):
    return {"estimate": est, "uncertainty": {"kind": "standard", "standardUncertainty": u}}


def rect(a, est="0"):
    return {"estimate": est, "uncertainty": {"kind": "rectangular", "halfWidth": a}}


def m3003():
    k1_quantities = {
        "RS": {"estimate": "0", "uncertainty": {"kind": "normal", "expandedUncertainty": "0.5", "coverageFactor": "2"}},
        "dRD": rect("0.5"),
        "dt": rect("0.1"),
        "VS": rect("0.2"),
        "VX": rect("0.2"),
        "rep": {"uncertainty": {"kind": "typeA", "observations": ["10.4", "10.7", "10.6", "10.3", "10.5"]}},
    }
    k1 = {
        "id": "m3003-k1",
        "source": "m3003",
        "where": "K.1, K.1.7 to K.1.9, pp. 56-57",
        "title": "10 kΩ resistor by voltage intercomparison; the budget in ppm of R_X, the reported value in ohms",
        "requests": [
            {"op": "model.evaluate", "input": {"formula": "RS + dRD + 2.5*dt + VS + VX + rep", "quantities": k1_quantities, "coverageFactor": "2"}},
            {"op": "uncertainty.typeA", "input": {"observations": ["10.4", "10.7", "10.6", "10.3", "10.5"]}},
            {
                "op": "model.evaluate",
                "input": {"formula": "10000*(1 + (RS + dRD + 2.5*dt + VS + VX + rep)/1000000)", "quantities": k1_quantities, "coverageFactor": "2"},
            },
        ],
        "checks": [
            {"label": "mean departure from unity (ppm)", "request": 1, "figure": "mean", "printed": "10.50", "compare": "rounded", "outcome": "reproduced"},
            {"label": "s(R_X) (ppm)", "request": 1, "figure": "sampleStandardDeviation", "printed": "0.158", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_rep(R_X) = s/√5 (ppm)", "request": 1, "figure": "standardUncertainty", "printed": "0.0707", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(R_X), R_S (ppm)", "request": 0, "figure": "ciui:RS", "printed": "0.25", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(R_X), drift (ppm)", "request": 0, "figure": "ciui:dRD", "printed": "0.289", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(R_X), temperature (ppm)", "request": 0, "figure": "ciui:dt", "printed": "0.144", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(R_X), voltmeter across R_S (ppm)", "request": 0, "figure": "ciui:VS", "printed": "0.115", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(R_X), voltmeter across R_X (ppm)", "request": 0, "figure": "ciui:VX", "printed": "0.115", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(R_X), repeatability (ppm)", "request": 0, "figure": "ciui:rep", "printed": "0.071", "compare": "rounded", "outcome": "reproduced"},
            {"label": "ν_i, repeatability", "request": 0, "figure": "budget:rep:degreesOfFreedom", "printed": "4", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_c(R_X) (ppm)", "request": 0, "figure": "combinedStandardUncertainty", "printed": "0.445", "compare": "rounded", "outcome": "reproduced"},
            {"label": "ν_eff (printed >500)", "request": 0, "figure": "effectiveDegreesOfFreedom", "printed": "500", "compare": "above", "outcome": "reproduced"},
            {"label": "U_95(R_X) (ppm)", "request": 0, "figure": "expandedUncertainty", "printed": "0.891", "compare": "rounded", "outcome": "reproduced"},
            {"label": "R_X (Ω)", "request": 2, "figure": "value", "printed": "10000.1050", "compare": "rounded", "outcome": "reproduced"},
            {"label": "U(R_X) (Ω)", "request": 2, "figure": "expandedUncertainty", "printed": "0.0089", "compare": "rounded", "outcome": "reproduced"},
        ],
    }
    k4_quantities = {
        "WS": {"estimate": "10000005", "uncertainty": {"kind": "normal", "expandedUncertainty": "30", "coverageFactor": "2"}},
        "dW": std("20", "0"),
        "DS": rect("30"),
        "dId": {"estimate": "0", "uncertainty": {"kind": "triangular", "halfWidth": "10"}},
        "dC": rect("3"),
        "dAb": rect("10"),
        "dWr": {"estimate": "0", "degreesOfFreedom": "9", "uncertainty": {"kind": "typeA", "standardDeviation": "8.7", "averagedReadings": "3"}},
    }
    k4 = {
        "id": "m3003-k4",
        "source": "m3003",
        "where": "K.4, K.4.7 to K.4.11, pp. 61-62",
        "title": "10 kg weight of OIML class M1 against an F2 standard, in mg; repeatability from an earlier test of 10 comparisons, the result the mean of 3 (contract 1.2's Type A source by its standard deviation)",
        "requests": [{"op": "model.evaluate", "input": {"formula": "WS + dW + DS + dId + dC + dAb + dWr", "quantities": k4_quantities, "coverageFactor": "2"}}],
        "checks": [
            {"label": "u_rep(δW_r) = 8.7/√3, text (mg)", "request": 0, "figure": "ciui:dWr", "printed": "5.0", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(W_X), standard (mg)", "request": 0, "figure": "ciui:WS", "printed": "15.0", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(W_X), drift (mg)", "request": 0, "figure": "ciui:DS", "printed": "17.32", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(W_X), digital rounding (mg)", "request": 0, "figure": "ciui:dId", "printed": "4.08", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(W_X), non-linearity (mg)", "request": 0, "figure": "ciui:dC", "printed": "1.73", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(W_X), air buoyancy (mg)", "request": 0, "figure": "ciui:dAb", "printed": "5.77", "compare": "rounded", "outcome": "reproduced"},
            {"label": "u_i(W_X), repeatability, table (mg)", "request": 0, "figure": "ciui:dWr", "printed": "5.02", "compare": "rounded", "outcome": "reproduced"},
            {"label": "ν_i, repeatability, table", "request": 0, "figure": "budget:dWr:degreesOfFreedom", "printed": "9", "compare": "rounded", "outcome": "reproduced"},
            {
                "label": "ν of the repeatability test, text of K.4.7",
                "request": 0,
                "figure": "budget:dWr:degreesOfFreedom",
                "printed": "10",
                "compare": "rounded",
                "outcome": "defect",
                "note": "K.4.7 says 'm = 10 comparisons ... with ν = (m − 1) = 10 degrees of freedom': m − 1 is 9, which is what the summary table of K.4.10 prints; the text's 10 is a slip (the request states 9, the table's figure)",
            },
            {"label": "u_c(W_X) (mg)", "request": 0, "figure": "combinedStandardUncertainty", "printed": "24.56", "compare": "rounded", "outcome": "reproduced"},
            {"label": "ν_eff (printed >500)", "request": 0, "figure": "effectiveDegreesOfFreedom", "printed": "500", "compare": "above", "outcome": "reproduced"},
            {"label": "U(W_X) (mg)", "request": 0, "figure": "expandedUncertainty", "printed": "49.12", "compare": "rounded", "outcome": "reproduced"},
            {"label": "W_X (mg; 10 000.025 g)", "request": 0, "figure": "value", "printed": "10000025", "compare": "rounded", "outcome": "reproduced"},
        ],
    }
    return [k1, k4]


def gum6():
    quantities = {"RS": std("1000", "0.1")}
    measurands = []
    independent = {}
    for i in range(1, 11):
        quantities[f"a{i}"] = std("1", "0")
        measurands.append({"name": f"R{i}", "formula": f"a{i}*RS"})
        independent[f"R{i}"] = std("1000", "0.1")
    total = "+".join(f"R{i}" for i in range(1, 11))
    measurands.append({"name": "Rref", "formula": total})
    return [
        {
            "id": "gum6-10.5",
            "source": "gum6",
            "where": "10.5.3, EXAMPLE Calibrated resistors in series, pp. 36-37",
            "title": "Ten 1 kΩ resistors calibrated against one standard, u(R_S) = 100 mΩ, in series: the results share the standard",
            "requests": [
                {"op": "model.evaluateJoint", "options": {"secondOrder": False}, "input": {"quantities": quantities, "measurands": measurands, "coverageFactor": "2"}},
                {"op": "model.evaluate", "options": {"secondOrder": False}, "input": {"formula": total, "quantities": independent, "coverageFactor": "2"}},
            ],
            "checks": [
                {"label": "u(R_ref), the correlation taken into account (Ω)", "request": 0, "figure": "measurands[10].combinedStandardUncertainty", "printed": "1", "compare": "rounded", "outcome": "reproduced"},
                {"label": "r(R_i, R_j) ≈ 1", "request": 0, "figure": "correlation[0][1]", "printed": "1", "compare": "rounded", "outcome": "reproduced"},
                {
                    "label": "u(R_ref) taking no account of correlation, 'which is incorrect' (Ω)",
                    "request": 1,
                    "figure": "combinedStandardUncertainty",
                    "printed": "0.32",
                    "compare": "rounded",
                    "outcome": "reproduced",
                },
            ],
        }
    ]


def jcgm101():
    return [
        {
            "id": "jcgm101-6.4.3",
            "source": "jcgm101",
            "where": "6.4.3.4, EXAMPLE, p. 21",
            "title": "10.0 V ± 0.1 V whose half-width is itself a rounded figure: a curvilinear trapezoid with d = 0.05 V",
            "requests": [
                {"op": "uncertainty.typeB", "input": {"kind": "curvilinearTrapezoid", "limits": {"lower": "9.9", "upper": "10.1"}, "limitHalfWidth": "0.05"}},
                {"op": "uncertainty.typeB", "input": {"kind": "rectangular", "limits": {"lower": "9.9", "upper": "10.1"}}},
            ],
            "checks": [
                {"label": "u²(x) (V²)", "request": 0, "figure": "variance", "printed": "0.0036", "compare": "rounded", "outcome": "reproduced"},
                {"label": "u(x), inexact limits (V)", "request": 0, "figure": "standardUncertainty", "printed": "0.060", "compare": "rounded", "outcome": "reproduced"},
                {"label": "u(x), exact limits (V)", "request": 1, "figure": "standardUncertainty", "printed": "0.058", "compare": "rounded", "outcome": "reproduced"},
            ],
        }
    ]


def gum_h2():
    V = ["5.007", "4.994", "5.005", "4.990", "4.999"]
    current = ["19.663", "19.639", "19.640", "19.685", "19.678"]
    phase = ["1.0456", "1.0438", "1.0468", "1.0428", "1.0433"]
    quantities = {
        "V": {"uncertainty": {"kind": "typeA", "observations": V}},
        "I": {"uncertainty": {"kind": "typeA", "observations": current}},
        "phi": {"uncertainty": {"kind": "typeA", "observations": phase}},
    }
    measurands = [{"name": "R", "formula": "1000*V/I*cos(phi)"}, {"name": "X", "formula": "1000*V/I*sin(phi)"}, {"name": "Z", "formula": "1000*V/I"}]
    sample = [
        {"kind": "covariance", "between": ["V", "I"], "value": "-1.08e-5"},
        {"kind": "covariance", "between": ["V", "phi"], "value": "2.07e-6"},
        {"kind": "covariance", "between": ["I", "phi"], "value": "-4.595e-6"},
    ]
    printed_r = [
        {"kind": "correlation", "between": ["V", "I"], "value": "-0.36"},
        {"kind": "correlation", "between": ["V", "phi"], "value": "0.86"},
        {"kind": "correlation", "between": ["I", "phi"], "value": "-0.65"},
    ]
    base = {"quantities": quantities, "measurands": measurands, "coverageFactor": "2"}
    note_r = "Table H.2 prints the correlation coefficients to two decimals (-0,36, 0,86, -0,65); with them u_c(R) is 0,0704. With the exact sample covariances of the five sets (Equation (17) in 5.2.3), the first request, it is 0,0712, the printed figure"
    note_x = "Table H.3 prints 0,295, which is approach 2's figure (Table H.4: 0,2955 from the five unrounded per-set values); Equation (16) with the exact sample covariances gives 0,2956. The GUM itself says the two approaches differ by second-order terms (H.2.4)"
    return [
        {
            "id": "gum-h2-joint",
            "source": "gum",
            "where": "H.2.3, Tables H.2 and H.3, pp. 86-87",
            "title": "R, X and Z from five sets of simultaneous observations of V, I and φ, evaluated together with the correlation of the results",
            "requests": [
                {"op": "model.evaluateJoint", "options": {"secondOrder": False}, "input": dict(base, relationships=sample)},
                {"op": "model.evaluateJoint", "options": {"secondOrder": False}, "input": dict(base, relationships=printed_r)},
            ],
            "checks": [
                {"label": "R (Ω)", "request": 0, "figure": "measurands[0].value", "printed": "127.732", "compare": "rounded", "outcome": "reproduced"},
                {"label": "X (Ω)", "request": 0, "figure": "measurands[1].value", "printed": "219.847", "compare": "rounded", "outcome": "reproduced"},
                {"label": "Z (Ω)", "request": 0, "figure": "measurands[2].value", "printed": "254.260", "compare": "rounded", "outcome": "reproduced"},
                {"label": "u_c(R) (Ω)", "request": 0, "figure": "measurands[0].combinedStandardUncertainty", "printed": "0.071", "compare": "rounded", "outcome": "reproduced"},
                {"label": "u_c(R) from the printed correlations (Ω)", "request": 1, "figure": "measurands[0].combinedStandardUncertainty", "printed": "0.071", "compare": "rounded", "outcome": "defect", "note": note_r},
                {"label": "u_c(X) (Ω)", "request": 0, "figure": "measurands[1].combinedStandardUncertainty", "printed": "0.295", "compare": "rounded", "outcome": "defect", "note": note_x},
                {"label": "u_c(Z) (Ω)", "request": 0, "figure": "measurands[2].combinedStandardUncertainty", "printed": "0.236", "compare": "rounded", "outcome": "reproduced"},
                {"label": "r(R, X)", "request": 0, "figure": "correlation[0][1]", "printed": "-0.588", "compare": "rounded", "outcome": "reproduced"},
                {"label": "r(R, Z)", "request": 0, "figure": "correlation[0][2]", "printed": "-0.485", "compare": "rounded", "outcome": "reproduced"},
                {"label": "r(X, Z)", "request": 0, "figure": "correlation[1][2]", "printed": "0.993", "compare": "rounded", "outcome": "reproduced"},
            ],
        }
    ]


def strd_linear(directory):
    """NIST StRD linear regression: the model from the set's name, the data
    after the last `Data:` line, the certified parameters, their standard
    deviations, the residual standard deviation and R²."""
    models = {
        "Norris": {"kind": "polynomial", "degree": 1},
        "Pontius": {"kind": "polynomial", "degree": 2},
        "NoInt1": {"kind": "polynomial", "degree": 1, "intercept": False},
        "NoInt2": {"kind": "polynomial", "degree": 1, "intercept": False},
        "Filip": {"kind": "polynomial", "degree": 10},
        "Longley": {"kind": "linear", "regressors": 6},
        "Wampler1": {"kind": "polynomial", "degree": 5},
        "Wampler2": {"kind": "polynomial", "degree": 5},
        "Wampler3": {"kind": "polynomial", "degree": 5},
        "Wampler4": {"kind": "polynomial", "degree": 5},
        "Wampler5": {"kind": "polynomial", "degree": 5},
    }

    def number(token):
        token = token.lstrip("+").rstrip(".")
        if token.startswith("-."):
            return "-0." + token[2:]
        if token.startswith("."):
            return "0." + token[1:]
        return token

    examples = []
    for name, model in models.items():
        lines = (Path(directory) / f"{name}.dat").read_text().splitlines()
        parameters = []
        residual = r_squared = None
        for index, line in enumerate(lines):
            fields = line.split()
            if len(fields) == 3 and re.fullmatch(r"B\d+", fields[0]):
                parameters.append((fields[0], fields[1], fields[2]))
            if line.strip().startswith("Standard Deviation") and "Residual" in lines[index - 1]:
                residual = fields[-1]
            if line.strip().startswith("R-Squared"):
                r_squared = fields[-1]
        start = max(i for i, line in enumerate(lines) if line.startswith("Data:"))
        rows = [[number(t) for t in line.split()] for line in lines[start + 1 :] if line.strip()]
        if model["kind"] == "linear":
            points = [{"regressors": row[1:], "y": row[0]} for row in rows]
        else:
            points = [{"x": row[1], "y": row[0]} for row in rows]
        def plain(text):
            # NIST writes 0.429796848199937E-03: the same digits in plain
            # notation, so that the comparison's last printed digit is the
            # certified one.
            return format(Decimal(text), "f")

        checks = []
        parameters = [(label, plain(value), plain(deviation)) for label, value, deviation in parameters]
        residual = plain(residual)
        r_squared = plain(r_squared)
        for position, (label, value, deviation) in enumerate(parameters):
            checks.append({"label": label, "request": 0, "figure": f"parameters[{position}].value", "printed": value, "compare": "rounded", "outcome": "reproduced"})
            checks.append({"label": f"s({label})", "request": 0, "figure": f"parameters[{position}].standardUncertainty", "printed": deviation, "compare": "rounded", "outcome": "reproduced"})
        checks.append({"label": "residual standard deviation", "request": 0, "figure": "residualStandardDeviation", "printed": residual, "compare": "rounded", "outcome": "reproduced"})
        checks.append({"label": "R²", "request": 0, "figure": "rSquared", "printed": r_squared, "compare": "rounded", "outcome": "reproduced"})
        examples.append(
            {
                "id": f"strd-{name}",
                "source": "strdlinear",
                "where": f"{name}.dat, certified values",
                "title": f"{name}: {len(rows)} observations, {len(parameters)} parameters",
                "requests": [{"op": "curve.fit", "input": {"model": model, "points": points}}],
                "checks": checks,
            }
        )
    return examples


def gum_h3():
    readings = ["21.521", "22.012", "22.512", "23.003", "23.507", "23.999", "24.513", "25.002", "25.503", "26.010", "26.511"]
    corrections = ["-0.171", "-0.169", "-0.166", "-0.159", "-0.164", "-0.165", "-0.156", "-0.157", "-0.159", "-0.161", "-0.160"]
    points = [{"x": t, "y": b} for t, b in zip(readings, corrections)]
    fit = {
        "model": {"kind": "polynomial", "degree": 1, "center": "20"},
        "points": points,
        "evaluateAt": ["30"] + readings,
        "parameterNames": ["y1", "y2"],
        "observationPrefix": "b",
    }
    predicted = ["-0.1679", "-0.1668", "-0.1657", "-0.1646", "-0.1635", "-0.1625", "-0.1614", "-0.1603", "-0.1592", "-0.1581", "-0.1570"]
    checks = [
        {"label": "y1 (°C)", "request": 0, "figure": "parameters[0].value", "printed": "-0.1712", "compare": "rounded", "outcome": "reproduced"},
        {"label": "s(y1) (°C)", "request": 0, "figure": "parameters[0].standardUncertainty", "printed": "0.0029", "compare": "rounded", "outcome": "reproduced"},
        {"label": "y2", "request": 0, "figure": "parameters[1].value", "printed": "0.00218", "compare": "rounded", "outcome": "reproduced"},
        {"label": "s(y2)", "request": 0, "figure": "parameters[1].standardUncertainty", "printed": "0.00067", "compare": "rounded", "outcome": "reproduced"},
        {"label": "r(y1, y2)", "request": 0, "figure": "correlation[0][1]", "printed": "-0.930", "compare": "rounded", "outcome": "reproduced"},
        {"label": "s (°C)", "request": 0, "figure": "residualStandardDeviation", "printed": "0.0035", "compare": "rounded", "outcome": "reproduced"},
        {"label": "b(30 °C) (°C)", "request": 0, "figure": "predictions[0].value", "printed": "-0.1494", "compare": "rounded", "outcome": "reproduced"},
        {"label": "u_c[b(30 °C)] (°C)", "request": 0, "figure": "predictions[0].standardUncertainty", "printed": "0.0041", "compare": "rounded", "outcome": "reproduced"},
    ]
    for k, value in enumerate(predicted, start=1):
        checks.append({"label": f"b(t_{k}) (°C)", "request": 0, "figure": f"predictions[{k}].value", "printed": value, "compare": "rounded", "outcome": "reproduced"})
    return [
        {
            "id": "gum-h3",
            "source": "gum",
            "where": "H.3.3 and H.3.4, Table H.6, pp. 90-92",
            "title": "Calibration of a thermometer: a straight line fitted by least squares, t0 = 20 °C, and the predicted correction at 30 °C",
            "requests": [{"op": "curve.fit", "input": fit}],
            "checks": checks,
        }
    ]


def quam_a1():
    quantities = {
        "m": std("100.28", "0.05"),
        "P": std("0.9999", "0.000058"),
        "V": std("100.0", "0.07"),
    }
    return [
        {
            "id": "quam-a1",
            "source": "quam",
            "where": "Example A1, Summary and Table A1.1, p. 35",
            "title": "Cadmium calibration standard, c = 1000·m·P/V, from the values and standard uncertainties of Table A1.1",
            "requests": [{"op": "model.evaluate", "options": {"secondOrder": False}, "input": {"formula": "1000*m*P/V", "quantities": quantities, "coverageFactor": "2"}}],
            "checks": [
                {"label": "c(Cd) (mg/L)", "request": 0, "figure": "value", "printed": "1002.7", "compare": "rounded", "outcome": "reproduced"},
                {"label": "u_c(c(Cd)) (mg/L)", "request": 0, "figure": "combinedStandardUncertainty", "printed": "0.9", "compare": "rounded", "outcome": "reproduced"},
            ],
        }
    ]


def tn1900_e4():
    quantities = {
        "D": std("1993", "12.5"),
        "p": std("101400", "1050"),
        "T": std("292.8", "0.055"),
    }
    note = "The printed v = 40.64 m/s and u(v) = 0.25 m/s satisfy v = √(Δ·R_s·T/p): the equation the example states, v = √(2Δ·R_s·T/p) (Bernoulli's, v = √(2Δ/ρ) with ρ = p/(R_s·T)), gives 57.48 m/s and 0.35 m/s, √2 times as much, at the stated Δ = 1.993 kPa. The second request, the equation without the factor 2, reproduces both printed figures, so they were computed so (or with half the stated Δ)"
    model = lambda formula: {"op": "model.evaluate", "options": {"secondOrder": False}, "input": {"formula": formula, "quantities": quantities, "coverageFactor": "2"}}
    return [
        {
            "id": "tn1900-e4",
            "source": "tn1900",
            "where": "E4, p. 33",
            "title": "Pitot tube, R_s = 287.058 J/(kg K); the standard uncertainties are half the printed expanded ones, as the example takes them",
            "requests": [model("sqrt(2*D*287.058*T/p)"), model("sqrt(D*287.058*T/p)")],
            "checks": [
                {"label": "v (m/s), the equation as printed", "request": 0, "figure": "value", "printed": "40.64", "compare": "rounded", "outcome": "defect", "note": note},
                {"label": "u(v) (m/s), the equation as printed", "request": 0, "figure": "combinedStandardUncertainty", "printed": "0.25", "compare": "rounded", "outcome": "defect", "note": note},
                {"label": "v (m/s), without the factor 2", "request": 1, "figure": "value", "printed": "40.64", "compare": "rounded", "outcome": "reproduced"},
                {"label": "u(v) (m/s), without the factor 2", "request": 1, "figure": "combinedStandardUncertainty", "printed": "0.25", "compare": "rounded", "outcome": "reproduced"},
            ],
        }
    ]


def emue_phenol():
    quantities = {
        "C": {"estimate": "12.0106", "uncertainty": {"kind": "rectangular", "limits": {"lower": "12.0096", "upper": "12.0116"}}},
        "H": {"estimate": "1.007975", "uncertainty": {"kind": "rectangular", "limits": {"lower": "1.00784", "upper": "1.00811"}}},
        "O": {"estimate": "15.9994", "uncertainty": {"kind": "rectangular", "limits": {"lower": "15.99903", "upper": "15.99977"}}},
    }
    note = "The compendium reports the Monte Carlo method's mean and standard deviation (M = 100 000); the GUM uncertainty framework's estimate and u_c, which the engine computes exactly, agree with them to the printed digits"
    return [
        {
            "id": "emue-phenol",
            "source": "emue",
            "where": "3.5, p. 14",
            "title": "Molar mass of phenol, M = 6 A(C) + 6 A(H) + A(O), each a rectangular distribution between IUPAC's limits",
            "requests": [{"op": "model.evaluate", "options": {"secondOrder": False}, "input": {"formula": "6*C + 6*H + O", "quantities": quantities, "coverageProbability": "0.95", "degreesOfFreedomRule": "fractional"}}],
            "checks": [
                {"label": "M (g/mol)", "request": 0, "figure": "value", "printed": "94.1108", "compare": "rounded", "outcome": "reproduced", "note": note},
                {"label": "u(M) (g/mol)", "request": 0, "figure": "combinedStandardUncertainty", "printed": "0.0035", "compare": "rounded", "outcome": "reproduced", "note": note},
            ],
        }
    ]


def cg18_h1():
    loads = ["50.0004", "100.0006", "150.0009", "220.0014"]
    errors = ["0.0004", "0.0007", "0.0010", "0.0013"]
    uncertainties = ["0.000164", "0.000245", "0.000346", "0.000491"]
    points = [{"x": i, "y": e, "standardUncertainty": u} for i, e, u in zip(loads, errors, uncertainties)]
    note = "The error at zero load carries no information on a line through zero (C2.2-16a), so the request leaves it out; the uncertainties are those of the alternative buoyancy contribution (7.1.2-5e) of H1.3/A, which H1.4/A's regression uses"
    return [
        {
            "id": "cg18-h1",
            "source": "cg18",
            "where": "H1.3/A and H1.4/A, pp. 63 and 66",
            "title": "Error of indication of a balance approximated by a straight line through zero, E(R) = a1·R, weighted by 1/u²(E_j)",
            "requests": [{"op": "curve.fit", "input": {"model": {"kind": "polynomial", "degree": 1, "intercept": False}, "points": points}}],
            "checks": [
                {"label": "a1", "request": 0, "figure": "parameters[0].value", "printed": "0.000006709", "compare": "rounded", "outcome": "reproduced", "note": note},
                {"label": "u²(a1)", "request": 0, "figure": "covariance[0][0]", "printed": "0.000000000001543", "compare": "rounded", "outcome": "reproduced", "note": note},
                {"label": "u(a1), the standard uncertainty of the error neglecting the offset, per gram of R", "request": 0, "figure": "parameters[0].standardUncertainty", "printed": "0.000001242", "compare": "rounded", "outcome": "reproduced", "note": note},
            ],
        }
    ]


def main():
    examples = (
        strd(sys.argv[1])
        + m3003()
        + gum6()
        + jcgm101()
        + gum_h2()
        + gum_h3()
        + strd_linear(sys.argv[2] if len(sys.argv) > 2 else sys.argv[1])
        + quam_a1()
        + tn1900_e4()
        + emue_phenol()
        + cg18_h1()
    )
    document = {"sources": SOURCES, "examples": examples}
    (HERE / "ledger.json").write_text(json.dumps(document, ensure_ascii=False, indent=1) + "\n")
    checks = [c for e in examples for c in e["checks"]]
    print(len(examples), "examples,", len(checks), "checks")


if __name__ == "__main__":
    main()
