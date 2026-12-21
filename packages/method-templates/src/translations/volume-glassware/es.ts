import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración gravimétrica de volumen (material volumétrico de vidrio)",
  description:
    "Calibración gravimétrica de material volumétrico de vidrio (matraces, pipetas, buretas) a 20 °C: se pesa el recipiente vacío y lleno de agua; la masa de agua se convierte en volumen con la ecuación de la ISO 4787 / EURAMET cg-19 Ec. (1), con la densidad del agua según la fórmula de Tanaka (Ec. 2). La incertidumbre se propaga con el motor GUM a partir de las incertidumbres de entrada (EA-4/02 / cg-19). Borrador pendiente de revisión metrológica.",
  "field.determinacoes.label": "Determinaciones gravimétricas",
  "field.determinacoes.column.volume_nominal.label":
    "Volumen nominal del material volumétrico",
  "field.determinacoes.column.I_L.label": "Pesada del recipiente lleno (I_L)",
  "field.determinacoes.column.I_E.label": "Pesada del recipiente vacío (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura del agua (t_w)",
  "field.determinacoes.column.rho_a.label": "Densidad del aire (ρ_A)",
  "field.determinacoes.column.rho_b.label":
    "Densidad de las pesas de referencia (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Coef. de dilatación cúbica del material (γ)",
  "model.volume_v0.label": "Volumen a 20 °C (V₀)",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "Método gravimétrico (EURAMET cg-19 §6.1 Ec. 5 / §6.4 Ec. 16 / ISO 4787): la masa de agua contenida/entregada se convierte en volumen a 20 °C, con la densidad del agua según la fórmula de Tanaka (Ec. 2) y la densidad de las pesas de referencia (ρ_B) como magnitud de entrada. El modelo suma componentes auxiliares de valor esperado nulo para la lectura del menisco (ΔV_men) y para la repetibilidad (ΔV_rep).",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volumen a la temperatura de referencia de 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Densidad del agua (Tanaka, cg-19 Ec. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Densidad de las pesas de referencia (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertidumbre expandida U = k·u_c, con k derivado de los grados de libertad efectivos por Welch–Satterthwaite (t de Student, 95 %).",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre estándar combinada se propaga según la EA-4/02 a partir de las incertidumbres de las magnitudes de entrada (masa, temperatura, densidad del aire, densidad de las pesas de referencia, coeficiente de dilatación), además de las componentes auxiliares de lectura del menisco (cg-19 §6.3.7.1) y de repetibilidad (cg-19 §6.3.9).",
  "certificate.section.2.paragraph.1":
    "El factor de cobertura k no se fija en 2: los grados de libertad efectivos se estiman con la fórmula de Welch–Satterthwaite (cg-19 §6.7 Ec. 28 / EA-4/02 Anexo E) y a partir de ellos se deriva el k de t de Student para 95 %; la componente de repetibilidad, con grados de libertad finitos (ν = n − 1), hace finito ν_eff (cf. cg-19 §7.1.5).",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.balao_100mL_20C.label": "Matraz de ~100 mL a 20 °C",
  "scenario.envelope_agua_fria_5C.label":
    "Caso extremo: agua a 5 °C (confirma la ausencia de error DOMAIN/EXPONENT)",
  "governance.summary":
    "Calibración gravimétrica de material volumétrico de vidrio (matraz volumétrico / pipeta) a la temperatura de referencia t0 = 20 °C. La ecuación de medida se tomó de la guía citada y coincide; la incertidumbre se propaga con el motor GUM (sin coeficientes de sensibilidad derivados a mano). BORRADOR pendiente de revisión metrológica.",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 Ec. 5 y Ec. 16)",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "fuente de la ecuación de volumen, referenciada por la cg-19",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Anexo E (E.1 Welch–Satterthwaite + Tabla E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 Ec. (5) y Ec. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, donde Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Las componentes ΔV tienen valor esperado nulo: solo aportan incertidumbre estándar y grados de libertad propios.",
  "governance.conformance.1.ref": "cg-19 Ec. (2)",
  "governance.conformance.1.note":
    "Densidad del agua ρ_W según la fórmula de Tanaka con los coeficientes a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (transcripción literal de la p. 6). Integrada en la expresión de V0 para que la incertidumbre de la temperatura se propague por ρ_W y por el término γ (correlacionados correctamente).",
  "governance.conformance.2.ref": "cg-19 (densidad de las pesas)",
  "governance.conformance.2.note":
    "ρ_B (densidad de las pesas de referencia) pasa a ser magnitud de entrada, tomada del certificado del juego de pesas o de la clase OIML R 111-1 (valor predeterminado de la cg-19 = 8.0 g/mL); t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (repetibilidad y menisco)",
  "governance.conformance.3.note":
    "ΔV_rep (repetibilidad, tipo A, u = s(V0)/√n, ν = n − 1) y ΔV_men (lectura del menisco, tipo B, ν = ∞). El ejemplo de la cg-19 y la ISO 4787 usan n = 10 llenados → ν = 9.",
  "governance.conformance.4.ref": "cg-19 Ec. (28) / EA-4/02 Anexo E",
  "governance.conformance.4.note":
    "Factor de cobertura k NO fijado en 2: ν_eff estimado por Welch–Satterthwaite y k de t de Student para 95 % derivado por el motor. La componente ΔV_rep, de ν finito, hace finito ν_eff → k > 1.96 (cf. el ejemplo de la cg-19: ν_eff = 19 → k ≈ 2.15).",
  "governance.conformance.5.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.5.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.conformance.6.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.6.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra.",
  "governance.verificar.0.ref": "cg-19 / CIPM (incertidumbres de entrada)",
  "governance.verificar.0.item":
    "Las INCERTIDUMBRES ESTÁNDAR de entrada son valores REPRESENTATIVOS, tomados del ejemplo resuelto de la cg-19 v4.1 (Tabla 2). El metrólogo debe sustituirlas por las de sus propios certificados (balanza, termómetro, juego de pesas, densidad del aire) y por la serie de repetibilidad del laboratorio.",
  "governance.verificar.1.ref": "cg-19 (densidad del aire)",
  "governance.verificar.1.item":
    "ρ_A se toma como entrada; la cg-19 la deriva de T/P/HR ambientales (CIPM). Se ingresa directamente en esta versión.",
  "governance.verificar.2.ref": "cg-19 (densidad de las pesas)",
  "governance.verificar.2.item":
    "ρ_B (densidad de las pesas de referencia) proviene del certificado del juego de pesas o de la clase OIML R 111-1; el valor predeterminado de 8.0 g/mL es solo representativo.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (repetibilidad)",
  "governance.verificar.3.item":
    "ΔV_rep (repetibilidad): magnitud provisional; el laboratorio define u = s(V0)/√n a partir de su propia serie. Los grados de libertad ν = n − 1 (n = 10 llenados → ν = 9) son lo que hace finito ν_eff y lleva al motor a derivar k > 1.96.",
  "governance.verificar.4.ref": "cg-19 (menisco)",
  "governance.verificar.4.item":
    "ΔV_men (lectura del menisco): magnitud provisional, distribución rectangular (divisor √3) o triangular (divisor √6) según el montaje óptico; el laboratorio ingresa la incertidumbre estándar ya reducida.",
  "governance.verificar.5.item":
    "El slug del tipo de equipo es 'pipeta'; vale también para matraz volumétrico / bureta.",
  "governance.verificar.6.ref": "cg-19 (dilatación cúbica)",
  "governance.verificar.6.item":
    "Coeficiente de dilatación cúbica = 3 × lineal (cg-19, nota).",
  "governance.verificar.7.ref": "cg-19 (correlaciones)",
  "governance.verificar.7.item":
    "Sin correlaciones modeladas entre las magnitudes de entrada (p. ej. densidad del agua/temperatura, tratadas mediante la ρ_W(t_w) integrada).",
  "governance.omitted.0.appliesWhen":
    "instrumentos de pistón o variabilidad de manipulación relevante",
  "governance.omitted.0.ref": "cg-19 (manipulación)",
  "governance.omitted.0.component":
    "manipulación del instrumento (pipetas de pistón)",
  "governance.omitted.1.appliesWhen":
    "exposición prolongada o balanza sin protección",
  "governance.omitted.1.ref": "cg-19 (evaporación)",
  "governance.omitted.1.component": "evaporación",
  "governance.workedExample.source":
    "Recalculado de forma independiente: packages/method-templates/reference/independent-reference.py (fracciones exactas y mpmath, sin código del producto) a partir de las fórmulas y las entradas del ejemplo; la prueba verifica con él cada número declarado; k de la distribución t de Student al 95 % con el ν_eff de Welch–Satterthwaite truncado al entero inmediatamente inferior",
};
