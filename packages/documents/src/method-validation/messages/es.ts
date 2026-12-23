import type { MethodValidationRecordMessages } from "./types.js";

export const es: MethodValidationRecordMessages = {
  title: "Registro de validación del método",
  laboratory: "Laboratorio",
  method: "Método",
  version: "Versión",
  status: "Estado",
  statuses: {
    DRAFT: "Borrador",
    PENDING_APPROVAL: "En espera de revisión técnica",
    TECHNICAL_REVIEWED: "Revisado técnicamente",
    PUBLISHED: "Publicado",
    ARCHIVED: "Archivado",
  },
  template: "Plantilla de origen",
  templateAwaits:
    "La plantilla es un borrador escrito y revisado por agentes de IA, sin revisión de un metrólogo; espera la validación del propio laboratorio.",
  noTemplate: "Ninguna: método escrito por el laboratorio",
  accredited: "Dentro del alcance acreditado",
  scopeStatement: {
    inside: (at, lines) =>
      `Sí, el ${at}: líneas del alcance vigente que cubren este método: ${lines}; la validación de esta versión por el laboratorio está registrada. Es una declaración en ese momento; cada calibración se comprueba punto por punto frente al alcance en la emisión.`,
    lab_not_accredited: (at) =>
      `No, el ${at}: el laboratorio no tenía acreditación vigente. Es una declaración en ese momento.`,
    not_validated: (at) =>
      `No, el ${at}: la validación de esta versión por el laboratorio no está registrada. Es una declaración en ese momento.`,
    no_scope_line: (at) =>
      `No, el ${at}: ninguna línea del alcance vigente cubre este método. Es una declaración en ese momento.`,
  },
  yes: "Sí",
  no: "No",
  basis: "Evidencia registrada",
  bases: { publication: "Publicación", technical_review: "Revisión técnica" },
  identityTitle:
    "1. Identificación del software (ISO/IEC 17025 6.4.13 y 7.11.2)",
  applicationRelease: "Versión de la aplicación en la publicación",
  notRecorded: "no registrada",
  engine: "Motor de cálculo (versión y contrato)",
  moduleSha256: "SHA-256 del módulo del motor",
  methodFingerprint: "Huella del método",
  publicationFingerprint: "Huella de la publicación",
  verify:
    "Para verificar: calcule el SHA-256 de packages/math-engine/wasm/calibra_math_engine.wasm en la versión de la aplicación indicada y compárelo con el valor impreso, que el dosier de validación del motor (validation/math-engine/v<versión>) también registra; la huella del método es el SHA-256 de la definición normalizada guardada con esta versión, y cada calibración hecha con ella registra la misma huella.",
  procedureTitle:
    "2. Procedimiento de validación utilizado (ISO/IEC 17025 7.2.2.4 a)",
  procedure: [
    "El motor evaluó cada escenario de vista previa siguiente con aritmética exacta: la ley de propagación de la incertidumbre de la GUM (JCGM 100), los grados de libertad efectivos por Welch–Satterthwaite y el factor de cobertura de la distribución t de Student a la probabilidad declarada.",
    "En cada resultado, el motor comprobó si el término de segundo orden de la GUM (JCGM 100, enmienda 1) es significativo y si domina una contribución rectangular, triangular o en U; donde uno de esos diagnósticos pone en duda el intervalo de primer orden, la aprobación exige una validación por Monte Carlo (JCGM 101, cláusula 8) que no muestre más corto el intervalo de la GUM.",
    "El compilador comprobó las dimensiones de cada fórmula y modelo, los papeles de las tablas y columnas y que el método rellena un certificado; la publicación rechaza lo que falla.",
    "El motor tiene su propio dosier de validación; este registro cubre lo que el laboratorio configuró con él y no sustituye la comparación con un resultado de referencia que el laboratorio registra en la sección 8.",
  ],
  measuresTitle: "3. Qué mide el método (ISO/IEC 17025 7.2.2.4 b)",
  measurand: "Mensurando",
  measurementFunction: "Función de medición",
  unit: "Unidad",
  table: "Tabla",
  phase: "Fase",
  phases: { before: "antes del ajuste", after: "después del ajuste" },
  coverage: "Cobertura",
  coverageProbability: (probability) =>
    `probabilidad de cobertura ${probability}`,
  coverageFactor: (factor, probability) =>
    `factor de cobertura fijo k = ${factor}, declarado para la probabilidad ${probability}`,
  degreesOfFreedomRule: {
    truncated: "k tomado en los grados de libertad efectivos truncados",
    fractional: "k tomado en los grados de libertad efectivos con la fracción",
    none: "regla de los grados de libertad no declarada",
  },
  dominantContribution: {
    distribution_factor:
      "contribución no normal dominante: factor de la distribución dominante con las demás contribuciones",
    student_t: "contribución no normal dominante: factor de la distribución t",
    none: "tratamiento de la contribución dominante no declarado",
  },
  dominantTaken: (quantity, distribution, k) =>
    `Contribución dominante: ${quantity} (${distribution}); k = ${k}, de su distribución con las demás contribuciones.`,
  enlargedQuantities: (quantities) =>
    `Contribuciones ampliadas por su propio factor t: ${quantities}.`,
  noCoverage: "no declarada",
  quantities: "Magnitudes de entrada",
  symbol: "Símbolo",
  quantity: "Magnitud",
  source: "Origen",
  sources: {
    column: (table, column) => `columna ${column} de la tabla ${table}`,
    input: (key) => `campo ${key}`,
    formula: (key) => `fórmula ${key}`,
    constant: (value) => `constante ${value}`,
    observations: "observaciones repetidas",
  },
  evaluation: "Evaluación",
  evaluations: {
    standard: "Incertidumbre típica",
    typeA: "Tipo A",
    normal: "Normal (U y k)",
    rectangular: "Rectangular",
    triangular: "Triangular",
    uShaped: "En U",
    custom: "Divisor declarado",
    typeAStated: "Tipo A, por la dispersión de una lectura",
    typeAPooled: "Tipo A, repetibilidad combinada",
    trapezoidal: "Trapezoidal",
    curvilinearTrapezoid: "Trapezoidal curvilínea (límites inexactos)",
    influences: "Resultado anterior, por sus influencias",
    measurementModel: "Resultado de un modelo anterior",
  },
  parameters: {
    standardUncertainty: "u",
    expandedUncertainty: "U",
    coverageFactor: "k",
    halfWidth: "semiamplitud",
    lower: "límite inferior",
    upper: "límite superior",
    divisor: "divisor",
    observations: "observaciones",
    variance: "varianza",
    standardDeviation: "s",
    averagedReadings: "lecturas promediadas",
    beta: "β",
    limitHalfWidth: "incertidumbre de cada límite",
  },
  degreesOfFreedom: "Grados de libertad",
  formulasTitle: "Fórmulas de la hoja de cálculo",
  key: "Clave",
  expression: "Expresión",
  decisionRuleTitle: "Regla de decisión (ISO/IEC 17025 7.8.6)",
  noDecisionRule:
    "El método no declara regla de decisión ni límites de tolerancia.",
  decisionRules: {
    simple_acceptance: "Aceptación simple",
    guarded_acceptance: "Aceptación con banda de guarda",
    guarded_rejection: "Rechazo con banda de guarda",
    non_binary: "Declaración no binaria",
  },
  specification: "Especificación",
  guardBand: (multiplier) => `banda de guarda w = ${multiplier} · U`,
  conformanceOnCertificate:
    "el certificado declara la probabilidad de conformidad de cada punto",
  scenariosTitle:
    "4. Escenarios evaluados, resultados y presupuestos (ISO/IEC 17025 7.2.2.4 c y d)",
  digitsNote:
    "Los números son los del motor, con seis cifras significativas; la evidencia guardada conserva todas las cifras.",
  inputs: "Entradas del escenario",
  name: "Nombre",
  value: "Valor",
  point: (row) => `punto ${row}`,
  result: "Resultado",
  combinedUncertainty: "u_c",
  effectiveDegreesOfFreedom: "ν_eff",
  coverageFactorTaken: "k (grados de libertad en que se tomó)",
  expandedUncertainty: "U",
  budget: "Presupuesto de incertidumbre",
  estimate: "Estimación",
  standardUncertainty: "u(xᵢ)",
  sensitivity: "cᵢ",
  share: "Parte de u_c²",
  diagnostics: "Diagnósticos",
  noDiagnostics: "Ningún diagnóstico.",
  diagnosticActions: {
    monte_carlo:
      "pone en duda el intervalo de primer orden: validado por Monte Carlo (sección 5)",
    shown_at_review:
      "mostrado en la revisión técnica; el producto no exige otra acción",
  },
  diagnosticNames: {
    DIAG_ZERO_COMBINED_UNCERTAINTY: "Incertidumbre combinada nula",
    DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
      "Grados de libertad efectivos por debajo de uno",
    DIAG_EXPLICIT_SENSITIVITY:
      "Un coeficiente de sensibilidad indicado sustituyó al calculado",
    DIAG_NON_SMOOTH_MODEL:
      "El modelo usa una función sin derivada; las magnitudes en ella toman la sensibilidad indicada",
    DIAG_COVARIANCE_TERMS_INCLUDED:
      "Correlaciones o covarianzas declaradas entraron en la incertidumbre combinada",
    DIAG_DEGREES_OF_FREEDOM_CORRELATED:
      "Con magnitudes correlacionadas, los grados de libertad efectivos son los de la generalización para entradas correlacionadas",
    DIAG_COVERAGE_FACTOR_FIXED:
      "El factor de cobertura es el que fija el modelo",
    DIAG_TYPE_A_ESTIMATE_GIVEN:
      "Una magnitud de Tipo A tiene estimación propia, no la media de sus lecturas",
    DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION: "Contribución no normal dominante",
    DIAG_SECOND_ORDER_SIGNIFICANT: "Término de segundo orden significativo",
    DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
      "El modelo deja de estar definido a menos de una incertidumbre típica de una estimación",
    DIAG_SECOND_ORDER_CORRELATED_INPUTS:
      "Con correlaciones declaradas, la evaluación de segundo orden tomó las magnitudes relacionadas como conjuntamente normales",
    DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
      "La evaluación de segundo orden tomó la curtosis normal para algunas entradas",
    DIAG_SECOND_ORDER_UNAVAILABLE:
      "La evaluación de segundo orden no pudo hacerse",
    DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
      "Algunas magnitudes quedaron fuera de la evaluación de segundo orden",
    DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Varianza de segundo orden negativa",
    DIAG_SECOND_ORDER_RATIO_UNDEFINED:
      "Con incertidumbre combinada nula, la razón de segundo orden no existe",
    DIAG_MONTE_CARLO_NOT_VALIDATED:
      "La simulación de Monte Carlo no validó el intervalo",
    DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
      "La simulación de Monte Carlo no pudo decidir la validación",
    DIAG_MONTE_CARLO_NOT_STABILIZED:
      "La simulación de Monte Carlo adaptativa no se estabilizó",
    DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
      "Algunos momentos de la salida de Monte Carlo no existen (una entrada con pocos grados de libertad)",
    DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
      "El modelo quedó indefinido en algunos ensayos de Monte Carlo",
    DIAG_MONTE_CARLO_NORMAL_MARGINALS:
      "El Monte Carlo sorteó las magnitudes correlacionadas con distribución normal, no con la declarada",
    DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
      "Las incertidumbres de las observaciones del ajuste provienen de una única desviación típica residual",
    DIAG_FIT_QUANTITIES_OMITTED:
      "El ajuste tiene demasiados puntos para dar sus observaciones y parámetros como magnitudes",
    DIAG_MONTE_CARLO_UNAVAILABLE:
      "No pudo informarse ninguna simulación de Monte Carlo",
  },
  formulaResults: "Resultados de las fórmulas",
  monteCarloTitle: "5. Validación por Monte Carlo (JCGM 101, cláusula 8)",
  noMonteCarlo:
    "No hubo validación por Monte Carlo: ningún diagnóstico puso en duda el intervalo de primer orden, o no se realizó.",
  linkedMonteCarlo: (models) =>
    `${models} leen el resultado de otros modelos del método y se evalúan con ellos en una sola solicitud conjunta, que también da la covarianza de los resultados (registrada con cada ejecución). La simulación de Monte Carlo de un modelo así muestrea solo su modelo compuesto, la fórmula con los modelos que lee escritos de forma explícita: un modelo de una salida, como lo trata la JCGM 101. No se hace una simulación conjunta de varios mensurandos (JCGM 102, capítulo 7): cada magnitud sortea los mismos números en todo modelo que la tiene, y la simulación conjunta daría a cada resultado la misma simulación y añadiría solo su covarianza muestral.`,
  monteCarloRanBy: (verdict, by, at) =>
    `Resultado: ${verdict}. Realizada por ${by} el ${at}.`,
  verdicts: {
    validated: "validado",
    conservative: "conservador (el intervalo de la GUM es el más ancho)",
    optimistic: "optimista (el intervalo de la GUM es más corto)",
    optimisticTypeA:
      "optimista solo por la distribución t de una evaluación tipo A",
    inconclusive: "no concluyente",
    notComparable: "sin comparación posible",
    incomplete: "incompleto",
    unavailable: "no disponible",
    refused: "rechazado por el motor",
  },
  scenario: "Escenario",
  model: "Modelo",
  outcome: "Resultado",
  gumInterval: "Intervalo y ± U",
  monteCarloInterval: "Intervalo de Monte Carlo",
  trials: "Ensayos",
  trialCap: (cap) => `como máximo ${cap}`,
  fitsHeading: "Curvas ajustadas",
  fitParameter: "Parámetro",
  fitStandardUncertainty: "Incertidumbre estándar",
  fitPoints: (count, low, high) => `${count} puntos, x de ${low} a ${high}.`,
  fitStatedTest: (chi, nu) =>
    `Los puntos pesan según la u_c de sus modelos. Prueba chi-cuadrado de las incertidumbres declaradas (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${chi} frente a ν = ${nu}, superada.`,
  fitRefitted: (firstChi, nu, s, chi) =>
    `Los puntos pesan según la u_c de sus modelos. Prueba chi-cuadrado de las incertidumbres declaradas (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${firstChi} frente a ν = ${nu}, no cumplida: los puntos se dispersan en torno a la curva más de lo que explican sus incertidumbres. La desviación estándar del ajuste a partir de los residuos, s = ${s}, se combinó en cuadratura con la u_c de cada punto y la curva se ajustó de nuevo con esos pesos (C2.2-18b, C2.2-18c): χ²obs = ${chi}, que cumple la prueba. En la incertidumbre expandida de la curva, la parte que proviene de s cuenta con el factor t de ${nu} grados de libertad.`,
  fitResiduals: (s, nu) =>
    `Pesos iguales; la incertidumbre se estima a partir de los residuos: s = ${s}, con ${nu} grados de libertad (GUM H.3).`,
  fitShared: (share) =>
    `Hasta el ${share} % de la varianza de un punto proviene de influencias que los puntos comparten; el ajuste por mínimos cuadrados generalizados las toma como totalmente correlacionadas entre los puntos (EURAMET cg-18 v4.0 C2.2-3b), y cada punto pesa por la parte que es solo suya.`,
  toleranceHeading: "Tolerancia δ",
  endpointsHeading: "Extremos de y ± U",
  deltaBasis: {
    gum: "a partir de la u_c del resultado GUM",
    secondOrder: "a partir de la u de la evaluación de segundo orden",
    monteCarlo: "a partir de la u(y) de la simulación (u_c es nula)",
  },
  endpointText: (end, direction, difference, state) =>
    `${end === "low" ? "Inferior" : "Superior"}: ${
      direction === "equal"
        ? "igual"
        : `${direction === "wider" ? "más ancho" : "más corto"} en ${difference}`
    }, ${
      state === "within"
        ? "dentro de δ"
        : state === "beyond"
          ? "más allá de δ"
          : "no decidido por el sorteo"
    }`,
  typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
    series === "observations"
      ? `${symbol} (${readings} lecturas, ${degreesOfFreedom} grados de libertad)`
      : readings === "1"
        ? `${symbol} (la desviación típica de una lectura, con ${degreesOfFreedom} grados de libertad)`
        : `${symbol} (una desviación típica con ${degreesOfFreedom} grados de libertad, promediada sobre ${readings} lecturas)`,
  typeAExplained: (point, quantities, asNormal) =>
    `${point}: y ± U queda por debajo del intervalo de Monte Carlo solo por la evaluación tipo A de ${quantities}. Con la misma incertidumbre típica dada como entrada normal, la simulación da: ${asNormal}.`,
  typeAReading:
    "Para una evaluación tipo A de pocas lecturas, la JCGM 101:2008 (6.4.9) asigna una distribución t escalada y desplazada con n − 1 grados de libertad: su intervalo del 95 % es mucho más ancho que el de una distribución normal de desviación típica s/√n, y su varianza, (n − 1)/(n − 3)·s²/n, no existe con tres lecturas o menos. La GUM (4.2.3, G.4), la EA-4/02 M:2022 y la NIT-DICLA-021, las reglas con las que evalúa la acreditación, toman u = s/√n y llevan las pocas lecturas a través de los grados de libertad efectivos y del factor de cobertura. Los dos documentos difieren aquí por diseño, y el certificado sigue la GUM. Más lecturas, o una repetibilidad combinada del historial del propio laboratorio con más grados de libertad (GUM 4.2.4; EA-4/02 M:2022 3.2.2 b), reducen la diferencia.",
  typeAConfirmed: (by, at) =>
    `${by} confirmó esta diferencia en la aprobación, el ${at}.`,
  typeAUnconfirmed:
    "Ningún aprobador ha confirmado aún esta diferencia; la aprobación la pide.",
  optimisticConfirmed: (by, at) =>
    `${by} confirmó en la aprobación, el ${at}, que leyó este resultado optimista, que los diagnósticos del método no exigían.`,
  optimisticUnconfirmed:
    "Ningún aprobador ha confirmado aún este resultado optimista; la aprobación lo pide, aunque los diagnósticos del método no exigían la validación.",
  changesTitle:
    "6. Qué cambió desde la versión anterior (ISO/IEC 17025 7.2.2.2 y 7.11.2)",
  firstVersion: "Esta es la primera versión del método.",
  parentUnavailable: (version) =>
    `La versión anterior (${version}) no tiene una definición que se pueda evaluar.`,
  comparedWith: (version) =>
    `Los escenarios de esta versión se evaluaron también en la versión ${version}, con el mismo motor; solo aparecen los números que cambiaron.`,
  sameDefinition: "La definición normalizada no cambió.",
  noChange: "Ningún resultado cambió.",
  before: "Versión anterior",
  after: "Esta versión",
  changedQuantities: {
    value: "valor",
    u_c: "u_c",
    nu_eff: "ν_eff",
    k: "k",
    U: "U",
  },
  unevaluated: (scenario, reason) =>
    `El escenario ${scenario} no pudo evaluarse en la versión anterior: ${reason}`,
  transitionsTitle: "7. Personas y fechas",
  action: "Acción",
  person: "Persona",
  date: "Fecha",
  actions: {
    create: "Creación",
    new_version: "Nueva versión",
    update: "Modificación",
    request_approval: "Solicitud de aprobación",
    technical_review: "Revisión técnica",
    quality_approve: "Aprobación de calidad",
    publish: "Publicación",
    return_to_draft: "Vuelta a borrador",
    archive: "Archivo",
    monte_carlo_validation: "Validación por Monte Carlo",
    laboratory_validation: "Validación del laboratorio",
  },
  laboratoryTitle:
    "8. Validación por el laboratorio y declaración de idoneidad (ISO/IEC 17025 7.2.2.4 b, d y e)",
  laboratoryMissing:
    "El laboratorio no ha registrado su validación de esta versión: el uso previsto, los requisitos, la comparación con un resultado de referencia elegido y la declaración de idoneidad. Mientras no lo haga, este registro no declara el método apto para su uso.",
  intendedUse: "Uso previsto",
  requirements: "Requisitos",
  reference: "Resultado de referencia y su origen",
  comparisons: "Comparación con la referencia",
  referenceValue: "Referencia",
  difference: "Diferencia",
  normalizedError: "Eₙ",
  agrees: "|Eₙ| ≤ 1",
  statement: "Declaración de idoneidad",
  recordedBy: (by, at) => `Registrada por ${by} el ${at}.`,
  footer: (version) =>
    `Generado a partir de la evidencia guardada de la versión ${version}; generado de nuevo, da el mismo documento.`,
};
