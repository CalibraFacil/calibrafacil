"""Independent reference for every number the method templates state.

It recomputes, from the formulas a template publishes and the inputs of its
worked example and preview scenarios, every figure the template states
(governance.workedExample.expected and previewScenarios[].expected), with
exact fractions where the arithmetic is rational and mpmath at 60 digits
where it is not (square roots, exponentials, the Student t quantile, the
derivatives of a measurement model). It imports nothing of the product: the
inputs are written here again, and the test compares them with the
templates' own.

student_t_inverse_2t(alpha, nu) of a formula is the two-sided Student t
quantile at the integer part of nu, as the spreadsheet function TINV; a
measurement model's coverage factor is the quantile at the degrees of freedom
its declared rule gives (truncated: the integer part of the effective degrees
of freedom, as EA-4/02 Appendix E and NIT-DICLA-021 Appendix E read their
Table E.1; fractional: the real effective degrees of freedom); where one
rectangular contribution dominates (the rest of the combined variance at
most 0.09 of its own, EA-4/02 S9.14) and the method takes that
distribution's factor, it is p times the square root of 3 (EA-4/02 S9.8);
the normal coverage factor is the normal quantile.

Rerun from the repository root, and commit the file it writes:

    uv run --with mpmath python packages/method-templates/reference/independent-reference.py \\
      > packages/method-templates/src/independent-reference.json
"""

import json
from fractions import Fraction

from mpmath import betainc, diff, erfinv, exp, findroot, floor, mp, mpf, sqrt

mp.dps = 60

DIGITS = 34


def text(value):
    if value == mp.inf:
        return "Infinity"
    if isinstance(value, Fraction):
        value = mpf(value.numerator) / mpf(value.denominator)
    return mp.nstr(mpf(value), DIGITS, strip_zeros=True, min_fixed=-30, max_fixed=30)


def F(value):
    return Fraction(str(value))


def normal_factor(p):
    return sqrt(2) * erfinv(mpf(p))


def t_factor(p, nu):
    p = mpf(p)
    nu = mpf(nu)

    def central(x):
        return 1 - betainc(nu / 2, mpf(1) / 2, 0, nu / (nu + x * x), regularized=True)

    guess = normal_factor(p) * (1 + mpf(1) / nu)
    return abs(findroot(lambda x: central(x) - p, guess))


def tinv(p, nu):
    return t_factor(p, floor(mpf(nu)))


def model_coverage_factor(p, nu, rule):
    if nu == mp.inf:
        return normal_factor(p)
    return t_factor(p, floor(nu) if rule == "truncated" else nu)


DISTRIBUTION_FACTORS = {
    "rectangular": lambda p: sqrt(3) * p,
    "triangular": lambda p: sqrt(6) * (1 - sqrt(1 - p)),
    "uShaped": lambda p: sqrt(2) * mp.sin(mp.pi * p / 2),
}


def linear_model(prefix, p, value, terms, rule="truncated", dominant="distribution_factor"):
    """terms: (variance contribution c²u², an exact Fraction, its degrees of freedom or None for infinite, its distribution)."""
    variances = [variance for variance, _, _ in terms]
    variance = sum(variances, Fraction(0))
    welch = sum((v ** 2 / F(nu) for v, (_, nu, _) in zip(variances, terms) if nu is not None and v != 0), Fraction(0))
    nu_eff = mp.inf if welch == 0 else variance ** 2 / welch
    largest = max(range(len(terms)), key=lambda i: variances[i])
    shape = terms[largest][2]
    rest = variance - variances[largest]
    if dominant == "distribution_factor" and shape in DISTRIBUTION_FACTORS and variance > 0 and rest <= Fraction(9, 100) * variances[largest]:
        k = DISTRIBUTION_FACTORS[shape](mpf(p))
    else:
        k = model_coverage_factor(p, nu_eff if nu_eff == mp.inf else F_floor(nu_eff, rule), "fractional")
    u_c = sqrt(to_mp(variance))
    return {
        f"{prefix}.estimate": value,
        f"{prefix}.standardUncertainty": u_c,
        f"{prefix}.effectiveDegreesOfFreedom": nu_eff,
        f"{prefix}.coverageFactor": k,
        f"{prefix}.expandedUncertainty": k * u_c,
    }


def F_floor(nu, rule):
    if rule == "truncated":
        return mpf(nu.numerator // nu.denominator)
    return to_mp(nu)


def type_a(readings):
    values = [F(x) for x in readings]
    n = len(values)
    mean = sum(values) / n
    squares = sum((x - mean) ** 2 for x in values)
    return mean, squares / (n - 1) / n, n - 1


def to_mp(value):
    return mpf(value.numerator) / mpf(value.denominator)


def readings_budget(row, keys, n_for_variance):
    readings = [F(row[key]) for key in keys]
    mean = sum(readings) / len(readings)
    squares = sum((x - mean) ** 2 for x in readings)
    return readings, mean, squares


def force(row, p):
    _, media, squares = readings_budget(row, ["leitura_1", "leitura_2", "leitura_3"], 3)
    erro = media - F(row["valor_referencia"])
    desvio = sqrt(to_mp(squares / 2))
    var_rep = squares / 6
    resolucao = F(row["resolucao"])
    u_ref = F(row["incerteza_referencia"]) / F(row["k_referencia"])
    var_c = var_rep + resolucao ** 2 / 6 + u_ref ** 2 + F(row["u_deriva"]) ** 2 + F(row["u_temperatura"]) ** 2
    u_c = sqrt(to_mp(var_c))
    if var_rep == 0:
        veff = Fraction(1000000000)
        k = normal_factor(p)
    else:
        veff = var_c ** 2 / (var_rep ** 2 / 2)
        k = tinv(p, to_mp(veff))
    return {
        "media": media,
        "erro": erro,
        "desvio_padrao": desvio,
        "u_repetibilidade": desvio / sqrt(3),
        "u_resolucao": to_mp(resolucao) / sqrt(6),
        "u_referencia": u_ref,
        "var_repetibilidade": var_rep,
        "var_combinada": var_c,
        "u_combinada": u_c,
        "veff": veff,
        "fator_k": k,
        "u_expandida": k * u_c,
    }


def frequency(row, p):
    _, media, squares = readings_budget(row, ["leitura_1", "leitura_2", "leitura_3"], 3)
    erro = media - F(row["valor_referencia"])
    desvio = sqrt(to_mp(squares / 2))
    var_rep = squares / 6
    resolucao = F(row["resolucao"])
    u_ref = F(row["incerteza_referencia"]) / F(row["k_referencia"])
    var_c = (
        var_rep
        + resolucao ** 2 / 12
        + u_ref ** 2
        + F(row["u_deriva_padrao"]) ** 2
        + F(row["u_resolucao_referencia"]) ** 2
    )
    u_c = sqrt(to_mp(var_c))
    if var_rep == 0:
        veff = Fraction(1000000000)
        k = normal_factor(p)
    else:
        veff = var_c ** 2 / (var_rep ** 2 / 2)
        k = tinv(p, to_mp(veff))
    return {
        "media": media,
        "erro": erro,
        "desvio_padrao": desvio,
        "u_repetibilidade": desvio / sqrt(3),
        "u_resolucao": to_mp(resolucao / 2) / sqrt(3),
        "u_referencia": u_ref,
        "var_repetibilidade": var_rep,
        "var_combinada": var_c,
        "u_combinada": u_c,
        "veff": veff,
        "fator_k": k,
        "u_expandida": k * u_c,
    }


def electrical(row, p):
    mean, var_mean, nu_mean = type_a([row["leitura_1"], row["leitura_2"], row["leitura_3"]])
    u_ref = F(row["incerteza_referencia"]) / F(row["k_referencia"])
    half_width = F(row["resolucao"]) / 2
    return linear_model(
        "erro_tensao",
        p,
        mean - F(row["valor_referencia"]),
        [
            (var_mean, nu_mean, "normal"),
            (u_ref ** 2, None, "normal"),
            (half_width ** 2 / 3, None, "rectangular"),
        ],
    )


def weighing(row, p):
    keys = ["rep_1", "rep_2", "rep_3", "rep_4", "rep_5"]
    _, media, squares = readings_budget(row, keys, 5)
    erro = F(row["indicacao"]) - F(row["m_ref"])
    var_rep = squares / 4
    desvio = sqrt(to_mp(var_rep))
    resolucao = F(row["resolucao"])
    var_res = resolucao ** 2 / 12
    var_exc = (F(row["indicacao"]) * F(row["excentricidade_max"]) / (2 * F(row["carga_excentricidade"]))) ** 2 / 3
    u_ref = F(row["incerteza_padrao"]) / F(row["k_referencia"])
    var_c = var_rep + var_res + var_res + var_exc + u_ref ** 2 + F(row["u_empuxo"]) ** 2 + F(row["u_deriva"]) ** 2
    u_c = sqrt(to_mp(var_c))
    if var_rep == 0:
        veff = Fraction(1000000000)
        k = normal_factor(p)
    else:
        veff = var_c ** 2 / (var_rep ** 2 / 4)
        k = tinv(p, to_mp(veff))
    return {
        "media_repetibilidade": media,
        "erro": erro,
        "desvio_padrao": desvio,
        "u_repetibilidade": desvio,
        "var_res_zero": var_res,
        "u_res_zero": sqrt(to_mp(var_res)),
        "var_res_carga": var_res,
        "u_res_carga": sqrt(to_mp(var_res)),
        "var_excentricidade": var_exc,
        "u_excentricidade": sqrt(to_mp(var_exc)),
        "u_referencia": u_ref,
        "var_repetibilidade": var_rep,
        "var_combinada": var_c,
        "u_combinada": u_c,
        "veff": veff,
        "fator_k": k,
        "u_expandida": k * u_c,
    }


def gum(model, estimates, uncertainties, degrees):
    variance = mpf(0)
    welch = mpf(0)
    for name, u in uncertainties.items():
        def partial(value, name=name):
            point = dict(estimates)
            point[name] = value
            return model(**point)

        contribution = (diff(partial, estimates[name]) * u) ** 2
        variance += contribution
        nu = degrees.get(name)
        if nu is not None:
            welch += contribution ** 2 / nu
    nu_eff = mp.inf if welch == 0 else variance ** 2 / welch
    return model(**estimates), sqrt(variance), nu_eff


def magnus(t):
    return mpf("6.112") * exp(mpf("17.62") * t / (mpf("243.12") + t))


def humidity(row):
    t = mpf(F(row["temperatura"]).numerator) / F(row["temperatura"]).denominator
    td = to_mp(F(row["ponto_orvalho"]))

    def model(leitura_ur, temperatura, ponto_orvalho, c_aprox):
        return leitura_ur - c_aprox * 100 * magnus(ponto_orvalho) / magnus(temperatura)

    estimates = {
        "leitura_ur": to_mp(F(row["leitura_ur"])),
        "temperatura": t,
        "ponto_orvalho": td,
        "c_aprox": mpf(1),
    }
    uncertainties = {
        "leitura_ur": mpf("0.2"),
        "temperatura": mpf("0.1"),
        "ponto_orvalho": mpf("0.2"),
        "c_aprox": mpf("0.00597") / sqrt(3),
    }
    value, u_c, nu = gum(model, estimates, uncertainties, {})
    k = mpf(2)
    return {
        "es_t": magnus(t),
        "es_td": magnus(td),
        "ur_referencia": 100 * magnus(td) / magnus(t),
        "erro_ur.estimate": value,
        "erro_ur.standardUncertainty": u_c,
        "erro_ur.effectiveDegreesOfFreedom": nu,
        "erro_ur.coverageFactor": k,
        "erro_ur.expandedUncertainty": k * u_c,
    }


def tanaka(t):
    return mpf("0.999974950") * (
        1 - ((t - mpf("3.983035")) ** 2 * (t + mpf("301.797"))) / (mpf("522528.9") * (t + mpf("69.34881")))
    )


def volume(row, p):
    def model(I_L, I_E, t_w, rho_a, rho_b, gamma, dv_men, dv_rep):
        return (I_L - I_E) / (tanaka(t_w) - rho_a) * (1 - rho_a / rho_b) * (1 - gamma * (t_w - 20)) + dv_men + dv_rep

    estimates = {
        "I_L": to_mp(F(row["I_L"])),
        "I_E": to_mp(F(row["I_E"])),
        "t_w": to_mp(F(row["t_w"])),
        "rho_a": to_mp(F(row["rho_a"])),
        "rho_b": to_mp(F(row["rho_b"])),
        "gamma": to_mp(F(row["gamma"])),
        "dv_men": mpf(0),
        "dv_rep": mpf(0),
    }
    uncertainties = {
        "I_L": mpf("0.0009"),
        "I_E": mpf("0.0009"),
        "t_w": mpf("0.0152"),
        "rho_a": mpf("0.00000176"),
        "rho_b": mpf("0.0346"),
        "gamma": mpf("0.000000289"),
        "dv_men": mpf("0.00866"),
        "dv_rep": mpf("0.014"),
    }
    value, u_c, nu = gum(model, estimates, uncertainties, {"dv_rep": mpf(9)})
    k = model_coverage_factor(p, nu, "truncated")
    return {
        "volume_v0.estimate": value,
        "volume_v0.standardUncertainty": u_c,
        "volume_v0.effectiveDegreesOfFreedom": nu,
        "volume_v0.coverageFactor": k,
        "volume_v0.expandedUncertainty": k * u_c,
    }


SCENARIOS = {
    "force-indication": {
        "table": "pontos_forca",
        "compute": lambda row: force(row, "0.9545"),
        "scenarios": {
            "ponto_1kN": {"valor_referencia": "1000", "incerteza_referencia": "0.5", "k_referencia": "2", "resolucao": "0.1", "u_deriva": "0", "u_temperatura": "0", "leitura_1": "1000.2", "leitura_2": "1000.1", "leitura_3": "1000.3"},
            "ponto_1kN_repeti_domina": {"valor_referencia": "1000", "incerteza_referencia": "0.01", "k_referencia": "2", "resolucao": "0.001", "u_deriva": "0", "u_temperatura": "0", "leitura_1": "1000.2", "leitura_2": "1000.1", "leitura_3": "1000.3"},
        },
    },
    "frequency-indication": {
        "table": "pontos_rotacao",
        "compute": lambda row: frequency(row, "0.9545"),
        "scenarios": {
            "ponto_1500rpm": {"valor_referencia": "1500", "incerteza_referencia": "1", "k_referencia": "2", "resolucao": "1", "u_deriva_padrao": "0", "u_resolucao_referencia": "0", "leitura_1": "1502", "leitura_2": "1501", "leitura_3": "1503"},
            "ponto_1500rpm_repeti_domina": {"valor_referencia": "1500", "incerteza_referencia": "0.02", "k_referencia": "2", "resolucao": "0.02", "u_deriva_padrao": "0", "u_resolucao_referencia": "0", "leitura_1": "1502", "leitura_2": "1501", "leitura_3": "1503"},
        },
    },
    "electrical-indication": {
        "table": "pontos_tensao",
        "compute": lambda row: electrical(row, "0.9545"),
        "scenarios": {
            "ponto_10V": {"valor_referencia": "10", "incerteza_referencia": "0.005", "k_referencia": "2", "resolucao": "0.001", "leitura_1": "10.002", "leitura_2": "10.001", "leitura_3": "10.003"},
            "ponto_10V_repeti_domina": {"valor_referencia": "10", "incerteza_referencia": "0.0002", "k_referencia": "2", "resolucao": "0.00001", "leitura_1": "10.002", "leitura_2": "10.001", "leitura_3": "10.003"},
        },
    },
    "volume-glassware": {
        "table": "determinacoes",
        "compute": lambda row: volume(row, "0.95"),
        "scenarios": {
            "balao_100mL_20C": {"volume_nominal": "100", "I_L": "149.82", "I_E": "50", "t_w": "20", "rho_a": "0.0012", "rho_b": "8", "gamma": "0.00001"},
        },
    },
    "humidity-magnus": {
        "table": "pontos_umidade",
        "compute": humidity,
        "scenarios": {
            "ponto_23C_orvalho12C": {"temperatura": "23", "ponto_orvalho": "12", "leitura_ur": "50.5"},
        },
    },
    "weighing-instrument": {
        "table": "pontos_pesagem",
        "compute": lambda row: weighing(row, "0.9545"),
        "scenarios": {
            "ponto_100g_h1": {"carga_nominal": "100", "m_ref": "99.9999", "indicacao": "100.0006", "incerteza_padrao": "0.00005", "k_referencia": "2", "resolucao": "0.0001", "rep_1": "100.0006", "rep_2": "100.0003", "rep_3": "100.0005", "rep_4": "100.0004", "rep_5": "100.0005", "excentricidade_max": "0.0002", "carga_excentricidade": "100", "u_empuxo": "0.000889", "u_deriva": "0.000036"},
        },
    },
}


def main():
    templates = {}
    for key, spec in SCENARIOS.items():
        scenarios = {}
        for scenario, row in spec["scenarios"].items():
            figures = spec["compute"](row)
            scenarios[scenario] = {
                "inputs": {spec["table"]: [row]},
                "figures": {name: text(value) for name, value in sorted(figures.items())},
            }
        templates[key] = scenarios
    print(json.dumps({"digits": DIGITS, "templates": templates}, indent=2, ensure_ascii=False))


main()
