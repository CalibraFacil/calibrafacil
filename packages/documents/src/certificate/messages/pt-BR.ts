export const ptBR = {
  documentTitle: "Certificado de Calibração",
  htmlTitle: "Certificado de Calibração {number}",
  endOfCertificate: "Fim do certificado",
  runningHeaderAccredited:
    "Laboratório de Calibração acreditado pela Cgcre de acordo com a ABNT NBR ISO/IEC 17025, sob o número {number}",
  runningHeaderAccreditedBody:
    "Laboratório de Calibração acreditado de acordo com a {standard} pelo organismo de acreditação {body}, sob o número {number}",
  runningHeaderAccreditedUnnamedBody:
    "Laboratório de Calibração acreditado de acordo com a {standard}, sob o número {number}",
  runningFooterPage: "Página {page} de {pages}",

  sectionCustomer: "Cliente",
  fieldCustomerName: "Razão social",
  fieldTaxId: "CNPJ / CPF",
  fieldAddress: "Endereço",

  sectionItem: "Item calibrado",
  fieldDescription: "Descrição",
  fieldManufacturer: "Fabricante",
  fieldModel: "Modelo",
  fieldSerialNumber: "Nº de série",
  fieldTag: "Identificação",
  fieldCapacity: "Capacidade",
  fieldDivision: "Divisão",
  fieldInmetroRegistration: "Registro Inmetro",
  fieldConditionOnReceipt: "Estado na entrada",
  fieldAccessories: "Acessórios",

  sectionDatesAndPlace: "Datas e local",
  fieldReceivedAt: "Recebimento",
  fieldPerformedAt: "Calibração",
  fieldIssuedAt: "Emissão",
  fieldCalibratingBody: "Laboratório calibrador",
  fieldCalibratingBodyTaxId: "CNPJ do laboratório",
  fieldCalibratingBodyIdentifier: "{label} do laboratório",
  fieldCalibratingBodyAddress: "Endereço do laboratório",
  fieldLocation: "Local",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Método",
  fieldMethod: "Método",
  fieldProcedure: "Procedimento",
  fieldVersion: "Versão",
  fieldReferences: "Referências",

  sectionEnvironment: "Condições ambientais",
  fieldTemperature: "Temperatura",
  fieldHumidity: "Umidade relativa",
  fieldPressure: "Pressão",
  environmentOutOfLimits: "Condições fora dos limites — justificativa",

  sectionStandards: "Padrões e rastreabilidade",
  columnStandard: "Padrão",
  columnStandardCertificate: "Certificado",
  columnTraceability: "Rastreabilidade",
  columnValidUntil: "Validade",
  traceabilityVerified:
    "As medições realizadas são metrologicamente rastreáveis ao Sistema Internacional de Unidades (SI) por meio dos padrões relacionados neste certificado, calibrados por laboratórios acreditados: {laboratories}.",
  traceabilityProvider: "{name} (acreditação {number})",

  verificationLabel: "Verificação de autenticidade",
  verificationHint:
    "Confira a validade e o conteúdo deste certificado, e compare o arquivo recebido com o emitido pelo laboratório, em:",

  resultsTableBefore: "Resultados antes do ajuste",
  resultsTableAfter: "Resultados após o ajuste",
  resultsTableSingle: "Resultados da calibração",
  columnPoint: "Ponto",
  columnReferenceValue: "VVC",
  columnIndication: "Indicação",
  columnError: "Erro",
  columnMeasuredValue: "Valor medido",
  pointFallback: "Ponto {n}",

  sectionRepeatability: "Repetibilidade",
  columnCondition: "Condição",
  columnReadingPrefix: "Leitura ",
  columnRepeatability: "Repetibilidade",
  conditionFallback: "Condição {n}",
  sectionEccentricity: "Excentricidade",
  columnPosition: "Posição",
  columnBeforeAdjustment: "Antes do ajuste",
  columnAfterAdjustment: "Depois do ajuste",
  maxEccentricityPrefix: "Maior desvio de excentricidade: ",
  columnEccentricityDifference: "Diferença ao centro (ΔI_ecc)",
  columnFitParameter: "Parâmetro",
  columnFitValue: "Valor",
  columnFitStandardUncertainty: "Incerteza-padrão",
  columnFitApproximated: "Valor aproximado",
  curveFitStated:
    "A aproximação {equation}, ajustada por mínimos quadrados aos {count} pontos de calibração, cada um ponderado pelo inverso do quadrado da sua incerteza-padrão, vale para {x} de {low} a {high}.",
  curveFitResiduals:
    "A aproximação {equation}, ajustada por mínimos quadrados aos {count} pontos de calibração, com a incerteza estimada pela dispersão dos pontos em torno da curva ({dof} graus de liberdade), vale para {x} de {low} a {high}.",
  curveFitCoverage:
    "A incerteza expandida do valor aproximado em cada ponto é U = k·u, com k = {k}, para uma probabilidade de abrangência de aproximadamente {percent} %; ela não inclui a incerteza da leitura em que a aproximação é usada.",
  curveFitShared:
    "Os pontos de calibração partilham {quantities}, que respondem por até {share} % da variância de um ponto; o ajuste pondera os pontos como independentes, e as incertezas da aproximação somam de volta essa parte partilhada como totalmente correlacionada entre os pontos, sem a redução que o ajuste lhe dá, de modo que não ficam subestimadas.",
  curveFitScatter:
    "Os pontos se dispersam em torno da aproximação mais do que as suas incertezas-padrão explicam; por isso, o desvio-padrão dessa dispersão, s = {s}, foi combinado em quadratura com a incerteza-padrão de cada ponto, e a aproximação foi ajustada novamente com as incertezas resultantes.",
  eccentricityDiagramLabel: "Posição do indicador",
  positionFallback: "Posição {n}",

  sectionUncertainty: "Incerteza de medição",
  coverageProbabilityApproximate:
    "uma probabilidade de abrangência de aproximadamente {percent} %",
  coverageProbabilityPerPoint:
    "uma probabilidade de abrangência registrada para cada ponto no cálculo",
  coveragePerPointStudent:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k, indicado para cada ponto na tabela de resultados, o qual para uma distribuição t com os graus de liberdade efetivos ν(eff) indicados na tabela de resultados corresponde a {probability}.",
  coveragePerPointNormal:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k, indicado para cada ponto na tabela de resultados, o qual para uma distribuição normal corresponde a {probability}.",
  coverageInfiniteDof:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k = {k}, o qual para uma distribuição normal, com ν(eff) = ∞ graus de liberdade efetivos, corresponde a {probability}.",
  coverageStudentDof:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k = {k}, o qual para uma distribuição t com ν(eff) = {dof} graus de liberdade efetivos corresponde a {probability}.",
  coverageStudentDofAbove:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k = {k}, o qual para uma distribuição t com mais de {cap} graus de liberdade efetivos (ν(eff) > {cap}) corresponde a {probability}.",
  coverageStudentPerPointDof:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k = {k}, o qual para uma distribuição t com os graus de liberdade efetivos ν(eff) indicados para cada ponto na tabela de resultados corresponde a {probability}.",
  coverageFactorStated:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão da medição multiplicada pelo fator de abrangência k = {k}, de tal forma que a probabilidade de abrangência corresponda a aproximadamente {percent} %.",
  coverageFactorPerPoint:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão da medição multiplicada pelo fator de abrangência k, indicado para cada ponto na tabela de resultados, de tal forma que a probabilidade de abrangência corresponda a aproximadamente {percent} %.",
  coverageDominantDistribution:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k = {k}, o qual foi obtido da distribuição {distribution} da contribuição que domina a incerteza combinada, em conjunto com as demais contribuições, para {probability}.",
  coverageDominantPerPoint:
    "A incerteza expandida de medição relatada é declarada como a incerteza padrão de medição multiplicada pelo fator de abrangência k, indicado para cada ponto na tabela de resultados, o qual, nos pontos em que uma contribuição retangular, triangular ou em U domina a incerteza combinada, foi obtido da distribuição dessa contribuição em conjunto com as demais contribuições e, nos demais pontos, de uma distribuição t com os graus de liberdade efetivos ν(eff) indicados na tabela de resultados, para {probability}.",
  coverageDominantKeptStudent:
    "Onde uma contribuição de distribuição {distribution} domina a incerteza combinada, o fator da distribuição t é maior que o dessa distribuição, e a probabilidade de abrangência do intervalo é maior que aproximadamente {percent} %.",
  distributionRectangular: "retangular",
  distributionTriangular: "triangular",
  distributionUShaped: "em U",
  coverageEvaluationGuide:
    "A incerteza padrão da medição foi determinada de acordo com a publicação EA-4/02.",
  coverageStatementForTable: "{table}: {statement}",

  sectionMethodDeviations: "Desvios em relação ao método",
  sectionConformity: "Declaração de conformidade",
  fieldConformityVerdict: "Resultado",
  fieldConformityAppliesTo: "Aplica-se a",
  fieldConformitySpecification: "Especificação",
  fieldConformityDecisionRule: "Regra de decisão",
  fieldConformanceProbability: "Probabilidade de conformidade",
  conformityVerdictAll: "Conforme em todos os pontos",
  conformityOutcomePass: "Conforme",
  conformityOutcomeConditionalPass: "Conforme condicional",
  conformityOutcomeConditionalFail: "Não conforme condicional",
  conformityOutcomeFail: "Não conforme",
  conformityOutcomeUndetermined: "Não determinado",
  conformityOutcomeAt: "{outcome} em {points}",
  conformityListSeparator: "; ",
  conformityAppliesTo: "{result} ({table}), nos pontos {points}",
  conformityRuleSimple:
    "Aceitação simples (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): o resultado é conforme quando o valor medido está dentro do intervalo de tolerância, limites incluídos.",
  conformityRuleGuardedAcceptance:
    "Aceitação com banda de guarda w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): o resultado é conforme quando o valor medido está dentro do intervalo de tolerância e a pelo menos w de cada limite.",
  conformityRuleGuardedRejection:
    "Rejeição com banda de guarda w = {multiplier} × U (JCGM 106:2012, 8.3.3): o resultado é não conforme quando o valor medido está fora do intervalo de tolerância a mais de w de um limite.",
  conformityRuleNonBinary:
    "Regra não binária com banda de guarda w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): conforme quando o valor medido está dentro do intervalo de tolerância e a pelo menos w de cada limite; conforme condicional quando está dentro do intervalo a menos de w de um limite; não conforme condicional quando está fora do intervalo a até w de um limite; não conforme quando está fora a mais de w.",
  conformityRuleCustomerAgreed:
    "O multiplicador da banda de guarda foi acordado com o cliente.",
  conformityRiskFalseAccept:
    "Em nenhum ponto a probabilidade de que o item aceito seja não conforme excede {bound} %, o limite que a ILAC-G8:09/2019 (Tabela 1) associa a esta banda de guarda; a probabilidade foi calculada em cada ponto aceito, na distribuição do seu resultado, contando cada limite de tolerância.",
  conformityRiskFalseReject:
    "Em nenhum ponto a probabilidade de que o item rejeitado seja conforme excede {bound} %, o limite que a ILAC-G8:09/2019 (Tabela 1) associa a esta banda de guarda; a probabilidade foi calculada em cada ponto rejeitado, na distribuição do seu resultado, contando cada limite de tolerância.",
  conformityRiskNotClaimed:
    "O limite de risco que a ILAC-G8:09/2019 (Tabela 1) associa a esta banda de guarda supõe um único limite de tolerância e uma distribuição normal dos resultados de medição; o risco calculado em cada ponto, na distribuição do seu resultado e contando cada limite de tolerância, não se mantém dentro desse limite em todos os pontos deste certificado; por isso a probabilidade de conformidade de cada ponto é declarada.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "É a probabilidade de que o valor do mensurando esteja no intervalo de tolerância (JCGM 106:2012, 7.1), calculada na distribuição de cada resultado: a distribuição t nos graus de liberdade em que o fator de abrangência foi tomado, ou a distribuição da contribuição que domina a incerteza combinada (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Observações",

  supersedes: "Este certificado substitui o certificado {original}.",
  supersedesWithReason:
    "Este certificado substitui o certificado {original} ({reason}).",

  declarationResultsScope:
    "Os resultados referem-se exclusivamente ao item calibrado, no estado e nas condições em que foi recebido.",
  declarationReproduction:
    "Este certificado só pode ser reproduzido integralmente. Reproduções parciais dependem de autorização por escrito do laboratório.",
  declarationLegalMetrology:
    "Este certificado não tem valor para fins de metrologia legal e não autoriza o uso do instrumento em relações de consumo.",
  prescribedTranslation: "Tradução: {text}",
  declarationCgcreIlacMra:
    "A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.",
  declarationNotAccredited:
    "Os resultados deste certificado não estão cobertos pela acreditação Cgcre/Inmetro.",
  declarationNotCoveredBody:
    "Os resultados deste certificado não estão cobertos pela acreditação do laboratório ({body}).",
  declarationNotCovered:
    "Os resultados deste certificado não estão cobertos pela acreditação do laboratório.",
  declarationOutsideScope:
    "Este certificado é emitido fora do escopo da acreditação do laboratório.",
  outsideScopePointsNote:
    "Os pontos marcados com * estão fora do escopo da acreditação do laboratório.",
  accreditationMarkNumberLabel: "Acreditação nº",

  provenanceEngine: "motor {version}",
  provenanceMethod: "método {fingerprint}",
  provenanceResult: "resultado {fingerprint}",
  provenanceModule: "módulo SHA-256 {sha256}",
  provenanceModuleUnverified: "módulo SHA-256 {sha256} (não verificado)",
} as const;

export type CertificateMessageKey = keyof typeof ptBR;

export type CertificateMessages = Record<CertificateMessageKey, string>;
