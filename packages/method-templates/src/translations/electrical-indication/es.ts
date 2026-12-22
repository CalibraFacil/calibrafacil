import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración de multímetros (tensión DC) por error de indicación",
  description:
    "Calibración de multímetros digitales en tensión continua (DC) por comparación directa de la indicación con una fuente/calibrador de referencia. Error de indicación E = lectura media − valor aplicado (EA-4/02, ec. S9.1); incertidumbre por suma cuadrática de la repetibilidad/inestabilidad a corto plazo (tipo A), la resolución (rectangular, ½·resolución/√3, EA-4/02) y el patrón (U expandida del certificado dividida entre el k del propio certificado, EA-4/02). El factor de cobertura k se obtiene de la distribución t de Student con los grados de libertad efectivos (Welch–Satterthwaite) para aproximadamente el 95,45 %, como recomienda la cg-15 v3.0: con 3 lecturas la repetibilidad es una evaluación tipo A con menos de diez observaciones, y un k = 2 fijo puede dar una probabilidad de cobertura menor que el 95 % (EA-4/02). Solo DC; AC pospuesto. Borrador pendiente de revisión metrológica.",
  "field.pontos_tensao.label": "Puntos de calibración de tensión DC",
  "field.pontos_tensao.column.valor_referencia.label":
    "Tensión aplicada de referencia (valor convencional)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Incertidumbre expandida del patrón (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Factor k del certificado del patrón",
  "field.pontos_tensao.column.resolucao.label": "Resolución del instrumento",
  "field.pontos_tensao.column.leitura_1.label": "Lectura 1",
  "field.pontos_tensao.column.leitura_2.label": "Lectura 2",
  "field.pontos_tensao.column.leitura_3.label": "Lectura 3",
  "model.erro_tensao.label": "Error de indicación (E)",
  "model.erro_tensao.quantity.V_i.label": "Indicación media del multímetro",
  "model.erro_tensao.quantity.V_S.label": "Tensión aplicada por el patrón",
  "model.erro_tensao.quantity.dV_res.label": "Resolución del multímetro",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "La calibración se realiza por comparación directa entre la tensión DC aplicada de referencia (fuente/calibrador) y la indicación del multímetro. El error de indicación es E = lectura media − valor aplicado (EA-4/02 §S9.3, ec. S9.1).",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valor convencional de la tensión aplicada de referencia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error de indicación (indicación − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertidumbre expandida (U = k·u_c), con k declarado junto con el resultado.",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre estándar combinada se determinó según la EA-4/02, por suma cuadrática de las contribuciones de repetibilidad/inestabilidad a corto plazo, resolución (componente rectangular de semiamplitud ½·resolución, EA-4/02 §S9.7) y del patrón de referencia (EA-4/02 §S9.6); las tres contribuciones reportadas siguen la cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "El factor de cobertura k es el de la distribución t de Student con los grados de libertad efectivos ν(eff) de la incertidumbre estándar combinada (fórmula de Welch–Satterthwaite, EA-4/02 Anexo E), para una probabilidad de cobertura de aproximadamente el 95 %, como recomienda la cg-15 v3.0 §5.2.3.4 (Nota). Con 3 lecturas, la repetibilidad es una evaluación tipo A basada en menos de diez observaciones, y no se cumple el criterio de fiabilidad de la EA-4/02 §5.3 para k = 2: cuando la repetibilidad pesa en el presupuesto, k = 2 daría una probabilidad de cobertura menor que el 95 % (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Cuando domina la resolución (las demás contribuciones suman como máximo 0,3 de ella), la distribución resultante es esencialmente rectangular y el método de los grados de libertad efectivos no es aplicable (EA-4/02 §S9.11 y §S9.14): k es entonces el de la distribución rectangular, 1,65 para el 95 % (EA-4/02 §S9.12), y la declaración de incertidumbre indica que procede de esa distribución. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "certificate.section.2.paragraph.3":
    "Se aplica solo a tensión DC; AC pospuesto. El laboratorio incluye, cuando corresponde, las contribuciones situacionales (deriva, offset/no linealidad/ganancia, temperatura ambiente y tensión de red del calibrador — EA-4/02 §S9.8; FEM térmica — cg-15 v3.0 §3.4.2.1) (véase la lista “Componentes omitidos” del método).",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.ponto_10V.label":
    "Punto de 10 V DC, U_patrón 5 mV (k=2), resolución 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "Punto de 10 V DC con la repetibilidad dominante: U_patrón 0,2 mV (k=2), resolución 0,01 mV",
  "governance.summary":
    "Calibración de multímetro digital en tensión DC por error de indicación. BORRADOR pendiente de revisión metrológica: suma cuadrática (RSS) de repetibilidad/inestabilidad (tipo A), resolución (rectangular ½·resolución/√3, EA-4/02) y del patrón (U del certificado ÷ el k del propio certificado, EA-4/02). El factor k se obtiene de la distribución t con los grados de libertad efectivos (Welch–Satterthwaite), como recomienda la cg-15 v3.0: con 3 lecturas, un k = 2 fijo puede subestimar U cuando la repetibilidad pesa.",
  "governance.measurand":
    "E = lectura media − valor aplicado (EA-4/02, ec. S9.1)",
  "governance.source.0.section":
    "NOTA sobre la resolución del DMM y el factor de cobertura",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Suplemento 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 ec. (S9.1)",
  "governance.conformance.0.note":
    "El modelo de error de indicación E = lectura − valor aplicado sigue la ec. (S9.1): E_X = Vi_X − V_S (+ correcciones). La cg-15 solo trae los títulos de las columnas del certificado, no el modelo.",
  "governance.conformance.1.ref": "cg-15 (componentes de la incertidumbre)",
  "governance.conformance.1.note":
    "La incertidumbre reportada toma en cuenta la resolución y la inestabilidad a corto plazo del instrumento, sumadas en cuadratura a la componente del patrón (calibración). Son las tres componentes modeladas aquí.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolución)",
  "governance.conformance.2.note":
    "La corrección por resolución tiene límites de ½ del dígito menos significativo (½·resolución) ⇒ componente RECTANGULAR u = (resolución/2)/√3. (La NOTA de la cg-15 trata del factor de cobertura, no del divisor de la resolución.)",
  "governance.conformance.3.ref":
    "EA-4/02 M:2022 (incertidumbre del calibrador)",
  "governance.conformance.3.note":
    "El certificado del calibrador declara su PROPIO factor de cobertura (k=2 en el ejemplo de la EA-4/02). Por eso u_referencia = incerteza_referencia / k_referencia: k se declara, no se fija en 2.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (factor k)",
  "governance.conformance.4.note":
    "La cg-15 v3.0 sitúa el factor del 95 % entre 1,65 (domina la componente rectangular) y 2 (domina la componente normal), afirma que no existe una fórmula cerrada para k y RECOMIENDA elegir k de la distribución t con los grados de libertad efectivos ν_eff. La EA-4/02 solo admite un k = 2 fijo cuando ninguna contribución procede de una evaluación tipo A con menos de diez observaciones; aquí son 3 lecturas. De ahí k = t(ν_eff) por Welch–Satterthwaite, el mismo camino que fuerza/frecuencia/pesaje.",
  "governance.conformance.5.ref": "cg-15 (declaración de la incertidumbre)",
  "governance.conformance.5.note":
    "Frase estándar de declaración de la incertidumbre expandida: U es la incertidumbre estándar multiplicada por el factor de cobertura k, de modo que la probabilidad de cobertura corresponda aproximadamente al 95 %.",
  "governance.conformance.6.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.6.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.conformance.7.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.7.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "governance.verificar.0.ref": "cg-15 Tablas 1–2",
  "governance.verificar.0.item":
    "ALCANCE: solo tensión DC (la cg-15 también cubre corriente DC, resistencia y tensión/corriente AC — Tablas 1–2). AC POSPUESTO para la v1. La corriente DC y la resistencia usan el mismo modelo de error de indicación + RSS con sus propias unidades (plantillas separadas, por agregar después de la revisión).",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (incertidumbre del calibrador)",
  "governance.verificar.1.item":
    "La incertidumbre EXPANDIDA U del certificado del calibrador (incerteza_referencia) se completa automáticamente a partir del patrón de referencia seleccionado (editable) y más adelante se reduce a incertidumbre estándar con el k del propio certificado; contrástela con el certificado.",
  "governance.verificar.2.ref": "cg-15 (inestabilidad a corto plazo)",
  "governance.verificar.2.item":
    "3 lecturas repetidas; media aritmética. La cg-15 trata la inestabilidad a corto plazo de la lectura como componente del presupuesto.",
  "governance.verificar.3.item":
    "n=3 fijo para corresponder a las 3 columnas de lectura.",
  "governance.verificar.4.item":
    "Incertidumbre estándar de la MEDIA = s/√n (n=3). Si el resultado reportado se refiere a una lectura única, la EA-4/02 usaría s directamente.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (patrón de referencia)",
  "governance.verificar.5.item":
    "El valor convencional, la incertidumbre expandida U y el factor k del calibrador/patrón de referencia se completan automáticamente a partir del patrón de referencia seleccionado (editable); contrástelos con el certificado del calibrador antes de emitir.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (contribuciones situacionales)",
  "governance.verificar.6.item":
    "Sume componentes situacionales cuando el montaje lo requiera: las correcciones del calibrador de la EA-4/02 (deriva desde la última calibración, offset/no linealidad/ganancia, temperatura ambiente, tensión de red, efecto de carga en la entrada) y la FEM térmica (cero no anulado, cg-15). No modeladas: véase Componentes omitidos.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (factor k)",
  "governance.verificar.7.item":
    "DECISIÓN citada (no pendiente): k proviene de la distribución t con ν_eff, como recomienda la cg-15 v3.0, salvo cuando domina la resolución (las demás contribuciones suman como máximo 0,3 de ella): la salida es entonces esencialmente rectangular, el método de los grados de libertad efectivos no es aplicable y k es el de la distribución rectangular, 1,65 al 95 %, como hace la EA-4/02 en el ejemplo de 100 V. El motor identifica ese caso y la pantalla de revisión lo muestra. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "governance.omitted.0.appliesWhen":
    "calibrador fuera de su periodo de calibración vigente o con historial de deriva relevante",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (deriva del calibrador)",
  "governance.omitted.0.component":
    "Deriva del calibrador desde la última calibración: componente rectangular de la corrección δV_S (no modelada; la magnitud la ingresa el laboratorio).",
  "governance.omitted.1.appliesWhen":
    "uso fuera de las condiciones de la especificación de exactitud del calibrador, o punto alejado de los puntos de ajuste",
  "governance.omitted.1.ref":
    "EA-4/02 M:2022 (offset, no linealidad y ganancia)",
  "governance.omitted.1.component":
    "Efecto del offset, la no linealidad y las diferencias de ganancia del calibrador: componente rectangular de la corrección δV_S.",
  "governance.omitted.2.appliesWhen":
    "temperatura ambiente fuera del intervalo de la especificación del calibrador (p. ej. 18 °C a 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (temperatura ambiente)",
  "governance.omitted.2.component":
    "Desviación de la temperatura ambiente fuera del intervalo especificado del calibrador: componente rectangular de la corrección δV_S.",
  "governance.omitted.3.appliesWhen":
    "tensión de red fuera del intervalo de la especificación del calibrador (p. ej. 210 V a 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (tensión de red)",
  "governance.omitted.3.component":
    "Desviación de la tensión de red que alimenta al calibrador fuera del intervalo especificado: componente rectangular de la corrección δV_S.",
  "governance.omitted.4.appliesWhen":
    "resistencia de carga en los bornes del calibrador por debajo del mínimo especificado (p. ej. < 100 kΩ)",
  "governance.omitted.4.ref": "EA-4/02 M:2022 (efecto de carga en la entrada)",
  "governance.omitted.4.component":
    "Efecto de carga debido a la resistencia de entrada finita del DMM: componente de la corrección δV_S.",
  "governance.omitted.5.appliesWhen": "cero no anulado según la cg-15",
  "governance.omitted.5.ref": "cg-15 (FEM térmica)",
  "governance.omitted.5.component":
    "Fuerza electromotriz (FEM) térmica: cero no anulado.",
  "governance.omitted.6.appliesWhen":
    "calibración en corriente/tensión alterna (AC)",
  "governance.omitted.6.ref": "cg-15 Tablas 1–2",
  "governance.omitted.6.component":
    "Tensión/corriente AC, reactancia y fase: método solo DC; AC pospuesto para la v1.",
  "governance.workedExample.source":
    "Recalculado de forma independiente: packages/method-templates/reference/independent-reference.py (fracciones exactas y mpmath, sin código del producto) a partir de las fórmulas y las entradas del ejemplo; la prueba verifica con él cada número declarado",
};
