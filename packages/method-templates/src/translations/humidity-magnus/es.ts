import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración de termohigrómetros (HR) por error de indicación",
  description:
    "Calibración de termohigrómetros en humedad relativa por comparación con una referencia de punto de rocío. La HR de referencia se calcula como HR = 100·e_w(t_d)/e_w(t) con la fórmula de Magnus (WMO CIMO Anexo 4.B, sobre agua, válida de −45 a 60 °C); el error de indicación es E = HR indicada − HR de referencia. La incertidumbre estándar combinada se propaga con el motor GUM a través de los términos exp() (EA-4/02) e incluye un término de aproximación de la propia fórmula de Magnus (límite de desviación rectangular). El factor de cobertura es k = 2: como todas las entradas son de tipo B, ν_eff = ∞ (EA-4/02 Anexo E) y la Tabla E.1 da k = 2.00. Borrador pendiente de revisión metrológica.",
  "field.pontos_umidade.label": "Puntos de calibración de humedad",
  "field.pontos_umidade.column.temperatura.label": "Temperatura del aire (t)",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Punto de rocío de referencia (t_d)",
  "field.pontos_umidade.column.leitura_ur.label": "Humedad relativa indicada",
  "formula.es_t.label":
    "Presión de vapor de saturación a la temperatura del aire (e_w(t))",
  "formula.es_td.label": "Presión de vapor en el punto de rocío (e_w(t_d))",
  "formula.ur_referencia.label": "HR de referencia",
  "model.erro_ur.label": "Error de indicación de HR (E)",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "La HR de referencia se calcula a partir del punto de rocío y de la temperatura del aire con la fórmula de Magnus (WMO CIMO Anexo 4.B): HR = 100·e_w(t_d)/e_w(t), con e_w(T) = 6.112·exp(17.62·T/(243.12+T)) hPa. El error de indicación es E = HR indicada − HR de referencia. La fórmula sobre agua es válida de −45 a 60 °C (WMO Anexo 4.B); por debajo de 0 °C se aplica el conjunto sobre hielo, fuera del alcance de este método.",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Presión de vapor de saturación sobre agua (Magnus, WMO Anexo 4.B, válida de −45 a 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition": "Punto de rocío de referencia.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "Error de indicación de HR (indicada − referencia).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertidumbre expandida (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Factor de cobertura igual a 2 (todas las entradas son de tipo B, ν_eff = ∞; EA-4/02 §5.1, Anexo E, Tabla E.1).",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre estándar combinada se propaga según la EA-4/02 a partir de las incertidumbres de entrada (HR indicada, temperatura, punto de rocío) a través de los términos exp() de la fórmula de Magnus, y se le suma la incertidumbre de aproximación de la propia fórmula (límite de desviación modelado como distribución rectangular).",
  "certificate.section.2.paragraph.1":
    "La incertidumbre expandida es U = k·u_c con k = 2. Como todas las magnitudes de entrada son de tipo B, los grados de libertad efectivos son infinitos (EA-4/02 Anexo E) y la Tabla E.1 da k = 2.00, condición compatible con el §5.1 (distribución normal e incertidumbre confiable).",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.ponto_23C_orvalho12C.label":
    "Punto: aire 23 °C, rocío 12 °C, indicado 50.5 %RH (dentro del dominio, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Caso extremo (FUERA DEL DOMINIO −45…60 °C): aire 90 °C, rocío 85 °C; solo prueba numérica del motor",
  "governance.summary":
    "Calibración de termohigrómetro (humedad relativa) por error de indicación con una referencia de punto de rocío, mediante la fórmula de Magnus de presión de vapor de saturación (válida de −45 a 60 °C sobre agua). La incertidumbre estándar se propaga a través de los términos exp() del motor GUM (sin coeficientes de sensibilidad derivados a mano) e incluye un término de aproximación de la propia fórmula. El factor k = 2 está DECIDIDO: todas las entradas son de tipo B, por lo que ν_eff = ∞ y la Tabla E.1 de la EA-4/02 da k = 2.00. BORRADOR pendiente de revisión metrológica.",
  "governance.measurand":
    "E = HR indicada − HR de referencia; HR_ref = 100·e_w(t_d)/e_w(t) por Magnus (WMO CIMO Anexo 4.B, sobre agua, −45 a 60 °C)",
  "governance.source.0.section":
    "Anexo 4.B — presión de saturación sobre agua e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, válida de −45 a 60 °C; HR = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (Guía de la CIMO)",
  "governance.source.0.edition": "ed. 2018 (Vol. I)",
  "governance.source.1.section":
    "página oficial de la guía (acceso a los volúmenes/capítulos)",
  "governance.source.1.title":
    "WMO No. 8 (Guía de la CIMO) — página del programa",
  "governance.source.1.edition": "OMM/CIMO",
  "governance.source.2.section":
    "error relativo máximo de 0.597 % del conjunto 6.112/17.62/243.12 sobre agua (−40 a 50 °C) — fuente del término de aproximación, NO de la WMO",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Tabla III (conjunto SA90)",
  "governance.source.3.section":
    "k=2 para una distribución normal y confiable + Anexo E (tipo B ⇒ ν=∞) + Tabla E.1 (ν=∞ ⇒ k=2.00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 Anexo 4.B",
  "governance.conformance.0.note":
    "Modelo: HR_ref = 100·e_w(t_d)/e_w(t) (presión de vapor real en el punto de rocío de referencia t_d sobre la de saturación a la temperatura del aire t); E = HR_ind − HR_ref. El multiplicador 6.112 hPa y el factor de mejora f(p) se cancelan en el cociente.",
  "governance.conformance.1.ref": "WMO No. 8 Anexo 4.B",
  "governance.conformance.1.note":
    "Dominio de validez: la fórmula sobre agua vale de −45 a 60 °C (fase pura). Por debajo de 0 °C hay un conjunto distinto sobre hielo (6.112·exp(22.46·t/(272.62 + t)), de −65 a 0 °C), no modelado aquí.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) Tabla III",
  "governance.conformance.2.note":
    "El conjunto 6.112/17.62/243.12 es el de Sonntag-1990 (SA90); su error relativo máximo es 0.597 % entre −40 y 50 °C (peor caso cerca de −35 °C). Es un LÍMITE de desviación, modelado como semiamplitud rectangular a = 0.597 % ⇒ u = a/√3 (ν = ∞) sobre la HR de referencia. Ese número NO figura en el anexo de la WMO.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anexo E + Tabla E.1",
  "governance.conformance.3.note":
    "Factor de cobertura DECIDIDO: como ninguna entrada es de tipo A con pocas observaciones, la EA-4/02 considera la estimación suficientemente confiable; al ser todas de tipo B, ν_eff = ∞ (Anexo E) y la Tabla E.1 da k = 2.00, compatible con el k = 2 que la EA-4/02 admite para una distribución normal y confiable. Por eso k se fija en 2 en el modelo.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "La incertidumbre estándar se propaga desde las entradas (HR indicada, temperatura, punto de rocío) a través de los términos exp() de la fórmula de Magnus, sumada al término de aproximación; la expandida es U = k·u_c (sensibilidades simbólicas, sin coeficientes derivados a mano).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) Tabla III",
  "governance.verificar.0.item":
    "VALOR por confirmar: la semiamplitud del término de aproximación de Magnus (c_aprox). Valor predeterminado 0.597 % (límite máximo de −40 a 50 °C, conjunto SA90), rectangular ⇒ u = a/√3, ν = ∞. En puntos de uso típicos la desviación es menor que ese peor caso: el metrólogo puede justificar un valor menor. Atribuido a Alduchov & Eskridge, NO a la WMO.",
  "governance.verificar.1.ref": "WMO No. 8 Anexo 4.B",
  "governance.verificar.1.item":
    "Los coeficientes de Magnus (6.112 hPa, 17.62, 243.12 °C) coinciden EXACTAMENTE con el conjunto sobre agua del Anexo 4.B: no deben modificarse.",
  "governance.verificar.2.ref": "WMO No. 8 Anexo 4.B",
  "governance.verificar.2.item":
    "Dominio de validez: este método cubre solo la fase sobre agua, de −45 a 60 °C. Por debajo de 0 °C se usa el conjunto sobre hielo (fuera del alcance). Mantenga los puntos de calibración dentro de −45 a 60 °C.",
  "governance.verificar.3.item":
    "Las incertidumbres estándar de entrada son valores representativos provisionales (defínalas a partir de los certificados del higrómetro de espejo enfriado / termómetro / resolución del equipo).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 Anexo E",
  "governance.verificar.4.item":
    "k = 2 está decidido (todas las entradas de tipo B ⇒ ν_eff = ∞ ⇒ la Tabla E.1 da 2.00), no supuesto. Si en algún momento entra un término de tipo A con pocas observaciones (p. ej. una columna de lecturas repetidas), elimine el coverageFactor fijo para que el motor derive k por t de Student (ν_eff).",
  "governance.verificar.5.item":
    "Supuesto t_d ≈ t_agua; sin término de gradiente de temperatura entre el sensor y la referencia.",
  "governance.verificar.6.item":
    "Resolución e inestabilidad a corto plazo de la lectura del equipo.",
  "governance.verificar.7.item":
    "Incertidumbre estándar del termómetro de referencia.",
  "governance.verificar.8.item":
    "Incertidumbre estándar del higrómetro de espejo enfriado de referencia.",
  "governance.verificar.9.item":
    "El campo procedureCode usa un guion (—) como marcador de posición; defina el código del procedimiento del laboratorio en el contenido del certificado.",
  "governance.omitted.0.appliesWhen": "temperatura por debajo de 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 Anexo 4.B",
  "governance.omitted.0.component":
    "Coeficientes de Magnus sobre hielo (conjunto de coeficientes distinto)",
  "governance.omitted.1.appliesWhen":
    "gradiente térmico relevante entre el sensor y la referencia",
  "governance.omitted.1.ref": "WMO No. 8 Anexo 4.B",
  "governance.omitted.1.component":
    "Término de gradiente de temperatura (supuesto t_d ≈ t_agua)",
  "governance.workedExample.source":
    "Recalculado de forma independiente: packages/method-templates/reference/independent-reference.py (fracciones exactas y mpmath, sin código del producto) a partir de las fórmulas y las entradas del ejemplo; la prueba verifica con él cada número declarado",
};
