import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración de instrumentos para pesar de funcionamiento no automático (NAWI) por error de indicación",
  description:
    "Calibración de instrumentos para pesar de funcionamiento no automático (balanzas electrónicas) por error de indicación E = indicación − m_ref (masa convencional de las pesas patrón), según EURAMET cg-18. Incertidumbre que combina la repetibilidad (tipo A), el redondeo en cero y con carga, la excentricidad, la incertidumbre de las pesas patrón, el empuje del aire y la deriva, por suma cuadrática; factor de cobertura k por Welch–Satterthwaite + t de Student al 95.45 % (Apéndice B3). Convección pospuesta ({{verify}}). Borrador pendiente de revisión metrológica.",
  "field.pontos_pesagem.label": "Puntos de calibración de pesada",
  "field.pontos_pesagem.column.carga_nominal.label": "Carga nominal del punto",
  "field.pontos_pesagem.column.m_ref.label":
    "Masa convencional de las pesas patrón (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Indicación en la prueba de error (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Incertidumbre expandida de las pesas patrón (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Factor k del certificado del patrón",
  "field.pontos_pesagem.column.resolucao.label":
    "Resolución / división de escala (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Incertidumbre por empuje del aire (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Límite de deriva de las pesas patrón (D)",
  "model.erro_indicacao.label": "Error de indicación (E)",
  "curveFit.aproximacao_erro.label":
    "Error de indicación aproximado por una recta por el origen (E_appr)",
  "model.erro_indicacao.quantity.I.label": "Indicación en el ensayo de error",
  "model.erro_indicacao.quantity.m_ref.label":
    "Masa convencional de los patrones",
  "model.erro_indicacao.quantity.dI_dig0.label": "Redondeo en cero",
  "model.erro_indicacao.quantity.dI_digL.label": "Redondeo con carga",
  "model.erro_indicacao.quantity.dI_rep.label":
    "Repetibilidad de una indicación",
  "model.erro_indicacao.quantity.dI_ecc.label": "Excentricidad",
  "model.erro_indicacao.quantity.dm_B.label": "Empuje del aire",
  "model.erro_indicacao.quantity.dm_D.label": "Deriva de los patrones",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "La calibración se realiza por comparación entre la masa convencional de las pesas patrón y la indicación del instrumento. El error de indicación es E = indicación − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition":
    "Masa convencional de los patrones de referencia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error de indicación (indicación − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition": "Resolución / división de escala.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertidumbre expandida (U = k·u_c).",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre estándar combinada se determinó según la EA-4/02 / cg-18 §7.1.3, combinando por suma cuadrática la repetibilidad (tipo A), el redondeo en cero y con carga, la excentricidad, la incertidumbre de los patrones, el empuje del aire y la deriva.",
  "certificate.section.2.paragraph.1":
    "La incertidumbre expandida es U = k·u_c, con el factor de cobertura k determinado a partir de los grados de libertad efectivos (Welch–Satterthwaite) y de la distribución t de Student para una probabilidad de cobertura de aproximadamente 95.45 % (cg-18 Apéndice B3). k tiende a 2 cuando predominan las contribuciones de tipo B y aumenta (p. ej. ~2.87 con carga cero) cuando predomina la repetibilidad. Cuando domina una contribución rectangular (las demás suman como máximo 0,3 de ella), k es el factor de la distribución rectangular, 1,65 para el 95 % (EA-4/02 §S9.14). El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "certificate.section.2.paragraph.2":
    "{{verify}} La contribución por convección (§7.1.2.4) no está incluida (relevante para la clase F1 o superior).",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.ponto_100g_h1.label":
    "Punto de 100 g (cg-18 Apéndice H1, clase E2, opción 1)",
  "scenario.aproximacao_h1.label":
    "Cuatro cargas y la aproximación del error por una recta por el origen (cg-18 Apéndice H1, empuje por la variación de temperatura, H1.4/A)",
  "governance.summary":
    "Plantilla genérica de masa, basada en una guía (EURAMET cg-18): calibración de balanza/NAWI por error de indicación, con el presupuesto de incertidumbre validado contra el ejemplo H1 de la guía. Borrador pendiente de revisión metrológica.",
  "governance.measurand": "E = indicación − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Tabla 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "ed.8 (dic/2025)",
  "governance.conformance.0.ref": "cg-18 (error de indicación)",
  "governance.conformance.0.note":
    "E = I − m_ref, donde I es la indicación de la PRUEBA DE ERROR (lectura neta con carga − sin carga) y m_ref es la masa convencional de las pesas patrón. La desviación estándar de repetibilidad s proviene de una prueba SEPARADA con ≥5 cargas; aquí se mantienen distintas.",
  "governance.conformance.1.ref": "cg-18 (incertidumbre de la indicación)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): redondeo en las lecturas en cero Y con carga (cada una rectangular d/(2√3)), repetibilidad (tipo A, s) y excentricidad. En un punto sin pesa (masa de referencia cero) la indicación es el propio cero: solo contribuyen el redondeo en cero y la repetibilidad, como en el ejemplo de la guía, y el redondeo con carga no entra.",
  "governance.conformance.2.ref":
    "cg-18 (incertidumbre de la masa de referencia)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: valor certificado U/k, empuje del aire y deriva.",
  "governance.conformance.3.ref": "cg-18 (incertidumbre combinada)",
  "governance.conformance.3.note":
    "Combinación por suma cuadrática (RSS), entradas no correlacionadas.",
  "governance.conformance.4.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.4.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.conformance.5.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.5.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "governance.verificar.0.item":
    "El empuje u(δm_B) entra como incertidumbre estándar (u_empuxo); calcúlelo con las ecuaciones de empuje de la cg-18, con la densidad del aire o con el emp de la clase de la pesa. Para pesas E2/E1 el empuje normalmente DOMINA el presupuesto: no use 0. El límite de deriva D de las pesas (deriva: D = k_D·U, con k_D entre 1 y 3, o el error máximo permitido de la clase sin historial, según la cg-18) entra como rectangular, u(δm_D) = D/√3; se completa automáticamente a partir del patrón de referencia seleccionado cuando el patrón declara un límite de deriva (editable); contrástelo con el certificado. Esta plantilla toma el empuje como incertidumbre estándar con distribución normal; el método de balanza por equilibrio de masa lo toma como rectangular de semiamplitud dada. Con el empuje dominante, aquí k sigue a Student (cerca de 2,00) y allí puede ser el factor rectangular 1,65, lo que da un U cerca de 17 % menor para el mismo presupuesto (en el ejemplo de 150 g de la guía: 0,00221 g frente a 0,00267 g).",
  "governance.verificar.1.item":
    "La convección depende de la situación: es relevante para la clase F1 o mejor y depende de la aclimatación; sume u(δm_conv)=Δm_conv/√3 cuando corresponda.",
  "governance.verificar.2.item":
    "El divisor de repetibilidad es s (indicación única de la prueba de error); use s/√N solo si la indicación reportada es la media de N lecturas. Aquí indicacao es una lectura única, por lo que se usa s.",
  "governance.verificar.3.item":
    "La masa convencional m_ref, la incertidumbre expandida U y el factor k de la pesa patrón se completan automáticamente a partir del patrón de referencia seleccionado (editable); contrástelos con el certificado del patrón antes de emitir (cg-18: u(δm_c) = U/k; en la mayoría de los certificados k=2). Para una carga de varias pesas, sume los δm_c de cada pesa ARITMÉTICAMENTE (correlacionados), no en cuadratura (cg-18; UKAS LAB 14): la suma aritmética ≥ suma cuadrática, por lo que es el tratamiento CONSERVADOR.",
  "governance.verificar.4.item":
    "CONFIRMADO (auditoría contra cg-18 Apéndice B3 + EA-4/02 Tabla E.1): el factor de cobertura k se CALCULA (ν_eff por Welch–Satterthwaite + t de Student bilateral al 95.45 %) y reproduce la tabla H1 de la guía (ν_eff≈15538, k=2.00 en el punto de 100 g). Las fórmulas de cobertura se mantuvieron sin cambios. ν_rep = n−1 = 4 vale para exactamente 5 lecturas de repetibilidad; términos de tipo B con ν=∞.",
  "governance.omitted.0.appliesWhen":
    "clase F1 o mejor; depende de la aclimatación",
  "governance.omitted.0.ref": "cg-18 (convección)",
  "governance.omitted.0.component": "Convección u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "instrumento multi-intervalo / de alcances múltiples (d varía con la carga)",
  "governance.omitted.1.ref": "cg-18 (división de escala)",
  "governance.omitted.1.component":
    "División de escala única: la plantilla usa un solo d (columna resolucao) tanto en cero (d₀) como con carga (d_L), es decir, supone d₀ = d_L. En un instrumento multi-intervalo d_I varía con la carga (nota de la cg-18 sobre instrumentos multi-intervalo): indique el d del intervalo de cada punto.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, Apéndice H1/A, opción 1, carga de 99,9999 g; los dígitos que imprime la guía (error, contribuciones, u(E), ν(eff), k y U(E)) y los demás números declarados se verifican con la referencia independiente packages/method-templates/reference/independent-reference.py",
  "field.repetibilidade.label": "Ensayo de repetibilidad",
  "field.repetibilidade.column.carga.label": "Carga de ensayo",
  "field.repetibilidade.column.leitura_1.label": "Lectura 1",
  "field.repetibilidade.column.leitura_2.label": "Lectura 2",
  "field.repetibilidade.column.leitura_3.label": "Lectura 3",
  "field.repetibilidade.column.leitura_4.label": "Lectura 4",
  "field.repetibilidade.column.leitura_5.label": "Lectura 5",
  "field.excentricidade.label": "Ensayo de excentricidad",
  "field.excentricidade.column.posicao.label": "Posición de la carga",
  "field.excentricidade.column.indicacao.label":
    "Indicación en la posición (I_Li)",
  "field.indicacao_centro.label": "Indicación con la carga en el centro (I_L1)",
  "field.carga_excentricidade.label":
    "Carga del ensayo de excentricidad (L_ecc)",
  "formula.media_repetibilidade.label": "Media del ensayo de repetibilidad",
  "formula.variancia.label": "Varianza de una indicación (s²)",
  "formula.desvio_padrao.label": "Desviación típica de una indicación (s)",
  "formula.maior_variancia.label":
    "Mayor varianza del ensayo de repetibilidad (s²)",
  "formula.diferenca_excentricidade.label":
    "Diferencia respecto de la indicación en el centro (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Diferencia absoluta respecto de la indicación en el centro",
  "formula.maior_diferenca_excentricidade.label":
    "Mayor diferencia de excentricidad (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "La desviación típica de repetibilidad declarada se refiere a una única indicación, y la mayor de ellas entra en la incertidumbre de cada punto (EURAMET cg-18 §7.1.1.3, §8.3). La excentricidad se declara por la diferencia ΔI_ecc entre la indicación en cada posición y la indicación con la carga en el centro, y por la mayor de ellas, que entra en la incertidumbre en proporción a la carga (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (incertidumbre en uso)",
  "governance.omitted.2.component":
    'Incertidumbre de un resultado de pesaje en uso: no es un resultado de la calibración. La cg-18 la admite como información anexa al certificado "sin pasar a formar parte de él", y depende de condiciones de uso que la calibración no mide (variación de temperatura en el lugar, empuje del aire sobre los objetos pesados, intervalo entre ajustes, modo de operación).',
  "governance.omitted.2.appliesWhen":
    "cuando el cliente pide la incertidumbre en uso; calcúlela con las condiciones de uso que él declare",
};
