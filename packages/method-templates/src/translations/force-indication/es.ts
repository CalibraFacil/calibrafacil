import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración de fuerza por error de indicación",
  description:
    "Calibración de instrumentos de medición de fuerza (dinamómetros/celdas de carga) por comparación directa con una fuerza de referencia. Error de indicación E = lectura media − valor de referencia; incertidumbre expandida que combina la repetibilidad (tipo A), la resolución (contada dos veces → triangular r/√6), la contribución del patrón (W_cal/2 con el k del certificado), la deriva de la sensibilidad y la temperatura, por suma cuadrática (EURAMET cg-04 ec. 26). Factor de cobertura k por Welch–Satterthwaite + t de Student al 95.45 % (EA-4/02 Anexo E). Borrador pendiente de revisión metrológica.",
  "field.pontos_forca.label": "Puntos de calibración de fuerza",
  "field.pontos_forca.column.valor_referencia.label":
    "Fuerza de referencia (valor convencional)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incertidumbre expandida del patrón (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Factor k del certificado del patrón",
  "field.pontos_forca.column.resolucao.label": "Resolución del instrumento",
  "field.pontos_forca.column.u_deriva.label":
    "Incertidumbre por deriva de la sensibilidad (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Incertidumbre por efecto de la temperatura (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Lectura 1",
  "field.pontos_forca.column.leitura_2.label": "Lectura 2",
  "field.pontos_forca.column.leitura_3.label": "Lectura 3",
  "model.erro_forca.label": "Error de indicación (E)",
  "model.erro_forca.quantity.F_i.label": "Indicación media del instrumento",
  "model.erro_forca.quantity.F_ref.label": "Fuerza de referencia",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Resolución de la lectura de cero",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolución de la lectura con carga",
  "model.erro_forca.quantity.dF_deriva.label": "Deriva de la sensibilidad",
  "model.erro_forca.quantity.dF_temperatura.label": "Efecto de la temperatura",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "La calibración se realiza por comparación directa entre la fuerza de referencia aplicada y la indicación del instrumento. El error de indicación es E = indicación media − valor de referencia (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valor convencional de la fuerza de referencia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error de indicación (indicación − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertidumbre expandida (U = k·u_c), con k declarado junto con el resultado.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Factor de cobertura por t de Student a ≈95.45 % (Welch–Satterthwaite); varía con los grados de libertad efectivos.",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre estándar combinada se determinó según la EURAMET cg-04 §7.1 (ec. 26) y la EA-4/02, combinando por suma cuadrática las contribuciones de repetibilidad (tipo A), resolución (contada en cero y con carga), patrón de referencia, deriva de la sensibilidad y efecto de la temperatura.",
  "certificate.section.2.paragraph.1":
    "La incertidumbre expandida es U = k·u_c, con el factor de cobertura k determinado a partir de los grados de libertad efectivos (Welch–Satterthwaite) y de la distribución t de Student para una probabilidad de cobertura de aproximadamente 95.45 % (EA-4/02 Anexo E). Como el ensayo usa 3 lecturas (menos de 10 observaciones), no es aplicable un k = 2 fijo (EA-4/02 §5.3): k tiende a 2 cuando predominan los términos de tipo B y aumenta cuando predomina la repetibilidad. Cuando domina una contribución rectangular (las demás suman como máximo 0,3 de ella), k es el factor de la distribución rectangular, 1,65 para el 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "El laboratorio incluye, cuando corresponde, las contribuciones situacionales de la EURAMET cg-04 §7.1 (reversibilidad/histéresis, carga final, componentes parásitas/reproducibilidad, esquema de tiempo de carga, aproximaciones a la ecuación de interpolación, sustitución del indicador, fuerza dinámica y efectos electromagnéticos); consulte la lista “Componentes omitidos” del método, que indica dónde y cuándo se aplica cada una.",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.ponto_1kN.label":
    "Punto de 1 kN, U_patrón 0.5 N (k=2), resolución 0.1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punto de 1 kN con U_patrón 0.01 N: domina la repetibilidad",
  "governance.summary":
    "Calibración de fuerza por error de indicación (dinamómetro / celda de carga) por comparación directa con una fuerza de referencia. BORRADOR pendiente de revisión metrológica: modela la repetibilidad, la resolución (en cero y con carga), el patrón de referencia, la deriva y la temperatura; las demás contribuciones de la cg-04 son situacionales (véase Componentes omitidos).",
  "governance.measurand": "E = lectura media − fuerza de referencia",
  "governance.source.0.section": "ec. (26) + Anexo A ec. (19) + Anexo B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Anexo E (ec. E.1 + Tabla E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 ec. (26)",
  "governance.conformance.0.note":
    "Las contribuciones se suman en cuadratura (RSS) y la incertidumbre expandida es W = k·w_c. Esta plantilla suma de esa forma la repetibilidad, la resolución, el patrón de referencia, la deriva de la sensibilidad y la temperatura; k se calcula, no se fija en 2.",
  "governance.conformance.1.ref": 'cg-04 v3.0 ("Calibration uncertainty")',
  "governance.conformance.1.note":
    "La contribución del patrón de referencia es W_cal/2: la mitad de la incertidumbre expandida de la Sección 6, es decir, la incertidumbre expandida del certificado dividida entre el factor k de ESE certificado. Por eso u_referencia = incerteza_referencia / k_referencia (k se declara, no se supone).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 Anexo A ec. (19) + Anexo B (w_res)",
  "governance.conformance.2.note":
    "La resolución del indicador se cuenta DOS veces (lectura en cero Y con carga), cada componente rectangular r/(2√3), en cuadratura, lo que equivale a una distribución triangular r/√6. Por eso u_resolucao = resolucao/√6 (no resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anexo E",
  "governance.conformance.3.note":
    "Un k = 2 fijo exige que ningún término de tipo A provenga de menos de diez observaciones. Como el ensayo usa 3 lecturas (ν = n−1 = 2), k se obtiene mediante ν_eff de Welch–Satterthwaite (ec. E.1) y t de Student al 95.45 % (Tabla E.1); los términos de tipo B tienen ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "El modelo de error de indicación E = indicación media − valor de referencia sigue la calibración de instrumentos de medición de fuerza (ISO 376) descrita en la Sección 6.",
  "governance.conformance.5.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.5.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.conformance.6.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.6.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "VALOR por ingresar: incertidumbre estándar de la deriva de la sensibilidad (u_deriva). Rectangular, ± la mayor variación entre calibraciones consecutivas dividida entre √3. Use 0 solo si no hay historial de deriva; de lo contrario, ingrese el valor de su instrumento.",
  "governance.verificar.1.ref": "cg-04 v3.0 ec. (29) (w_TCS)",
  "governance.verificar.1.item":
    "VALOR por ingresar: incertidumbre estándar por efecto de la temperatura en la sensibilidad (u_temperatura), ec. 29, rectangular. Use 0 cuando el uso sea a la temperatura de calibración; fuera de ella, ingrese el valor según el coeficiente TCS de su sensor.",
  "governance.verificar.2.ref":
    'cg-04 v3.0 ("Calibration uncertainty" = W_cal/2)',
  "governance.verificar.2.item":
    "El valor convencional, la incertidumbre expandida U y el factor k del patrón de referencia se completan automáticamente a partir del patrón de referencia seleccionado (editable); contrástelos con el certificado del patrón antes de emitir.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "La repetibilidad (tipo A) usa la incertidumbre estándar de la MEDIA = s/√n (n=3). Si el resultado se aplica a una lectura única en lugar de la media, se usa s directamente: punto de decisión para la revisión.",
  "governance.verificar.4.ref": "cg-04 v3.0 (contribuciones situacionales)",
  "governance.verificar.4.item":
    "Las contribuciones situacionales de la cg-04 (reversibilidad, carga final, parásitas/reproducibilidad, esquema de tiempo de carga, aproximaciones a la interpolación, sustitución del indicador, fuerza dinámica, electromagnéticas) NO están en el modelo; súmelas cuando el uso corresponda al caso indicado en Componentes omitidos.",
  "governance.omitted.0.appliesWhen":
    "uso en mediciones con fuerza decreciente, sin corrección basada en los datos de calibración",
  "governance.omitted.0.ref": "cg-04 v3.0 ec. (27)",
  "governance.omitted.0.component":
    "Reversibilidad / histéresis — w_rev = v/(100%·√3) (rectangular), v = error relativo de reversibilidad (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "uso en compresión fuera de las condiciones del ensayo de carga de la ISO 376, o uso en tracción",
  "governance.omitted.1.ref": "cg-04 v3.0 (carga final)",
  "governance.omitted.1.component":
    "Condiciones de carga final (end-loading): ensayo de cojinetes de carga (bearing pad) de la ISO 376",
  "governance.omitted.2.appliesWhen":
    "uso sujeto a componentes parásitas mayores que las de la calibración; sume la componente girando el instrumento alrededor de su eje entre series",
  "governance.omitted.2.ref":
    "cg-04 v3.0 (componentes parásitas / reproducibilidad)",
  "governance.omitted.2.component":
    "Componentes parásitas / reproducibilidad (rotación/reposicionamiento): la reproducibilidad solo vale para la media de 3 series en la máquina de calibración",
  "governance.omitted.3.appliesWhen":
    "instrumento sensible al tiempo de carga; súmelo cuando la fluencia (creep) o la deriva no cubran el efecto",
  "governance.omitted.3.ref": "cg-04 v3.0 (esquema de tiempo de carga)",
  "governance.omitted.3.component":
    "Esquema de tiempo de carga: diferencia entre la espera de 30 s de la ISO 376 y el uso posterior (p. ej. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "uso de interpolación lineal entre puntos en el indicador en lugar de la ecuación de calibración del certificado",
  "governance.omitted.4.ref": "cg-04 v3.0 (aproximaciones a la ecuación)",
  "governance.omitted.4.component":
    "Aproximaciones lineales a la ecuación de interpolación / ecuación de calibración",
  "governance.omitted.5.appliesWhen":
    "transductor usado con un indicador distinto del de la calibración",
  "governance.omitted.5.ref": "cg-04 v3.0 (sustitución del indicador)",
  "governance.omitted.5.component":
    "Efecto de la sustitución del indicador: desviación entre el indicador de la calibración y el de uso",
  "governance.omitted.6.appliesWhen":
    "uso en condiciones dinámicas (respuesta en frecuencia)",
  "governance.omitted.6.ref": "cg-04 v3.0 (fuerza dinámica)",
  "governance.omitted.6.component":
    "Naturaleza dinámica de la fuerza medida: requiere un análisis de medición dinámica (no detallado en la cg-04)",
  "governance.omitted.7.appliesWhen":
    "uso en un ambiente sujeto a interferencia electromagnética relevante",
  "governance.omitted.7.ref": "cg-04 v3.0 (efectos electromagnéticos)",
  "governance.omitted.7.component":
    "Efectos electromagnéticos (EMC): pueden afectar significativamente la medición",
  "governance.workedExample.source":
    "Recalculado de forma independiente: packages/method-templates/reference/independent-reference.py (fracciones exactas y mpmath, sin código del producto) a partir de las fórmulas y las entradas del ejemplo; la prueba verifica con él cada número declarado",
};
