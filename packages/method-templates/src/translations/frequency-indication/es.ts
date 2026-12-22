import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración de tacómetros por error de indicación",
  description:
    "Calibración de tacómetros por comparación directa de la velocidad de rotación indicada con una referencia (rpm). Error de indicación E = lectura media − valor de referencia; incertidumbre expandida que combina la repetibilidad (tipo A), la resolución del instrumento, la contribución del patrón (U del certificado ÷ el k del propio certificado), la deriva/envejecimiento del patrón y la resolución de lectura del patrón, por suma cuadrática (EA-4/02). Factor de cobertura k por Welch–Satterthwaite + t de Student al 95.45 % (EA-4/02 Anexo E). No existe una guía específica de la disciplina para frecuencia/rotación: solo la EA-4/02 genérica. Borrador pendiente de revisión metrológica.",
  "field.pontos_rotacao.label": "Puntos de calibración de rotación",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Velocidad de rotación de referencia (valor convencional)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Incertidumbre expandida del patrón (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Factor k del certificado del patrón",
  "field.pontos_rotacao.column.resolucao.label": "Resolución del instrumento",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Límite de deriva/envejecimiento del patrón (± variación máxima)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Incertidumbre por resolución de lectura del patrón",
  "field.pontos_rotacao.column.leitura_1.label": "Lectura 1",
  "field.pontos_rotacao.column.leitura_2.label": "Lectura 2",
  "field.pontos_rotacao.column.leitura_3.label": "Lectura 3",
  "model.erro_rotacao.label": "Error de indicación (E)",
  "model.erro_rotacao.quantity.n_i.label": "Indicación media del tacómetro",
  "model.erro_rotacao.quantity.n_ref.label":
    "Velocidad de rotación de referencia",
  "model.erro_rotacao.quantity.dn_res.label": "Resolución del tacómetro",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Deriva y envejecimiento del patrón de referencia",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Resolución de lectura del patrón de referencia",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "La calibración se realiza por comparación directa entre la velocidad de rotación de referencia y la indicación del tacómetro. El error de indicación es E = indicación media − valor de referencia.",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valor convencional de la velocidad de rotación de referencia.",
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
    "La incertidumbre estándar combinada se determinó según la EA-4/02 (§4.1), combinando por suma cuadrática las contribuciones de repetibilidad (tipo A), resolución del instrumento, patrón de referencia, deriva/envejecimiento del patrón y resolución de lectura del patrón.",
  "certificate.section.2.paragraph.1":
    "La incertidumbre expandida es U = k·u_c, con el factor de cobertura k determinado a partir de los grados de libertad efectivos (Welch–Satterthwaite) y de la distribución t de Student para una probabilidad de cobertura de aproximadamente 95.45 % (EA-4/02 Anexo E). Como el ensayo usa 3 lecturas (menos de 10 observaciones), no es aplicable un k = 2 fijo (EA-4/02 §5.3): k tiende a 2 cuando predominan los términos de tipo B y aumenta cuando predomina la repetibilidad. Cuando domina una contribución rectangular (las demás suman como máximo 0,3 de ella), k es el factor de la distribución rectangular, 1,65 para el 95 % (EA-4/02 §S9.14). El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "certificate.section.2.paragraph.2":
    "Trazabilidad: la velocidad de rotación de referencia es trazable al SI (segundo / hertz) mediante la cadena de calibración del patrón de referencia declarada en su certificado; este método no agrega un patrón de tiempo/frecuencia propio. No existe una guía específica de la disciplina para rotación/frecuencia: se aplica la EA-4/02 genérica, que puede requerir un complemento específico del área (§1.1).",
  "certificate.section.2.paragraph.3":
    "El laboratorio incluye, cuando corresponde, las contribuciones de la disciplina no modeladas (reproducibilidad entre montajes/ángulos, base de tiempo/tiempo de compuerta, cuantización del estroboscopio en la lectura óptica frente a la de contacto); consulte la lista “Componentes omitidos” del método, que indica dónde y cuándo se aplica cada una.",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.ponto_1500rpm.label":
    "Punto de 1500 rpm, U_patrón 1.0 rpm (k=2), resolución 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "Punto de 1500 rpm con U_patrón 0.02 rpm: domina la repetibilidad",
  "governance.summary":
    "Calibración de tacómetro por error de indicación (rpm) por comparación directa con una velocidad de rotación de referencia. BORRADOR pendiente de revisión metrológica: modela la repetibilidad, la resolución, el patrón de referencia, la deriva/envejecimiento del patrón y la resolución de lectura del patrón; las contribuciones de la disciplina (reproducibilidad, base de tiempo, cuantización del estroboscopio) son situacionales (véase Componentes omitidos). No existe una guía específica de la disciplina: solo la EA-4/02 genérica.",
  "governance.measurand": "E = lectura media − valor de referencia (rpm)",
  "governance.source.0.section": "Anexo E (ec. E.1 + Tabla E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (suma cuadrática)",
  "governance.conformance.0.note":
    "Las contribuciones se suman en cuadratura (RSS) y la incertidumbre expandida es U = k·u_c. Esta plantilla suma de esa forma la repetibilidad, la resolución, el patrón de referencia, la deriva/envejecimiento del patrón y la resolución de lectura del patrón; k se calcula, no se fija en 2.",
  "governance.conformance.1.ref": "EA-4/02 M:2022 (incertidumbre del patrón)",
  "governance.conformance.1.note":
    "La contribución del patrón de referencia adopta la incertidumbre estándar TAL COMO LA DA el certificado: la incertidumbre expandida del certificado dividida entre el factor k de ESE certificado. Por eso u_referencia = incerteza_referencia / k_referencia (k se declara, no se supone).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolución)",
  "governance.conformance.2.note":
    "La resolución del instrumento se trata como una distribución rectangular de semiamplitud resolución/2, dividida entre √3. Por eso u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anexo E",
  "governance.conformance.3.note":
    "Un k = 2 fijo exige que ningún término de tipo A provenga de menos de diez observaciones. Como el ensayo usa 3 lecturas (ν = n−1 = 2), k se obtiene mediante ν_eff de Welch–Satterthwaite (ec. E.1) y t de Student al 95.45 % (Tabla E.1); los términos de tipo B tienen ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (trazabilidad)",
  "governance.conformance.4.note":
    "La velocidad de rotación de referencia es trazable al SI (segundo / hertz) mediante la cadena de calibración del patrón, declarada en el certificado del patrón; este método no agrega un patrón de tiempo/frecuencia propio. No existe una guía específica de la disciplina para rotación/frecuencia: se aplica la EA-4/02 genérica, que puede requerir un complemento específico del área.",
  "governance.conformance.5.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.5.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.conformance.6.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.6.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (patrón de referencia)",
  "governance.verificar.0.item":
    "El valor convencional, la incertidumbre expandida U y el factor k del patrón de referencia se completan automáticamente a partir del patrón de referencia seleccionado (editable); contrástelos con el certificado del patrón antes de emitir.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (deriva del patrón)",
  "governance.verificar.1.item":
    "El límite de deriva/envejecimiento del patrón de referencia (deriva_padrao), la mayor variación ± esperada entre calibraciones, entra como rectangular, u = límite/√3; se completa automáticamente a partir del patrón de referencia seleccionado cuando el patrón declara un límite de deriva (editable); 0 sin historial: contrástelo con el certificado.",
  "governance.verificar.2.ref":
    "EA-4/02 M:2022 (resolución de lectura del patrón)",
  "governance.verificar.2.item":
    "VALOR por ingresar: incertidumbre estándar de la resolución de LECTURA del patrón (u_resolucao_referencia), cuando la referencia se LEE (estroboscopio/contador) en lugar de ser un valor convencional certificado. Use 0 cuando la referencia sea un punto de ajuste certificado; de lo contrario, ingrese el valor del último dígito de su patrón.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (repetibilidad)",
  "governance.verificar.3.item":
    "La repetibilidad (tipo A) usa la incertidumbre estándar de la MEDIA = s/√n (n=3). Si el resultado se aplica a una lectura única en lugar de la media, se usa s directamente: punto de decisión para la revisión.",
  "governance.verificar.4.ref": "EA-4/02 M:2022 (sin guía de la disciplina)",
  "governance.verificar.4.item":
    "No existe una EURAMET cg específica para rotación/frecuencia: solo la EA-4/02 genérica. El metrólogo debe confirmar el procedimiento de calibración, el método de lectura (óptico o por contacto) y la trazabilidad al SI (segundo/hertz); ingrese el código de procedimiento real del laboratorio.",
  "governance.verificar.5.ref":
    "EA-4/02 M:2022 (contribuciones de la disciplina)",
  "governance.verificar.5.item":
    "Las contribuciones de la disciplina (reproducibilidad entre montajes/ángulos, base de tiempo/tiempo de compuerta, cuantización del estroboscopio) NO están en el modelo; súmelas cuando el uso corresponda al caso indicado en Componentes omitidos.",
  "governance.omitted.0.appliesWhen":
    "uso sujeto a un montaje/ángulo de lectura distintos de los de la calibración; sume la componente repitiendo series en posiciones distintas",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (reproducibilidad del montaje)",
  "governance.omitted.0.component":
    "Reproducibilidad entre montajes/ángulos de lectura: variación al reposicionar el sensor sobre el eje entre series",
  "governance.omitted.1.appliesWhen":
    "lectura por conteo de pulsos con una ventana de tiempo corta, en la que la cuantización de la base de tiempo es relevante frente a la resolución",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (base de tiempo)",
  "governance.omitted.1.component":
    "Base de tiempo / tiempo de compuerta: ventana de conteo del contador de frecuencia del patrón o del instrumento",
  "governance.omitted.2.appliesWhen":
    "lectura óptica con estroboscopio (en lugar de un sensor de contacto); sume el paso de barrido como rectangular",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (estroboscopio)",
  "governance.omitted.2.component":
    "Cuantización del estroboscopio: paso de barrido de frecuencia en la lectura óptica con estroboscopio",
  "governance.workedExample.source":
    "Recalculado de forma independiente: packages/method-templates/reference/independent-reference.py (fracciones exactas y mpmath, sin código del producto) a partir de las fórmulas y las entradas del ejemplo; la prueba verifica con él cada número declarado",
};
