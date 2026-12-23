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
rectangular, triangular or U-shaped contribution dominates (the rest of the
combined variance at most 0.09 of its own, EA-4/02 S9.14) and the method
takes that distribution's factor, it is the factor that covers p under the
convolution of that distribution with a normal rest, each contribution of the
rest with finite degrees of freedom enlarged by its own Student t quantile over
the normal one, and one of fewer than 2 degrees of freedom (7 at p below 0.95)
left out of the convolution and its expanded uncertainty added; the normal
coverage factor is the normal quantile.

Rerun from the repository root, and commit the file it writes:

    uv run --with mpmath python packages/method-templates/reference/independent-reference.py \\
      > packages/method-templates/src/independent-reference.json
"""

import json
from fractions import Fraction

from mpmath import betainc, diff, erfinv, exp, findroot, floor, mp, mpf, ncdf, quad, sqrt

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


def convolution_coverage(shape, big, ratio):
    """P(|Y1 + ratio Z| <= big), Y1 of the shape with standard deviation 1, Z standard normal."""
    if shape == "rectangular":
        half = sqrt(3)
        density = lambda x: 1 / (2 * half)
    elif shape == "triangular":
        half = sqrt(6)
        density = lambda x: (half - abs(x)) / 6
    else:
        half = sqrt(2)
        inside = lambda a: ncdf((big - half * mp.cos(a)) / ratio) - ncdf((-big - half * mp.cos(a)) / ratio)
        return quad(inside, mp.linspace(0, mp.pi, 17)) / mp.pi
    inside = lambda x: density(x) * (ncdf((big - x) / ratio) - ncdf((-big - x) / ratio))
    marks = {-half, 0, half}
    for centre in (-big, big):
        marks |= {x for x in (centre - 8 * ratio, centre, centre + 8 * ratio) if -half < x < half}
    return quad(inside, sorted(marks))


def convolution_interval(shape, p, ratio):
    own = DISTRIBUTION_FACTORS[shape](mpf(p))
    if ratio == 0:
        return own
    top = own + normal_factor(p) * ratio
    return findroot(
        lambda big: convolution_coverage(shape, big, ratio) - mpf(p), (own * mpf("0.99"), top), solver="anderson"
    )


def dominant_factor(shape, p, dominant, rest):
    """rest: (variance, its degrees of freedom or None) of every other contribution."""
    fewest = 2 if mpf(p) >= mpf("0.95") else 7
    combined = mpf(0)
    added = mpf(0)
    for variance, nu in rest:
        relative = to_mp(variance) / to_mp(dominant)
        if nu is None:
            combined += relative
            continue
        student = t_factor(p, floor(mpf(nu)))
        if F(nu) < fewest:
            added += student * sqrt(relative)
        else:
            combined += relative * (student / normal_factor(p)) ** 2
    total = sum((to_mp(variance) / to_mp(dominant) for variance, _ in rest), mpf(0))
    return (convolution_interval(shape, p, sqrt(combined)) + added) / sqrt(1 + total)


def linear_model(prefix, p, value, terms, rule="truncated", dominant="distribution_factor"):
    """terms: (variance contribution c²u², an exact Fraction, its degrees of freedom or None for infinite, its distribution)."""
    variances = [variance for variance, _, _ in terms]
    variance = sum(variances, Fraction(0))
    welch = sum((v ** 2 / F(nu) for v, (_, nu, _) in zip(variances, terms) if nu is not None and v != 0), Fraction(0))
    nu_eff = mp.inf if welch == 0 else variance ** 2 / welch
    largest = max(range(len(terms)), key=lambda i: variances[i])
    shape = terms[largest][2]
    rest = variance - variances[largest]
    if (
        dominant == "distribution_factor"
        and shape in DISTRIBUTION_FACTORS
        and variance > 0
        and rest <= Fraction(9, 100) * variances[largest]
    ):
        k = dominant_factor(
            shape,
            p,
            variances[largest],
            [(v, nu) for i, (v, (_, nu, _)) in enumerate(zip(variances, terms)) if i != largest and v != 0],
        )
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


def force(inputs, p):
    row = inputs["pontos_forca"][0]
    mean, var_mean, nu_mean = type_a([row["leitura_1"], row["leitura_2"], row["leitura_3"]])
    reference = F(row["valor_referencia"])
    u_ref = F(row["incerteza_referencia"]) / F(row["k_referencia"])
    half_zero = F(row["resolucao_zero"]) / 2
    half_load = F(row["resolucao"]) / 2
    half_temperature = reference * F(inputs["coef_temperatura_padrao"]) * abs(F(inputs["diferenca_temperatura"])) / 100
    half_drift = reference * F(inputs["deriva_padrao"]) / 100
    budget = {
        "F_i": var_mean,
        "F_ref": u_ref ** 2,
        "dF_res_zero": half_zero ** 2 / 3,
        "dF_res_carga": half_load ** 2 / 3,
        "dF_temperatura": half_temperature ** 2 / 3,
        "dF_deriva": half_drift ** 2 / 3,
        "dF_aproximacao": F(row["u_aproximacao"]) ** 2,
    }
    figures = linear_model(
        "erro_forca",
        p,
        mean - reference,
        [
            (budget["F_i"], nu_mean, "normal"),
            (budget["F_ref"], None, "normal"),
            (budget["dF_res_zero"], None, "rectangular"),
            (budget["dF_res_carga"], None, "rectangular"),
            (budget["dF_temperatura"], None, "rectangular"),
            (budget["dF_deriva"], None, "rectangular"),
            (budget["dF_aproximacao"], None, "normal"),
        ],
    )
    relative = lambda variance: sqrt(to_mp(variance)) / to_mp(reference) * 100
    figures["erro_forca.relative.w_rep"] = relative(budget["F_i"])
    figures["erro_forca.relative.w_res"] = relative(budget["dF_res_zero"] + budget["dF_res_carga"])
    figures["erro_forca.relative.w_cal"] = relative(budget["F_ref"])
    figures["erro_forca.relative.w_temp"] = relative(budget["dF_temperatura"])
    figures["erro_forca.relative.w_drift"] = relative(budget["dF_deriva"])
    figures["erro_forca.relative.w_c"] = relative(sum(budget.values(), Fraction(0)))
    figures["erro_forca.relative.W_k2"] = 2 * relative(sum(budget.values(), Fraction(0)))
    figures["erro_forca.relative.E"] = to_mp((mean - reference) / reference * 100)
    figures["erro_forca.U_k2"] = 2 * sqrt(to_mp(sum(budget.values(), Fraction(0))))
    return figures


def frequency(row, p):
    mean, var_mean, nu_mean = type_a([row["leitura_1"], row["leitura_2"], row["leitura_3"]])
    u_ref = F(row["incerteza_referencia"]) / F(row["k_referencia"])
    half_width = F(row["resolucao"]) / 2
    return linear_model(
        "erro_rotacao",
        p,
        mean - F(row["valor_referencia"]),
        [
            (var_mean, nu_mean, "normal"),
            (u_ref ** 2, None, "normal"),
            (half_width ** 2 / 3, None, "rectangular"),
            (F(row["deriva_padrao"]) ** 2 / 3, None, "rectangular"),
            (F(row["u_resolucao_referencia"]) ** 2, None, "normal"),
        ],
    )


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


def single_indication_variance(test):
    readings = [F(test[f"leitura_{index}"]) for index in range(1, 6)]
    mean = sum(readings) / 5
    return sum((x - mean) ** 2 for x in readings) / 4


def weighing(inputs, p):
    row = inputs["pontos_pesagem"][0]
    variance_single = max(single_indication_variance(test) for test in inputs["repetibilidade"])
    centre = F(inputs["indicacao_centro"])
    largest_ecc = max(abs(F(position["indicacao"]) - centre) for position in inputs["excentricidade"])
    half_width_digit = F(row["resolucao"]) / 2
    half_width_ecc = F(row["indicacao"]) * largest_ecc / (2 * F(inputs["carga_excentricidade"]))
    u_ref = F(row["incerteza_padrao"]) / F(row["k_referencia"])
    budget = {
        "m_ref": u_ref ** 2,
        "dI_dig0": half_width_digit ** 2 / 3,
        "dI_digL": half_width_digit ** 2 / 3,
        "dI_rep": variance_single,
        "dI_ecc": half_width_ecc ** 2 / 3,
        "dm_B": F(row["u_empuxo"]) ** 2,
        "dm_D": F(row["deriva"]) ** 2 / 3,
    }
    figures = linear_model(
        "erro_indicacao",
        p,
        F(row["indicacao"]) - F(row["m_ref"]),
        [
            (budget["m_ref"], None, "normal"),
            (budget["dI_dig0"], None, "rectangular"),
            (budget["dI_digL"], None, "rectangular"),
            (budget["dI_rep"], 4, "normal"),
            (budget["dI_ecc"], None, "rectangular"),
            (budget["dm_B"], None, "normal"),
            (budget["dm_D"], None, "rectangular"),
        ],
    )
    for symbol, variance in budget.items():
        figures[f"erro_indicacao.budget.{symbol}"] = sqrt(to_mp(variance))
    return figures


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


HARDY_WATER = [mpf("-2836.5744"), mpf("-6028.076559"), mpf("19.54263612"), mpf("-0.02737830188"), mpf("0.000016261698"), mpf("0.00000000070229056"), mpf("-0.00000000000018680009")]


def log_saturation_pressure(t):
    kelvin = t + mpf("273.15")
    return sum(g * kelvin ** (i - 2) for i, g in enumerate(HARDY_WATER)) + mpf("2.7150305") * mp.log(kelvin)


def relative_humidity(dew_point, gas):
    return 100 * exp(log_saturation_pressure(dew_point) - log_saturation_pressure(gas))


def humidity(inputs, p):
    row = inputs["pontos_umidade"][0]
    m = lambda value: to_mp(F(value))
    rect = lambda half: m(half) / sqrt(3)
    n_t, n_d, n_u = int(row["n_temperatura"]), int(row["n_orvalho"]), int(row["n_ur"])
    base = {
        "T_i": (m(row["temperatura"]), m(row["s_temperatura"]) / sqrt(n_t), n_t - 1),
        "dT_cal": (m(row["correcao_termometro"]), m(row["incerteza_termometro"]) / m(row["k_termometro"]), None),
        "dT_res": (mpf(0), rect(F(inputs["resolucao_termometro"]) / 2), None),
        "dT_int": (mpf(0), rect(inputs["interpolacao_termometro"]), None),
        "dT_dri": (mpf(0), rect(inputs["deriva_termometro"]), None),
        "dT_con": (mpf(0), rect(inputs["conexao_termometro"]), None),
        "dT_thv": (mpf(0), rect(inputs["termoeletrica_termometro"]), None),
        "dT_htd": (mpf(0), rect(inputs["dissipacao_termometro"]), None),
        "dT_sht": (mpf(0), rect(inputs["autoaquecimento_termometro"]), None),
        "dT_hys": (mpf(0), rect(inputs["histerese_termometro"]), None),
        "dT_inho": (mpf(0), rect(row["inomogeneidade_t"]), None),
        "dT_rad": (mpf(0), rect(row["radiacao"]), None),
        "dT_insta": (mpf(0), rect(row["instabilidade_t"]), None),
        "Td_i": (m(row["ponto_orvalho"]), m(row["s_orvalho"]) / sqrt(n_d), n_d - 1),
        "dTd_cal": (m(row["correcao_espelho"]), m(row["incerteza_espelho"]) / m(row["k_espelho"]), None),
        "dTd_res": (mpf(0), rect(F(inputs["resolucao_espelho"]) / 2), None),
        "dTd_int": (mpf(0), rect(inputs["interpolacao_espelho"]), None),
        "dTd_dri": (mpf(0), rect(inputs["deriva_espelho"]), None),
        "dTd_rep": (mpf(0), rect(inputs["repetibilidade_espelho"]), None),
        "dT_amb": (mpf(0), rect(inputs["faixa_ambiente_espelho"]), None),
        "dp_linha": (m(inputs["perda_pressao"]), rect(inputs["incerteza_perda_pressao"]), None),
        "dTd_inho": (mpf(0), rect(row["inomogeneidade_td"]), None),
        "dTd_inst": (mpf(0), rect(row["instabilidade_td"]), None),
        "dU_formula": (mpf(0), rect(inputs["aproximacao_formula"]), None),
        "U_i": (m(row["leitura_ur"]), m(row["s_ur"]) / sqrt(n_u), n_u - 1),
        "dU_res": (mpf(0), rect(F(inputs["resolucao_ur"]) / 2), None),
        "dU_hys": (mpf(0), rect(abs(F(row["histerese_ur"])) / 2), None),
        "dT_htd_x": (mpf(0), rect(inputs["dissipacao_item"]), None),
        "dT_sht_x": (mpf(0), rect(inputs["autoaquecimento_item"]), None),
    }
    c_amb = m(inputs["coef_ambiente_espelho"])
    c_p = m(inputs["sensibilidade_pressao"])
    gas_terms = ["T_i", "dT_cal", "dT_res", "dT_int", "dT_dri", "dT_con", "dT_thv", "dT_htd", "dT_sht", "dT_hys", "dT_inho", "dT_rad", "dT_insta"]

    def gas(q):
        return sum(q[name] for name in gas_terms)

    def dew(q):
        return q["Td_i"] + q["dTd_cal"] + q["dTd_res"] + q["dTd_int"] + q["dTd_dri"] + q["dTd_rep"] + c_amb * q["dT_amb"] + c_p * q["dp_linha"] + q["dTd_inho"] + q["dTd_inst"]

    def reference(q):
        return relative_humidity(dew(q), gas(q)) + q["dU_formula"]

    def error(q):
        return q["U_i"] + q["dU_res"] + q["dU_hys"] - (relative_humidity(dew(q), gas(q) + q["dT_htd_x"] + q["dT_sht_x"]) + q["dU_formula"])

    estimates = {name: value for name, (value, _, _) in base.items()}
    uncertainties = {name: u for name, (_, u, _) in base.items()}
    degrees = {name: nu for name, (_, _, nu) in base.items() if nu is not None}
    figures = {}
    for key, function in (("temperatura_gas", gas), ("ponto_orvalho_camara", dew), ("ur_camara", reference), ("erro_ur", error)):
        value, u_c, nu = gum(lambda **q: function(q), estimates, uncertainties, degrees)
        k = model_coverage_factor(p, nu, "truncated")
        figures[f"{key}.estimate"] = value
        figures[f"{key}.standardUncertainty"] = u_c
        figures[f"{key}.effectiveDegreesOfFreedom"] = nu
        figures[f"{key}.coverageFactor"] = k
        figures[f"{key}.expandedUncertainty"] = k * u_c
    t_corrected = m(row["temperatura"]) + m(row["correcao_termometro"])
    td_corrected = m(row["ponto_orvalho"]) + m(row["correcao_espelho"]) + c_p * m(inputs["perda_pressao"])
    figures["ur_referencia"] = relative_humidity(td_corrected, t_corrected)
    delta = mpf(10) ** -20
    figures["ur_camara.sensitivity.T_S"] = (relative_humidity(td_corrected, t_corrected + delta) - relative_humidity(td_corrected, t_corrected - delta)) / (2 * delta)
    figures["ur_camara.sensitivity.Td_S"] = (relative_humidity(td_corrected + delta, t_corrected) - relative_humidity(td_corrected - delta, t_corrected)) / (2 * delta)
    figures["erro_ur.budget.dT_sht_x"] = abs(figures["ur_camara.sensitivity.T_S"]) * uncertainties["dT_sht_x"]
    return figures


def tanaka(t):
    return mpf("0.999974950") * (
        1 - ((t - mpf("3.983035")) ** 2 * (t + mpf("301.797"))) / (mpf("522528.9") * (t + mpf("69.34881")))
    )


def volume(inputs, p):
    def model(I_L, I_E, t_w, dt_w, dt_s, drho_w_form, drho_w_pur, rho_a, rho_b, gamma, dv_men, dv_evap, dv_rep):
        rho_w = tanaka(t_w + dt_w) + drho_w_form + drho_w_pur
        return (I_L - I_E) / (rho_w - rho_a) * (1 - rho_a / rho_b) * (1 - gamma * (t_w + dt_w + dt_s - 20)) + dv_men + dv_evap + dv_rep

    fills = inputs["determinacoes"]
    rho_a = to_mp(F(inputs["rho_a"]))
    rho_b = to_mp(F(inputs["rho_b"]))
    gamma = to_mp(F(inputs["gamma"]))
    volumes = [
        model(to_mp(F(f["I_L"])), to_mp(F(f["I_E"])), to_mp(F(f["t_w"])), 0, 0, 0, 0, rho_a, rho_b, gamma, 0, 0, 0)
        for f in fills
    ]
    n = len(volumes)
    mean = sum(volumes) / n
    s = sqrt(sum((v - mean) ** 2 for v in volumes) / (n - 1))
    mean_t_w = sum(F(f["t_w"]) for f in fills) / n
    estimates = {
        "I_L": to_mp(sum(F(f["I_L"]) for f in fills) / n),
        "I_E": to_mp(sum(F(f["I_E"]) for f in fills) / n),
        "t_w": to_mp(mean_t_w),
        "dt_w": mpf(0),
        "dt_s": mpf(0),
        "drho_w_form": mpf(0),
        "drho_w_pur": mpf(0),
        "rho_a": rho_a,
        "rho_b": rho_b,
        "gamma": gamma,
        "dv_men": mpf(0),
        "dv_evap": mpf(0),
        "dv_rep": mpf(0),
    }
    uncertainties = {
        "I_L": to_mp(F(inputs["u_balanca"])),
        "I_E": to_mp(F(inputs["u_balanca"])),
        "t_w": to_mp(F(inputs["u_termometro"])),
        "dt_w": to_mp(F(inputs["amplitude_t_w"]) / 2) / sqrt(3),
        "dt_s": to_mp(abs(F(inputs["t_a"]) - mean_t_w) / 8) / sqrt(3),
        "drho_w_form": mpf("0.00000045"),
        "drho_w_pur": to_mp(F(inputs["pureza_agua"]) / 1000000) / sqrt(3),
        "rho_a": to_mp(F(inputs["u_rho_a"])),
        "rho_b": to_mp(F(inputs["u_rho_b"])),
        "gamma": to_mp(F(inputs["gamma_semiamplitude"])) / sqrt(3),
        "dv_men": to_mp(F(inputs["menisco_semiamplitude"])) / sqrt(3),
        "dv_evap": to_mp(F(inputs["u_evaporacao"])),
        "dv_rep": s / sqrt(n),
    }
    value, u_c, nu = gum(model, estimates, uncertainties, {"dv_rep": mpf(n - 1)})
    k = model_coverage_factor(p, nu, "truncated")
    return {
        "volume_v0.estimate": value,
        "volume_v0.standardUncertainty": u_c,
        "volume_v0.effectiveDegreesOfFreedom": nu,
        "volume_v0.coverageFactor": k,
        "volume_v0.expandedUncertainty": k * u_c,
    }


HUMIDITY_ROW = {"ur_nominal": "80", "temperatura": "19.95", "s_temperatura": "0.07745966692414833770358530799564800", "n_temperatura": "60", "correcao_termometro": "-0.01", "incerteza_termometro": "0.02", "k_termometro": "2", "ponto_orvalho": "16.19", "s_orvalho": "0.07745966692414833770358530799564800", "n_orvalho": "60", "correcao_espelho": "-0.02", "incerteza_espelho": "0.05", "k_espelho": "2", "inomogeneidade_t": "0.2", "instabilidade_t": "0.1", "radiacao": "0.05", "inomogeneidade_td": "0.05", "instabilidade_td": "0.1", "leitura_ur": "79.9", "s_ur": "0.3098386676965933508143412319825920", "n_ur": "60", "histerese_ur": "0"}

HUMIDITY_SCALARS = {"camada_espelho": "0", "resolucao_termometro": "0.01", "interpolacao_termometro": "0.02", "deriva_termometro": "0.01", "conexao_termometro": "0.001", "termoeletrica_termometro": "0.001", "dissipacao_termometro": "0", "autoaquecimento_termometro": "0.03", "histerese_termometro": "0.01", "resolucao_espelho": "0.01", "interpolacao_espelho": "0.02", "deriva_espelho": "0.05", "repetibilidade_espelho": "0.05", "coef_ambiente_espelho": "0.005", "faixa_ambiente_espelho": "5", "perda_pressao": "5", "incerteza_perda_pressao": "1", "sensibilidade_pressao": "0.0156", "resolucao_ur": "0.1", "dissipacao_item": "0", "autoaquecimento_item": "0.1", "aproximacao_formula": "0.1"}


SCENARIOS = {
    "force-indication": {
        "whole": True,
        "compute": lambda inputs: force(inputs, "0.9545"),
        "scenarios": {
            "ponto_2kN_cg4_anexo_b": {
                "pontos_forca": [{"valor_referencia": "2000", "incerteza_referencia": "6.4", "k_referencia": "2", "resolucao_zero": "10", "resolucao": "10", "u_aproximacao": "0", "leitura_1": "2008.6", "leitura_2": "2008.2", "leitura_3": "2009.8"}],
                "deriva_padrao": "0.1",
                "coef_temperatura_padrao": "0.01",
                "diferenca_temperatura": "0.5",
            },
            "ponto_1kN_repeti_domina": {
                "pontos_forca": [{"valor_referencia": "1000", "incerteza_referencia": "0.01", "k_referencia": "2", "resolucao_zero": "0.001", "resolucao": "0.001", "u_aproximacao": "0", "leitura_1": "1000.2", "leitura_2": "1000.1", "leitura_3": "1000.3"}],
                "deriva_padrao": "0",
                "coef_temperatura_padrao": "0",
                "diferenca_temperatura": "0",
            },
        },
    },
    "frequency-indication": {
        "table": "pontos_rotacao",
        "compute": lambda row: frequency(row, "0.9545"),
        "scenarios": {
            "ponto_1500rpm": {"valor_referencia": "1500", "incerteza_referencia": "1", "k_referencia": "2", "resolucao": "1", "deriva_padrao": "0", "u_resolucao_referencia": "0", "leitura_1": "1502", "leitura_2": "1501", "leitura_3": "1503"},
            "ponto_1500rpm_repeti_domina": {"valor_referencia": "1500", "incerteza_referencia": "0.02", "k_referencia": "2", "resolucao": "0.02", "deriva_padrao": "0", "u_resolucao_referencia": "0", "leitura_1": "1502", "leitura_2": "1501", "leitura_3": "1503"},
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
        "whole": True,
        "compute": lambda inputs: volume(inputs, "0.9545"),
        "scenarios": {
            "pipeta_10mL_tres_enchimentos": {
                "ponto": [{"volume_nominal": "10"}],
                "determinacoes": [
                    {"I_L": "19.9712", "I_E": "10.0003", "t_w": "20.0"},
                    {"I_L": "19.9790", "I_E": "10.0004", "t_w": "20.1"},
                    {"I_L": "19.9650", "I_E": "10.0002", "t_w": "20.1"},
                ],
                "t_a": "20.6",
                "amplitude_t_w": "0.1",
                "pureza_agua": "5",
                "u_evaporacao": "0.0002",
                "rho_a": "0.0012",
                "rho_b": "8.0",
                "gamma": "0.0000099",
                "u_balanca": "0.0001",
                "u_termometro": "0.05",
                "u_rho_a": "0.00000176",
                "u_rho_b": "0.03",
                "gamma_semiamplitude": "0.000000495",
                "menisco_semiamplitude": "0.0008",
            },
        },
    },
    "humidity-magnus": {
        "whole": True,
        "compute": lambda inputs: humidity(inputs, "0.9545"),
        "scenarios": {
            "camara_80ur_dkd_r_5_8": {
                "pontos_umidade": [HUMIDITY_ROW],
                **HUMIDITY_SCALARS,
            },
            "camara_80ur_tres_leituras": {
                "pontos_umidade": [{**HUMIDITY_ROW, "s_ur": "1.2", "n_ur": "3"}],
                **HUMIDITY_SCALARS,
            },
        },
    },
    "weighing-instrument": {
        "whole": True,
        "compute": lambda inputs: weighing(inputs, "0.9545"),
        "scenarios": {
            "ponto_100g_h1": {
                "pontos_pesagem": [{"carga_nominal": "100", "m_ref": "99.9999", "indicacao": "100.0006", "incerteza_padrao": "0.00005", "k_referencia": "2", "resolucao": "0.0001", "u_empuxo": "0.000889", "deriva": "0.0000625"}],
                "repetibilidade": [{"carga": "100 g", "leitura_1": "100.0006", "leitura_2": "100.0003", "leitura_3": "100.0005", "leitura_4": "100.0004", "leitura_5": "100.0005"}],
                "excentricidade": [
                    {"posicao": "2", "indicacao": "100.0004"},
                    {"posicao": "3", "indicacao": "100.0005"},
                    {"posicao": "4", "indicacao": "100.0007"},
                    {"posicao": "5", "indicacao": "100.0005"},
                ],
                "indicacao_centro": "100.0006",
                "carga_excentricidade": "100",
            },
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
                "inputs": row if spec.get("whole") else {spec["table"]: [row]},
                "figures": {name: text(value) for name, value in sorted(figures.items())},
            }
        templates[key] = scenarios
    print(json.dumps({"digits": DIGITS, "templates": templates}, indent=2, ensure_ascii=False))


main()
