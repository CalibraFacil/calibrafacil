import type { CertificateMessages } from "./pt-BR.js";

export const ptPT: CertificateMessages = {
  documentTitle: "Certificado de Calibração",
  htmlTitle: "Certificado de Calibração {number}",
  endOfCertificate: "Fim do certificado",
  runningHeaderAccredited:
    "Laboratório de calibração acreditado pela Cgcre segundo a ABNT NBR ISO/IEC 17025, com o número {number}",
  runningHeaderAccreditedBody:
    "Laboratório de calibração acreditado segundo a {standard} pelo organismo de acreditação {body}, com o número {number}",
  runningHeaderAccreditedUnnamedBody:
    "Laboratório de calibração acreditado segundo a {standard}, com o número {number}",
  runningFooterPage: "Página {page} de {pages}",

  sectionCustomer: "Cliente",
  fieldCustomerName: "Denominação social",
  fieldTaxId: "N.º de identificação fiscal",
  fieldAddress: "Morada",

  sectionItem: "Item calibrado",
  fieldDescription: "Descrição",
  fieldManufacturer: "Fabricante",
  fieldModel: "Modelo",
  fieldSerialNumber: "N.º de série",
  fieldTag: "Identificação",
  fieldCapacity: "Capacidade máxima",
  fieldDivision: "Divisão",
  fieldInmetroRegistration: "Registo Inmetro",
  fieldConditionOnReceipt: "Estado na receção",
  fieldAccessories: "Acessórios",

  sectionDatesAndPlace: "Datas e local",
  fieldReceivedAt: "Receção",
  fieldPerformedAt: "Calibração",
  fieldIssuedAt: "Emissão",
  fieldCalibratingBody: "Laboratório de calibração",
  fieldCalibratingBodyTaxId: "CNPJ do laboratório",
  fieldCalibratingBodyIdentifier: "{label} do laboratório",
  fieldCalibratingBodyAddress: "Morada do laboratório",
  fieldLocation: "Local",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Método",
  fieldMethod: "Método",
  fieldProcedure: "Procedimento",
  fieldVersion: "Versão",
  fieldReferences: "Referências",

  sectionEnvironment: "Condições ambientais",
  fieldTemperature: "Temperatura",
  fieldHumidity: "Humidade relativa",
  fieldPressure: "Pressão",
  environmentOutOfLimits: "Condições fora dos limites — justificação",

  sectionStandards: "Padrões e rastreabilidade",
  columnStandard: "Padrão",
  columnStandardCertificate: "Certificado",
  columnTraceability: "Rastreabilidade",
  columnValidUntil: "Válido até",
  traceabilityVerified:
    "As medições efetuadas são metrologicamente rastreáveis ao Sistema Internacional de Unidades (SI) através dos padrões indicados neste certificado, calibrados por laboratórios acreditados: {laboratories}.",
  traceabilityProvider: "{name} (acreditação {number})",

  verificationLabel: "Verificação de autenticidade",
  verificationHint:
    "Confirme a validade e o conteúdo deste certificado, e compare o ficheiro recebido com o emitido pelo laboratório, em:",

  resultsTableBefore: "Resultados antes do ajuste",
  resultsTableAfter: "Resultados após o ajuste",
  resultsTableSingle: "Resultados da calibração",
  columnPoint: "Ponto",
  columnReferenceValue: "Valor convencional",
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
  columnAfterAdjustment: "Após o ajuste",
  maxEccentricityPrefix: "Maior desvio de excentricidade: ",
  columnEccentricityDifference: "Diferença ao centro (ΔI_ecc)",
  columnFitParameter: "Parâmetro",
  columnFitValue: "Valor",
  columnFitStandardUncertainty: "Incerteza-padrão",
  columnFitApproximated: "Valor aproximado",
  curveFitStated:
    "A aproximação {equation}, ajustada pelo método dos mínimos quadrados aos {count} pontos de calibração, cada um ponderado pelo inverso do quadrado da sua incerteza-padrão, é válida para {x} de {low} a {high}.",
  curveFitResiduals:
    "A aproximação {equation}, ajustada pelo método dos mínimos quadrados aos {count} pontos de calibração, com a incerteza estimada a partir da dispersão dos pontos em torno da curva ({dof} graus de liberdade), é válida para {x} de {low} a {high}.",
  curveFitCoverage:
    "A incerteza expandida do valor aproximado em cada ponto é U = k·u, com k = {k}, para uma probabilidade de expansão de aproximadamente {percent} %; não inclui a incerteza da leitura em que a aproximação é usada.",
  curveFitShared:
    "Os pontos de calibração partilham {quantities}, que representam até {share} % da variância de um ponto; o ajuste pondera os pontos como independentes, e as incertezas da aproximação voltam a somar essa parte partilhada como totalmente correlacionada entre os pontos, sem a redução que o ajuste lhe dá, pelo que não ficam subestimadas.",
  curveFitScatter:
    "Os pontos dispersam-se em torno da aproximação mais do que as suas incertezas-padrão explicam; por isso, o desvio-padrão dessa dispersão, s = {s}, foi combinado em quadratura com a incerteza-padrão de cada ponto, e a aproximação foi novamente ajustada com as incertezas resultantes.",
  eccentricityDiagramLabel: "Posição do indicador",
  positionFallback: "Posição {n}",

  sectionUncertainty: "Incerteza de medição",
  coverageProbabilityApproximate:
    "uma probabilidade de expansão de aproximadamente {percent} %",
  coverageProbabilityPerPoint:
    "uma probabilidade de expansão registada para cada ponto no cálculo",
  coveragePerPointStudent:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k, indicado para cada ponto na tabela de resultados, o qual, para uma distribuição t com os graus de liberdade efetivos ν(eff) indicados na tabela de resultados, corresponde a {probability}.",
  coveragePerPointNormal:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k, indicado para cada ponto na tabela de resultados, o qual, para uma distribuição normal, corresponde a {probability}.",
  coverageInfiniteDof:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k = {k}, com ν(eff) = ∞ graus de liberdade efetivos, o qual, para uma distribuição normal, corresponde a {probability}.",
  coverageStudentDof:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k = {k}, o qual, para uma distribuição t com ν(eff) = {dof} graus de liberdade efetivos, corresponde a {probability}.",
  coverageStudentDofAbove:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k = {k}, o qual, para uma distribuição t com mais de {cap} graus de liberdade efetivos (ν(eff) > {cap}), corresponde a {probability}.",
  coverageStudentPerPointDof:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k = {k}, o qual, para uma distribuição t com os graus de liberdade efetivos ν(eff) indicados para cada ponto na tabela de resultados, corresponde a {probability}.",
  coverageFactorStated:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k = {k}, de modo que a probabilidade de expansão corresponda a aproximadamente {percent} %.",
  coverageFactorPerPoint:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k, indicado para cada ponto na tabela de resultados, de modo que a probabilidade de expansão corresponda a aproximadamente {percent} %.",
  coverageDominantDistribution:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k = {k}, o qual foi obtido da distribuição {distribution} da contribuição que domina a incerteza combinada, em conjunto com as restantes contribuições, para {probability}.",
  coverageDominantPerPoint:
    "A incerteza de medição apresentada é a incerteza expandida, obtida multiplicando a incerteza-padrão combinada pelo fator de expansão k, indicado para cada ponto na tabela de resultados, o qual, nos pontos em que uma contribuição retangular, triangular ou em U domina a incerteza combinada, foi obtido da distribuição dessa contribuição em conjunto com as restantes contribuições e, nos restantes pontos, de uma distribuição t com os graus de liberdade efetivos ν(eff) indicados na tabela de resultados, para {probability}.",
  coverageDominantKeptStudent:
    "Onde uma contribuição de distribuição {distribution} domina a incerteza combinada, o fator da distribuição t é maior do que o dessa distribuição, e a probabilidade de expansão do intervalo é maior do que aproximadamente {percent} %.",
  distributionRectangular: "retangular",
  distributionTriangular: "triangular",
  distributionUShaped: "em U",
  coverageEvaluationGuide:
    "A incerteza-padrão de medição foi determinada de acordo com a publicação EA-4/02.",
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
    "Aceitação simples (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): o resultado é conforme quando o valor medido se encontra dentro do intervalo de tolerância, incluindo os limites.",
  conformityRuleGuardedAcceptance:
    "Aceitação com banda de guarda w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): o resultado é conforme quando o valor medido se encontra dentro do intervalo de tolerância e a pelo menos w de cada limite.",
  conformityRuleGuardedRejection:
    "Rejeição com banda de guarda w = {multiplier} × U (JCGM 106:2012, 8.3.3): o resultado é não conforme quando o valor medido se encontra fora do intervalo de tolerância a mais de w de um limite.",
  conformityRuleNonBinary:
    "Regra não binária com banda de guarda w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): conforme quando o valor medido se encontra dentro do intervalo de tolerância e a pelo menos w de cada limite; conforme condicional quando se encontra dentro do intervalo a menos de w de um limite; não conforme condicional quando se encontra fora do intervalo a não mais de w de um limite; não conforme quando se encontra fora a mais de w.",
  conformityRuleCustomerAgreed:
    "O multiplicador da banda de guarda foi acordado com o cliente.",
  conformityRiskFalseAccept:
    "Em nenhum ponto a probabilidade de o item aceite ser não conforme excede {bound} %, o limite que a ILAC-G8:09/2019 (Quadro 1) associa a esta banda de guarda; a probabilidade foi calculada em cada ponto aceite, na distribuição do seu resultado, contando cada limite de tolerância.",
  conformityRiskFalseReject:
    "Em nenhum ponto a probabilidade de o item rejeitado ser conforme excede {bound} %, o limite que a ILAC-G8:09/2019 (Quadro 1) associa a esta banda de guarda; a probabilidade foi calculada em cada ponto rejeitado, na distribuição do seu resultado, contando cada limite de tolerância.",
  conformityRiskNotClaimed:
    "O limite de risco que a ILAC-G8:09/2019 (Quadro 1) associa a esta banda de guarda pressupõe um único limite de tolerância e uma distribuição normal dos resultados de medição; o risco calculado em cada ponto, na distribuição do seu resultado e contando cada limite de tolerância, não se mantém dentro desse limite em todos os pontos deste certificado; por isso é declarada a probabilidade de conformidade de cada ponto.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "É a probabilidade de o valor da mensuranda se encontrar no intervalo de tolerância (JCGM 106:2012, 7.1), calculada na distribuição de cada resultado: a distribuição t nos graus de liberdade em que o fator de expansão foi determinado, ou a distribuição da contribuição que domina a incerteza combinada (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Observações",

  supersedes: "Este certificado anula e substitui o certificado {original}.",
  supersedesWithReason:
    "Este certificado anula e substitui o certificado {original} ({reason}).",

  declarationResultsScope:
    "Os resultados referem-se exclusivamente ao item calibrado, no estado e nas condições em que foi recebido.",
  declarationReproduction:
    "Este certificado só pode ser reproduzido na íntegra. A reprodução parcial depende de autorização escrita do laboratório.",
  declarationLegalMetrology:
    "Este certificado não substitui a verificação metrológica, não tem validade para efeitos de controlo metrológico legal e não autoriza a utilização do instrumento em transações com consumidores.",
  prescribedTranslation: "Tradução para português europeu: {text}",
  declarationCgcreIlacMra:
    "A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC (ILAC MRA).",
  declarationNotAccredited:
    "Os resultados deste certificado não estão abrangidos pela acreditação Cgcre/Inmetro.",
  declarationNotCoveredBody:
    "Os resultados deste certificado não estão abrangidos pela acreditação do laboratório ({body}).",
  declarationNotCovered:
    "Os resultados deste certificado não estão abrangidos pela acreditação do laboratório.",
  declarationOutsideScope:
    "Este certificado é emitido fora do âmbito da acreditação do laboratório.",
  outsideScopePointsNote:
    "Os pontos assinalados com * estão fora do âmbito da acreditação do laboratório.",
  accreditationMarkNumberLabel: "Acreditação n.º",

  provenanceEngine: "motor de cálculo {version}",
  provenanceMethod: "método {fingerprint}",
  provenanceResult: "resultado {fingerprint}",
  provenanceModule: "módulo SHA-256 {sha256}",
  provenanceModuleUnverified: "módulo SHA-256 {sha256} (não verificado)",
};
