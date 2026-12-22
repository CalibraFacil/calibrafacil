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
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.envelope_agua_fria_5C.label":
    "Caso extremo: agua a 5 °C (confirma la ausencia de error DOMAIN/EXPONENT)",
  "governance.summary":
    "Calibración gravimétrica de material volumétrico de vidrio (matraz volumétrico / pipeta) a la temperatura de referencia t0 = 20 °C. La ecuación de medida se tomó de la guía citada y coincide; la incertidumbre se propaga con el motor GUM (sin coeficientes de sensibilidad derivados a mano). BORRADOR pendiente de revisión metrológica.",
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
  "governance.conformance.5.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.5.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.conformance.6.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.6.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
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
  "field.determinacoes.column.t_a.label": "Temperatura del aire (t_A0)",
  "field.determinacoes.column.amplitude_t_w.label":
    "Mayor diferencia de temperatura dentro del agua (t_max − t_min)",
  "field.determinacoes.column.pureza_agua.label":
    "Límite de la diferencia de densidad por pureza del agua (ppm)",
  "field.determinacoes.column.u_evaporacao.label":
    "Incertidumbre típica de la evaporación (u(δV_evap))",
  "model.volume_v0.quantity.dt_w.label":
    "Falta de homogeneidad de la temperatura del agua",
  "model.volume_v0.quantity.dt_s.label":
    "Diferencia de temperatura entre el agua y el instrumento",
  "model.volume_v0.quantity.drho_w_form.label":
    "Fórmula de la densidad del agua (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Pureza del agua",
  "model.volume_v0.quantity.dv_evap.label": "Evaporación",
  "scenario.balao_1000mL_cg19.label":
    "Matraz de 1000 mL (EURAMET cg-19 v4.1, Ejemplo 1)",
  "certificate.section.1.item.3.definition":
    "Incertidumbre expandida U = k·u_c, con k derivado de los grados de libertad efectivos por Welch–Satterthwaite (t de Student, 95,45 %).",
  "certificate.section.2.paragraph.0":
    "La incertidumbre típica combinada se propaga según la EA-4/02 a partir de las incertidumbres de las magnitudes de entrada de la ecuación (5) de la EURAMET cg-19: las pesadas, la temperatura del agua, la falta de homogeneidad de esa temperatura y su diferencia con la del instrumento (cg-19 §6.3.2), la densidad del agua con la incertidumbre de la fórmula de Tanaka y la de la pureza del agua (§6.3.3), la densidad del aire con la de la fórmula CIPM (§6.3.4), la densidad de las pesas de referencia, el coeficiente de expansión y los términos de lectura del menisco (§6.3.7.1), de evaporación (§6.3.8) y de repetibilidad (§6.3.9).",
  "certificate.section.2.paragraph.1":
    "El factor de cobertura k no se fija en 2: los grados de libertad efectivos se estiman con la fórmula de Welch–Satterthwaite (cg-19 §6.7 Ec. 28 / EA-4/02 Apéndice E) y el factor k de la t de Student para 95,45 % se deriva de ellos; el término de repetibilidad, con grados de libertad finitos (ν = n − 1), hace finito ν_eff (cf. cg-19 §7.1.5).",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 y Eq. 16)",
  "governance.conformance.4.note":
    "Factor de cobertura k NO fijado en 2: ν_eff estimado por Welch–Satterthwaite y el factor k de la t de Student para 95,45 % derivado por el motor, como en la tabla de factores de la EA-4/02 y en la del ejemplo de la cg-19. El término ΔV_rep, de ν finito, hace finito ν_eff → k > 2 (en el ejemplo de la cg-19: ν_eff = 19 → k = 2,14).",
  "governance.conformance.7.ref": "cg-19 (términos de la ecuación 5)",
  "governance.conformance.7.note":
    "La ecuación 5 de la cg-19 trae términos que el modelo incluye: δt_W, la falta de homogeneidad de la temperatura del agua, rectangular de semiamplitud (t_max − t_min)/2; δt_s, la diferencia entre la temperatura del agua y la del instrumento, rectangular de semiamplitud |t_A0 − t_W|/8 (el enfoque conservador de la guía); δρ_W,form, la incertidumbre de la fórmula de Tanaka, 4,5 × 10⁻⁷ g/mL, que la guía dice que debe sumarse; δρ_W, la pureza del agua, rectangular con el límite en ppm que declara el laboratorio (de pocos ppm, en agua pura de composición controlada, a 20 ppm); ΔV_evap, la evaporación. La incertidumbre de la fórmula CIPM de la densidad del aire (2,4 × 10⁻⁴ relativa) ya está dentro de u(ρ_A), como en la ecuación 12 de la guía.",
  "governance.conformance.8.ref": "cg-19 (Ejemplo 1)",
  "governance.conformance.8.note":
    "El ejemplo del matraz de 1000 mL se reproduce en las cifras impresas de u (0,017 mL), ν_eff (19) y U (0,036 mL). Dos diferencias tienen su causa en la propia guía: el volumen sale 999,622 mL y no 999,628 mL, porque la densidad del agua por la fórmula de Tanaka a 19,11 °C es 0,998386 g/mL y el volumen impreso supone 0,998381 g/mL sin decir por qué; y k sale 2,14, no 2,15, porque el motor toma k en ν = 19, el entero inmediatamente inferior a ν_eff, mientras la guía lee la fila ν = 18 de la tabla. La incertidumbre de la temperatura entra una sola vez, por la fórmula de Tanaka y por el término de expansión; la guía suma u(ρ_W,t) = 1,24 × 10⁻⁶ g/mL donde su ecuación 10 da 8,86 × 10⁻⁷ g/mL con su propio u(t_W) = 0,0045 °C.",
  "governance.verificar.8.ref": "cg-19 (temperatura, pureza y evaporación)",
  "governance.verificar.8.item":
    "Informe en cada determinación la temperatura del aire (para la diferencia entre el agua y el instrumento), la mayor diferencia de temperatura medida dentro del agua, el límite de pureza del agua en ppm y la incertidumbre típica de la evaporación (cero cuando la pesada sigue al ajuste del menisco o el instrumento está tapado).",
  "governance.omitted.1.ref": "cg-19 (correlación entre las pesadas)",
  "governance.omitted.1.component":
    "la correlación r(I_L, I_E) entre las pesadas del recipiente lleno y vacío, que la guía llama débil y posiblemente despreciable, sin darle valor",
  "governance.omitted.1.appliesWhen":
    "cuando el laboratorio la haya estimado: declárela como correlación entre I_L e I_E en el modelo",
  "governance.omitted.2.ref": "cg-19 (masa)",
  "governance.omitted.2.component":
    "δm, influencias sobre la masa que u(I_L) y u(I_E) no cubren, para las que la guía no da valor",
  "governance.omitted.2.appliesWhen": "cuando el laboratorio las identifique",
  "governance.workedExample.source":
    "Recalculado de forma independiente: packages/method-templates/reference/independent-reference.py (fracciones exactas y mpmath, sin código del producto) a partir de las fórmulas y las entradas del ejemplo; la prueba coteja cada número declarado con él; k de la distribución t de Student al 95,45 % con el ν_eff de Welch–Satterthwaite truncado al entero inmediatamente inferior",
};
