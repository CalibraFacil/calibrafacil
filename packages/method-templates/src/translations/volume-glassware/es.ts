import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración gravimétrica de volumen (material volumétrico de vidrio)",
  description:
    "Calibración gravimétrica de material volumétrico de vidrio de un aforo (matraces, pipetas) a 20 °C: en cada llenado se pesa el recipiente vacío y lleno de agua, y la masa de agua se convierte en volumen con la ecuación ISO 4787 / EURAMET cg-19 Ec. (1), con la densidad del agua por la fórmula de Tanaka (Ec. 2). El resultado es la media de los llenados, con la repetibilidad s(V₀)/√n de los propios llenados; las incertidumbres de la balanza, del termómetro, del menisco, de las densidades del aire y de las pesas y del coeficiente de expansión son datos de la calibración. La incertidumbre se propaga con el motor GUM (EA-4/02 / cg-19). Borrador pendiente de revisión metrológica.",
  "field.ponto.label": "Volumen calibrado",
  "field.ponto.column.volume_nominal.label":
    "Volumen nominal del material volumétrico",
  "field.determinacoes.label": "Llenados (al menos dos)",
  "field.determinacoes.column.I_L.label": "Pesada del recipiente lleno (I_L)",
  "field.determinacoes.column.I_E.label": "Pesada del recipiente vacío (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura del agua (t_w)",
  "field.t_a.label": "Temperatura del aire (t_A0)",
  "field.amplitude_t_w.label":
    "Mayor diferencia de temperatura dentro del agua (t_max − t_min)",
  "field.pureza_agua.label":
    "Límite de la diferencia de densidad por pureza del agua (ppm)",
  "field.u_evaporacao.label":
    "Incertidumbre típica de la evaporación (u(δV_evap))",
  "field.rho_a.label": "Densidad del aire (ρ_A)",
  "field.rho_b.label": "Densidad de las pesas de referencia (ρ_B)",
  "field.gamma.label": "Coef. de dilatación cúbica del material (γ)",
  "field.u_balanca.label":
    "Incertidumbre estándar de una pesada (calibración y resolución de la balanza)",
  "field.u_termometro.label":
    "Incertidumbre estándar de la temperatura del agua (calibración y resolución del termómetro)",
  "field.u_rho_a.label":
    "Incertidumbre estándar de la densidad del aire (u(ρ_A))",
  "field.u_rho_b.label":
    "Incertidumbre estándar de la densidad de las pesas (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Semiamplitud del coeficiente de expansión (rectangular)",
  "field.menisco_semiamplitude.label":
    "Semiamplitud del ajuste del menisco de este instrumento (rectangular)",
  "formula.volume_enchimento.label": "Volumen a 20 °C de cada llenado",
  "formula.media_I_L.label": "Media de las pesadas del recipiente lleno",
  "formula.media_I_E.label": "Media de las pesadas del recipiente vacío",
  "formula.media_t_w.label": "Media de la temperatura del agua",
  "formula.desvio_v0.label":
    "Desviación estándar de los volúmenes de los llenados (s(V₀))",
  "formula.n_enchimentos.label": "Número de llenados (n)",
  "model.volume_v0.label": "Volumen a 20 °C (V₀), media de los llenados",
  "model.volume_v0.quantity.I_L.label":
    "Media de las pesadas del recipiente lleno",
  "model.volume_v0.quantity.I_E.label":
    "Media de las pesadas del recipiente vacío",
  "model.volume_v0.quantity.t_w.label": "Media de la temperatura del agua",
  "model.volume_v0.quantity.dt_w.label":
    "Falta de homogeneidad de la temperatura del agua",
  "model.volume_v0.quantity.dt_s.label":
    "Diferencia de temperatura entre el agua y el instrumento",
  "model.volume_v0.quantity.drho_w_form.label":
    "Fórmula de la densidad del agua (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Pureza del agua",
  "model.volume_v0.quantity.rho_a.label": "Densidad del aire",
  "model.volume_v0.quantity.rho_b.label": "Densidad de las pesas de referencia",
  "model.volume_v0.quantity.gamma.label": "Coeficiente de expansión cúbica",
  "model.volume_v0.quantity.dv_men.label": "Ajuste del menisco",
  "model.volume_v0.quantity.dv_evap.label": "Evaporación",
  "model.volume_v0.quantity.dv_rep.label":
    "Repetibilidad de la media de los llenados",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "Método gravimétrico (EURAMET cg-19 §6.1 Ec. 5 / §6.4 Ec. 16 / ISO 4787): en cada llenado, la masa de agua contenida o vertida se convierte en volumen a 20 °C, con la densidad del agua por la fórmula de Tanaka (Ec. 2). El volumen declarado es la media de los n llenados; la desviación estándar s(V₀) de los volúmenes de los llenados y n se declaran con él (cg-19 §6.3.9, Nota 1).",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volumen a la temperatura de referencia de 20 °C, media de los llenados.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Densidad del agua (Tanaka, cg-19 Ec. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Densidad de las pesas de referencia (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertidumbre expandida U = k·u_c, con k derivado de los grados de libertad efectivos por Welch–Satterthwaite (t de Student, 95,45 %).",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre estándar combinada se propaga según la EA-4/02 a partir de las incertidumbres de las magnitudes de entrada de la ecuación (5) de la EURAMET cg-19, cada una la de la propia calibración: las pesadas (balanza), la temperatura del agua (termómetro), la falta de homogeneidad de esa temperatura y su diferencia con la del instrumento (cg-19 §6.3.2), la densidad del agua con la incertidumbre de la fórmula de Tanaka y la de la pureza del agua (§6.3.3), la densidad del aire (§6.3.4), la densidad de las pesas de referencia, el coeficiente de expansión, el ajuste del menisco de este instrumento (§6.3.7.1), la evaporación (§6.3.8) y la repetibilidad de la media de los llenados, u(δV_rep) = s(V₀)/√n (§6.3.9, Ec. 15).",
  "certificate.section.2.paragraph.1":
    "El factor de cobertura k no se fija en 2: los grados de libertad efectivos se estiman con la fórmula de Welch–Satterthwaite (cg-19 §6.7 Ec. 28 / EA-4/02 Apéndice E), con ν = n − 1 para la repetibilidad, y el k de Student-t para el 95,45 % se obtiene a partir de ellos; con pocos llenados, k es bastante mayor que 2.",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "Pipeta volumétrica de 10 mL, clase A, tres llenados, balanza de 0,1 mg",
  "scenario.envelope_agua_fria_5C.label":
    "Caso extremo: agua a 5 °C (confirma la ausencia de error DOMAIN/EXPONENT)",
  "governance.summary":
    "Calibración gravimétrica de material volumétrico de vidrio de un aforo (matraz aforado / pipeta) a la temperatura de referencia t0 = 20 °C. El resultado es la media de los llenados, como en la cg-19, con la repetibilidad de los propios llenados; la incertidumbre se propaga con el motor GUM (sin coeficientes de sensibilidad derivados a mano). BORRADOR pendiente de revisión metrológica.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, con las medias de los n llenados (ISO 4787 / cg-19 Ec. 5 y Ec. 16)",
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
  "governance.conformance.0.ref": "cg-19 (ecuación del volumen)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, donde Δm es la media de I_L − I_E de los llenados, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Los términos ΔV tienen valor esperado nulo: solo llevan incertidumbre estándar y grados de libertad propios.",
  "governance.conformance.1.ref": "cg-19 (densidad del agua)",
  "governance.conformance.1.note":
    "Densidad del agua ρ_W por la fórmula de Tanaka con coeficientes a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Incluida en la expresión de V0 para que la incertidumbre de la temperatura se propague por ρ_W y por el término γ; la incertidumbre de la propia fórmula, 4,5 × 10⁻⁷ g/mL, es la de la guía y no depende del laboratorio.",
  "governance.conformance.2.ref": "cg-19 (repetibilidad)",
  "governance.conformance.2.note":
    "El volumen declarado es la media de los n llenados de la tabla, y u(δV_rep) = s(V₀)/√n proviene de los volúmenes de los propios llenados, con ν = n − 1; la tabla pide al menos dos. El certificado declara s(V₀) y n, para que quien hace una sola medición tome s(V₀) y no s(V₀)/√n. Un laboratorio con una repetibilidad combinada de su historial puede declararla en el método y usarla en lugar de s(V₀).",
  "governance.conformance.3.ref": "cg-19 (menisco)",
  "governance.conformance.3.note":
    "El ajuste del menisco depende del instrumento: con escala, la semiamplitud es la mitad de la resolución de la escala; con un aforo, u = u_p·E, la incertidumbre de posicionamiento del punto más bajo del menisco por el área de la sección donde se encuentra, que se ingresa como semiamplitud rectangular √3·u. El ejemplo de la guía (matraz de 1000 mL) usa 0,015 mL; una pipeta de 10 mL con vástago de 3,5 mm y u_p = 0,05 mm da cerca de 0,0008 mL.",
  "governance.conformance.4.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.4.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como la EA-4/02 y la NIT-DICLA-021 prescriben para la lectura de su tabla de factores de cobertura y como el GUM admite; el certificado imprime ese entero. Con tres llenados, ν_eff queda cerca de 2 y k cerca de 4,5.",
  "governance.conformance.5.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.5.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "governance.conformance.6.ref": "cg-19 (términos de la ecuación 5)",
  "governance.conformance.6.note":
    "La ecuación 5 de la cg-19 trae términos que el modelo incluye: δt_W, la falta de homogeneidad de la temperatura del agua, rectangular de semiancho (t_max − t_min)/2; δt_s, la diferencia entre la temperatura del agua y la del instrumento, rectangular de semiancho |t_A0 − t_W|/8 (el enfoque conservador de la guía); δρ_W,form, la incertidumbre de la fórmula de Tanaka; δρ_W, la pureza del agua, rectangular con el límite en ppm que el laboratorio declara; ΔV_evap, la evaporación. La incertidumbre de la fórmula CIPM de la densidad del aire ya está dentro de u(ρ_A), como en la ecuación 12 de la guía.",
  "governance.conformance.7.ref": "cg-19 (Ejemplo 1)",
  "governance.conformance.7.note":
    "El ejemplo del matraz de 1000 mL se comprueba en una prueba con los datos de la guía, las medias de la Tabla 1 y el s(V₀) = 0,044 mL de n = 10 llenados, declarado como repetibilidad combinada (la guía no imprime los llenados): u, ν_eff y U en las cifras impresas. Dos diferencias tienen causa en la propia guía: el volumen sale 999,622 mL y no 999,628 mL, porque la densidad del agua por la fórmula de Tanaka a 19,11 °C es 0,998386 g/mL y el volumen impreso supone 0,998381 g/mL; y k sale 2,14, no 2,15, porque el motor toma k en ν = 19, el entero inmediatamente inferior a ν_eff, mientras que la guía lee la fila ν = 18 de la tabla.",
  "governance.verificar.0.ref": "cg-19 (densidad del aire)",
  "governance.verificar.0.item":
    "ρ_A y su incertidumbre provienen de la medición de temperatura, presión y humedad del aire durante la calibración (fórmula CIPM, cg-19); ingrese los valores de su propia medición.",
  "governance.verificar.1.ref": "cg-19 (densidad de las pesas)",
  "governance.verificar.1.item":
    "ρ_B y su incertidumbre provienen del certificado del juego de pesas o de la clase OIML R 111-1.",
  "governance.verificar.2.ref": "cg-19 (balanza y termómetro)",
  "governance.verificar.2.item":
    "u_balanca combina la calibración y la resolución de la balanza para una pesada; u_termometro, la calibración y la resolución del termómetro: provienen de los certificados de sus equipos.",
  "governance.verificar.3.item":
    "El identificador del tipo de equipo es 'pipeta' — vale también para matraces aforados.",
  "governance.verificar.4.ref": "cg-19 (dilatación cúbica)",
  "governance.verificar.4.item":
    "Coeficiente de expansión cúbica = 3 × lineal (cg-19, nota); la semiamplitud es la del fabricante o, sin información, ±5 % de él.",
  "governance.verificar.5.ref": "cg-19 (correlaciones)",
  "governance.verificar.5.item":
    "Sin correlaciones modeladas entre las magnitudes de entrada (p. ej. densidad del agua/temperatura, tratadas mediante la ρ_W(t_w) integrada).",
  "governance.verificar.6.ref": "cg-19 (temperatura, pureza y evaporación)",
  "governance.verificar.6.item":
    "Ingrese la temperatura del aire (para la diferencia entre el agua y el instrumento), la mayor diferencia de temperatura medida dentro del agua, el límite de pureza del agua en ppm y la incertidumbre estándar de la evaporación (cero cuando la pesada sigue al ajuste del menisco o el instrumento se tapa).",
  "governance.omitted.0.appliesWhen":
    "instrumentos de pistón o variabilidad de manipulación relevante",
  "governance.omitted.0.ref": "cg-19 (manipulación)",
  "governance.omitted.0.component":
    "manipulación del instrumento (pipetas de pistón)",
  "governance.omitted.1.appliesWhen":
    "cuando el laboratorio la haya estimado: declárela como correlación entre I_L e I_E en el modelo",
  "governance.omitted.1.ref": "cg-19 (correlación entre las pesadas)",
  "governance.omitted.1.component":
    "la correlación r(I_L, I_E) entre las pesadas del recipiente lleno y vacío, que la guía llama débil y posiblemente despreciable, sin darle valor",
  "governance.omitted.2.appliesWhen": "cuando el laboratorio las identifique",
  "governance.omitted.2.ref": "cg-19 (masa)",
  "governance.omitted.2.component":
    "δm, influencias sobre la masa que u(I_L) y u(I_E) no cubren, para las que la guía no da valor",
  "governance.omitted.3.appliesWhen":
    "instrumentos graduados: un método con una tabla de llenados por punto",
  "governance.omitted.3.ref": "cg-19 (material graduado)",
  "governance.omitted.3.component":
    "varios puntos de una bureta o probeta graduada, cada uno con sus llenados",
  "governance.workedExample.source":
    "Recalculado de forma independiente: packages/method-templates/reference/independent-reference.py (fracciones exactas y mpmath, sin código del producto) a partir de las fórmulas y las entradas del ejemplo; la prueba coteja cada número declarado con él; k de la distribución t de Student al 95,45 % con el ν_eff de Welch–Satterthwaite truncado al entero inmediatamente inferior",
};
