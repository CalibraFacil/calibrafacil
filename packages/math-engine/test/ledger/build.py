"""Writes ledger.json: published worked examples the project did not write,
each printed figure a check with its classification.

    python3 packages/math-engine/test/ledger/build.py <strd-dir>

<strd-dir> holds the NIST StRD univariate files (*.dat, public domain, from
https://www.itl.nist.gov/div898/strd/univ/data/). Everything else is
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
        "title": "JCGM 100:2008 (GUM), Annex H.2",
        "citation": "JCGM 100:2008, H.2 Simultaneous resistance and reactance measurement, Tables H.2 and H.3, pp. 86-87",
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


def main():
    examples = strd(sys.argv[1]) + m3003() + gum6() + jcgm101() + gum_h2()
    document = {"sources": SOURCES, "examples": examples}
    (HERE / "ledger.json").write_text(json.dumps(document, ensure_ascii=False, indent=1) + "\n")
    checks = [c for e in examples for c in e["checks"]]
    print(len(examples), "examples,", len(checks), "checks")


if __name__ == "__main__":
    main()
