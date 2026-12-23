import type { CertificateMessages } from "./pt-BR.js";

export const es: CertificateMessages = {
  documentTitle: "Certificado de Calibración",
  htmlTitle: "Certificado de Calibración {number}",
  endOfCertificate: "Fin del certificado",
  runningHeaderAccredited:
    "Laboratorio de calibración acreditado por la Cgcre de acuerdo con la ABNT NBR ISO/IEC 17025, con el número {number}",
  runningHeaderAccreditedBody:
    "Laboratorio de calibración acreditado de acuerdo con la {standard} por el organismo de acreditación {body}, con el número {number}",
  runningHeaderAccreditedUnnamedBody:
    "Laboratorio de calibración acreditado de acuerdo con la {standard}, con el número {number}",
  runningFooterPage: "Página {page} de {pages}",

  sectionCustomer: "Cliente",
  fieldCustomerName: "Razón social",
  fieldTaxId: "Identificación fiscal",
  fieldAddress: "Dirección",

  sectionItem: "Ítem calibrado",
  fieldDescription: "Descripción",
  fieldManufacturer: "Fabricante",
  fieldModel: "Modelo",
  fieldSerialNumber: "N.º de serie",
  fieldTag: "Identificación",
  fieldCapacity: "Alcance máximo",
  fieldDivision: "División de escala",
  fieldInmetroRegistration: "Registro Inmetro",
  fieldConditionOnReceipt: "Estado a la recepción",
  fieldAccessories: "Accesorios",

  sectionDatesAndPlace: "Fechas y lugar",
  fieldReceivedAt: "Recepción",
  fieldPerformedAt: "Calibración",
  fieldIssuedAt: "Emisión",
  fieldCalibratingBody: "Laboratorio de calibración",
  fieldCalibratingBodyTaxId: "CNPJ del laboratorio",
  fieldCalibratingBodyIdentifier: "{label} del laboratorio",
  fieldCalibratingBodyAddress: "Dirección del laboratorio",
  fieldLocation: "Lugar",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Método",
  fieldMethod: "Método",
  fieldProcedure: "Procedimiento",
  fieldVersion: "Versión",
  fieldReferences: "Referencias",

  sectionEnvironment: "Condiciones ambientales",
  fieldTemperature: "Temperatura",
  fieldHumidity: "Humedad relativa",
  fieldPressure: "Presión",
  environmentOutOfLimits: "Condiciones fuera de los límites — justificación",

  sectionStandards: "Patrones y trazabilidad",
  columnStandard: "Patrón",
  columnStandardCertificate: "Certificado",
  columnTraceability: "Trazabilidad",
  columnValidUntil: "Válido hasta",
  traceabilityVerified:
    "Las mediciones realizadas son metrológicamente trazables al Sistema Internacional de Unidades (SI) por medio de los patrones relacionados en este certificado, calibrados por laboratorios acreditados: {laboratories}.",
  traceabilityProvider: "{name} (acreditación {number})",

  verificationLabel: "Verificación de autenticidad",
  verificationHint:
    "Verifique la validez y el contenido de este certificado, y compare el archivo recibido con el emitido por el laboratorio, en:",

  resultsTableBefore: "Resultados antes del ajuste",
  resultsTableAfter: "Resultados después del ajuste",
  resultsTableSingle: "Resultados de la calibración",
  columnPoint: "Punto",
  columnReferenceValue: "Valor convencional",
  columnIndication: "Indicación",
  columnError: "Error",
  columnMeasuredValue: "Valor medido",
  pointFallback: "Punto {n}",

  sectionRepeatability: "Repetibilidad",
  columnCondition: "Condición",
  columnReadingPrefix: "Lectura ",
  columnRepeatability: "Repetibilidad",
  conditionFallback: "Condición {n}",
  sectionEccentricity: "Excentricidad",
  columnPosition: "Posición",
  columnBeforeAdjustment: "Antes del ajuste",
  columnAfterAdjustment: "Después del ajuste",
  maxEccentricityPrefix: "Mayor desviación de excentricidad: ",
  columnEccentricityDifference: "Diferencia respecto del centro (ΔI_ecc)",
  columnFitParameter: "Parámetro",
  columnFitValue: "Valor estimado",
  columnFitStandardUncertainty: "Incertidumbre estándar",
  columnFitApproximated: "Valor según la aproximación",
  curveFitStated:
    "La aproximación {equation}, ajustada por mínimos cuadrados a los {count} puntos de calibración, cada uno ponderado por el inverso del cuadrado de su incertidumbre estándar, vale para {x} de {low} a {high}.",
  curveFitResiduals:
    "La aproximación {equation}, ajustada por mínimos cuadrados a los {count} puntos de calibración, con la incertidumbre estimada a partir de la dispersión de los puntos en torno a la curva ({dof} grados de libertad), vale para {x} de {low} a {high}.",
  curveFitCoverage:
    "La incertidumbre expandida del valor aproximado en cada punto es U = k·u, con k = {k}, para una probabilidad de cobertura de aproximadamente el {percent} %; no incluye la incertidumbre de la lectura en la que se usa la aproximación.",
  curveFitShared:
    "Los puntos de calibración comparten {quantities}, que representan hasta el {share} % de la varianza de un punto; el ajuste pondera los puntos como independientes, y las incertidumbres de la aproximación vuelven a sumar esa parte compartida como totalmente correlacionada entre los puntos, sin la reducción que el ajuste le da, de modo que no quedan subestimadas.",
  curveFitScatter:
    "Los puntos se dispersan en torno a la aproximación más de lo que explican sus incertidumbres estándar; por ello, la desviación estándar de esa dispersión, s = {s}, se combinó en cuadratura con la incertidumbre estándar de cada punto, y la aproximación se ajustó de nuevo con las incertidumbres resultantes.",
  eccentricityDiagramLabel: "Posición del indicador",
  positionFallback: "Posición {n}",

  sectionUncertainty: "Incertidumbre de medida",
  coverageProbabilityApproximate:
    "una probabilidad de cobertura de aproximadamente el {percent} %",
  coverageProbabilityPerPoint:
    "una probabilidad de cobertura registrada para cada punto en el cálculo",
  coveragePerPointStudent:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, que para una distribución t con los grados de libertad efectivos ν(eff) indicados en la tabla de resultados corresponde a {probability}.",
  coveragePerPointNormal:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, que para una distribución normal corresponde a {probability}.",
  coverageInfiniteDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k = {k}, con ν(eff) = ∞ grados de libertad efectivos, que para una distribución normal corresponde a {probability}.",
  coverageStudentDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k = {k}, que para una distribución t con ν(eff) = {dof} grados de libertad efectivos corresponde a {probability}.",
  coverageStudentDofAbove:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k = {k}, que para una distribución t con más de {cap} grados de libertad efectivos (ν(eff) > {cap}) corresponde a {probability}.",
  coverageStudentPerPointDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k = {k}, que para una distribución t con los grados de libertad efectivos ν(eff) indicados para cada punto en la tabla de resultados corresponde a {probability}.",
  coverageFactorStated:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k = {k}, de modo que la probabilidad de cobertura corresponde aproximadamente al {percent} %.",
  coverageFactorPerPoint:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, de modo que la probabilidad de cobertura corresponde aproximadamente al {percent} %.",
  coverageDominantDistribution:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k = {k}, que se ha obtenido de la distribución {distribution} de la contribución que domina la incertidumbre combinada, junto con las demás contribuciones, para {probability}.",
  coverageDominantPerPoint:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre estándar combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, que, en los puntos en que una contribución rectangular, triangular o en U domina la incertidumbre combinada, se ha obtenido de la distribución de esa contribución junto con las demás contribuciones y, en los demás puntos, de una distribución t con los grados de libertad efectivos ν(eff) indicados en la tabla de resultados, para {probability}.",
  coverageDominantKeptStudent:
    "Donde una contribución de distribución {distribution} domina la incertidumbre combinada, el factor de la distribución t es mayor que el de esa distribución, y la probabilidad de cobertura del intervalo es mayor que aproximadamente el {percent} %.",
  distributionRectangular: "rectangular",
  distributionTriangular: "triangular",
  distributionUShaped: "en U",
  coverageEvaluationGuide:
    "La incertidumbre estándar de medida se ha determinado de acuerdo con la publicación EA-4/02.",
  coverageStatementForTable: "{table}: {statement}",

  sectionMethodDeviations: "Desviaciones respecto al método",
  sectionConformity: "Declaración de conformidad",
  fieldConformityVerdict: "Resultado",
  fieldConformityAppliesTo: "Se aplica a",
  fieldConformitySpecification: "Especificación",
  fieldConformityDecisionRule: "Regla de decisión",
  fieldConformanceProbability: "Probabilidad de conformidad",
  conformityVerdictAll: "Conforme en todos los puntos",
  conformityOutcomePass: "Conforme",
  conformityOutcomeConditionalPass: "Conforme condicional",
  conformityOutcomeConditionalFail: "No conforme condicional",
  conformityOutcomeFail: "No conforme",
  conformityOutcomeUndetermined: "No determinado",
  conformityOutcomeAt: "{outcome} en {points}",
  conformityListSeparator: "; ",
  conformityAppliesTo: "{result} ({table}), en los puntos {points}",
  conformityRuleSimple:
    "Aceptación simple (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): el resultado es conforme cuando el valor medido está dentro del intervalo de tolerancia, límites incluidos.",
  conformityRuleGuardedAcceptance:
    "Aceptación con banda de guarda w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): el resultado es conforme cuando el valor medido está dentro del intervalo de tolerancia y al menos a w de cada límite.",
  conformityRuleGuardedRejection:
    "Rechazo con banda de guarda w = {multiplier} × U (JCGM 106:2012, 8.3.3): el resultado no es conforme cuando el valor medido está fuera del intervalo de tolerancia a más de w de un límite.",
  conformityRuleNonBinary:
    "Regla no binaria con banda de guarda w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): conforme cuando el valor medido está dentro del intervalo de tolerancia y al menos a w de cada límite; conforme condicional cuando está dentro del intervalo a menos de w de un límite; no conforme condicional cuando está fuera del intervalo a lo sumo a w de un límite; no conforme cuando está fuera a más de w.",
  conformityRuleCustomerAgreed:
    "El multiplicador de la banda de guarda se acordó con el cliente.",
  conformityRiskFalseAccept:
    "En ningún punto la probabilidad de que un ítem aceptado no sea conforme supera el {bound} %, el límite que la ILAC-G8:09/2019 (Tabla 1) asocia a esta banda de guarda; la probabilidad se calculó en cada punto aceptado, con la distribución de su resultado y contando cada límite de tolerancia.",
  conformityRiskFalseReject:
    "En ningún punto la probabilidad de que un ítem rechazado sea conforme supera el {bound} %, el límite que la ILAC-G8:09/2019 (Tabla 1) asocia a esta banda de guarda; la probabilidad se calculó en cada punto rechazado, con la distribución de su resultado y contando cada límite de tolerancia.",
  conformityRiskNotClaimed:
    "El límite de riesgo que la ILAC-G8:09/2019 (Tabla 1) asocia a esta banda de guarda supone un único límite de tolerancia y una distribución normal de los resultados de medición; el riesgo calculado en cada punto, con la distribución de su resultado y contando cada límite de tolerancia, no se mantiene dentro de ese límite en todos los puntos de este certificado; por ello se declara la probabilidad de conformidad de cada punto.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "Es la probabilidad de que el valor del mensurando esté en el intervalo de tolerancia (JCGM 106:2012, 7.1), calculada con la distribución de cada resultado: la distribución t con los grados de libertad con que se tomó el factor de cobertura, o la distribución de la contribución que domina la incertidumbre combinada (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Observaciones",

  supersedes: "Este certificado reemplaza al certificado {original}.",
  supersedesWithReason:
    "Este certificado reemplaza al certificado {original} ({reason}).",

  declarationResultsScope:
    "Los resultados se refieren exclusivamente al ítem calibrado, en el estado y en las condiciones en que fue recibido.",
  declarationReproduction:
    "Este certificado solo puede reproducirse íntegramente. Las reproducciones parciales requieren la autorización por escrito del laboratorio.",
  declarationLegalMetrology:
    "Este certificado no tiene validez para fines de metrología legal y no autoriza el uso del instrumento en relaciones de consumo.",
  prescribedTranslation: "Traducción: {text}",
  declarationCgcreIlacMra:
    "La Cgcre es signataria del Acuerdo de Reconocimiento Mutuo de ILAC.",
  declarationNotAccredited:
    "Los resultados de este certificado no están cubiertos por la acreditación Cgcre/Inmetro.",
  declarationNotCoveredBody:
    "Los resultados de este certificado no están cubiertos por la acreditación del laboratorio ({body}).",
  declarationNotCovered:
    "Los resultados de este certificado no están cubiertos por la acreditación del laboratorio.",
  declarationOutsideScope:
    "Este certificado se emite fuera del alcance de la acreditación del laboratorio.",
  outsideScopePointsNote:
    "Los puntos marcados con * están fuera del alcance de la acreditación del laboratorio.",
  accreditationMarkNumberLabel: "Acreditación n.º",

  provenanceEngine: "motor {version}",
  provenanceMethod: "método {fingerprint}",
  provenanceResult: "resultado {fingerprint}",
  provenanceModule: "módulo SHA-256 {sha256}",
  provenanceModuleUnverified: "módulo SHA-256 {sha256} (no verificado)",
};
