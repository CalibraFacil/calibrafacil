import type { MethodValidationRecordMessages } from "./types.js";

export const ptPT: MethodValidationRecordMessages = {
  title: "Registo de validação do método",
  laboratory: "Laboratório",
  method: "Método",
  version: "Versão",
  status: "Estado",
  statuses: {
    DRAFT: "Rascunho",
    PENDING_APPROVAL: "A aguardar revisão técnica",
    TECHNICAL_REVIEWED: "Revisado tecnicamente",
    PUBLISHED: "Publicado",
    ARCHIVED: "Arquivado",
  },
  template: "Modelo de origem",
  templateAwaits:
    "O modelo é um rascunho escrito e revisado por agentes de IA, sem revisão de um metrologista; ele aguarda a validação do próprio laboratório.",
  noTemplate: "Nenhum: método escrito pelo laboratório",
  accredited: "Dentro do escopo acreditado",
  scopeStatement: {
    inside: (at, lines) =>
      `Sim, em ${at}: linhas do escopo em vigor que cobrem este método: ${lines}; a validação desta versão pelo laboratório está registada. É uma declaração nesse momento; cada calibração é verificada ponto a ponto contra o escopo na emissão.`,
    lab_not_accredited: (at) =>
      `Não, em ${at}: o laboratório não tinha acreditação em vigor. É uma declaração nesse momento.`,
    not_validated: (at) =>
      `Não, em ${at}: a validação desta versão pelo laboratório não está registada. É uma declaração nesse momento.`,
    no_scope_line: (at) =>
      `Não, em ${at}: nenhuma linha do escopo em vigor cobre este método. É uma declaração nesse momento.`,
  },
  yes: "Sim",
  no: "Não",
  basis: "Evidência registada",
  bases: {
    publication: "Publicação",
    technical_review: "Revisão técnica",
  },
  identityTitle: "1. Identificação do software (ISO/IEC 17025 6.4.13 e 7.11.2)",
  applicationRelease: "Versão da aplicação na publicação",
  notRecorded: "não registada",
  engine: "Motor de cálculo (versão e contrato)",
  moduleSha256: "SHA-256 do módulo do motor",
  methodFingerprint: "Impressão digital do método",
  publicationFingerprint: "Impressão digital da publicação",
  verify:
    "Para verificar: calcule o SHA-256 de packages/math-engine/wasm/calibra_math_engine.wasm na versão da aplicação acima e compare com o valor impresso, que o dossier de validação do motor (validation/math-engine/v<versão>) também regista; a impressão digital do método é o SHA-256 da definição normalizada guardada com esta versão, e cada calibração feita com ela regista a mesma impressão.",
  procedureTitle:
    "2. Procedimento de validação usado (ISO/IEC 17025 7.2.2.4 a)",
  procedure: [
    "O motor avaliou cada cenário de prévia abaixo com aritmética exata: a lei de propagação da incerteza do GUM (JCGM 100), os graus de liberdade efetivos por Welch–Satterthwaite e o fator de abrangência pela distribuição t de Student na probabilidade declarada.",
    "Em cada resultado, o motor verificou se o termo de segunda ordem do GUM (JCGM 100, emenda 1) é significativo e se uma contribuição retangular, triangular ou em U domina a incerteza; onde um desses diagnósticos põe o intervalo de primeira ordem em dúvida, a aprovação exige uma validação por Monte Carlo (JCGM 101, cláusula 8) que não mostre o intervalo do GUM mais curto.",
    "O compilador conferiu as dimensões de cada fórmula e de cada modelo, os papéis das tabelas e colunas e que o método preenche um certificado; a publicação recusa o que falha.",
    "O motor tem o seu próprio dossier de validação; este registo cobre o que o laboratório configurou com ele, e não substitui a comparação com um resultado de referência que o laboratório regista na secção 8.",
  ],
  measuresTitle: "3. O que o método mede (ISO/IEC 17025 7.2.2.4 b)",
  measurand: "Mensurando",
  measurementFunction: "Função de medição",
  unit: "Unidade",
  table: "Tabela",
  phase: "Fase",
  phases: { before: "antes do ajuste", after: "após o ajuste" },
  coverage: "Abrangência",
  coverageProbability: (probability) =>
    `probabilidade de abrangência ${probability}`,
  coverageFactor: (factor, probability) =>
    `fator de abrangência fixo k = ${factor}, declarado para a probabilidade ${probability}`,
  degreesOfFreedomRule: {
    truncated: "k tomado nos graus de liberdade efetivos truncados",
    fractional: "k tomado nos graus de liberdade efetivos com a fração",
    none: "regra dos graus de liberdade não declarada",
  },
  dominantContribution: {
    distribution_factor:
      "contribuição não normal dominante: fator da distribuição dominante com as restantes contribuições",
    student_t: "contribuição não normal dominante: fator da distribuição t",
    none: "tratamento da contribuição dominante não declarado",
  },
  dominantTaken: (quantity, distribution, k) =>
    `Contribuição dominante: ${quantity} (${distribution}); k = ${k}, da distribuição dela com as restantes contribuições.`,
  enlargedQuantities: (quantities) =>
    `Contribuições ampliadas pelo próprio fator t: ${quantities}.`,
  noCoverage: "não declarada",
  quantities: "Grandezas de entrada",
  symbol: "Símbolo",
  quantity: "Grandeza",
  source: "Origem",
  sources: {
    column: (table, column) => `coluna ${column} da tabela ${table}`,
    input: (key) => `campo ${key}`,
    formula: (key) => `fórmula ${key}`,
    constant: (value) => `constante ${value}`,
    observations: "observações repetidas",
  },
  evaluation: "Avaliação",
  evaluations: {
    standard: "Incerteza-padrão",
    typeA: "Tipo A",
    normal: "Normal (U e k)",
    rectangular: "Retangular",
    triangular: "Triangular",
    uShaped: "Em U",
    custom: "Divisor declarado",
    typeAStated: "Tipo A, pela dispersão de uma leitura",
    typeAPooled: "Tipo A, repetibilidade combinada",
    trapezoidal: "Trapezoidal",
    curvilinearTrapezoid: "Trapezoidal curvilínea (limites inexatos)",
    influences: "Resultado anterior, pelas suas influências",
    measurementModel: "Resultado de um modelo anterior",
  },
  parameters: {
    standardUncertainty: "u",
    expandedUncertainty: "U",
    coverageFactor: "k",
    halfWidth: "semiamplitude",
    lower: "limite inferior",
    upper: "limite superior",
    divisor: "divisor",
    observations: "observações",
    variance: "variância",
    standardDeviation: "s",
    averagedReadings: "leituras promediadas",
    beta: "β",
    limitHalfWidth: "incerteza de cada limite",
  },
  degreesOfFreedom: "Graus de liberdade",
  formulasTitle: "Fórmulas da folha de cálculo",
  key: "Chave",
  expression: "Expressão",
  decisionRuleTitle: "Regra de decisão (ISO/IEC 17025 7.8.6)",
  noDecisionRule:
    "O método não declara regra de decisão nem limites de tolerância.",
  decisionRules: {
    simple_acceptance: "Aceitação simples",
    guarded_acceptance: "Aceitação com banda de guarda",
    guarded_rejection: "Rejeição com banda de guarda",
    non_binary: "Declaração não binária",
  },
  specification: "Especificação",
  guardBand: (multiplier) => `banda de guarda w = ${multiplier} · U`,
  conformanceOnCertificate:
    "o certificado declara a probabilidade de conformidade de cada ponto",
  scenariosTitle:
    "4. Cenários avaliados, resultados e orçamentos (ISO/IEC 17025 7.2.2.4 c e d)",
  digitsNote:
    "Os números são os do motor, com seis algarismos significativos; a evidência guardada mantém todos os algarismos.",
  inputs: "Entradas do cenário",
  name: "Nome",
  value: "Valor",
  point: (row) => `ponto ${row}`,
  result: "Resultado",
  combinedUncertainty: "u_c",
  effectiveDegreesOfFreedom: "ν_eff",
  coverageFactorTaken: "k (graus de liberdade em que foi tomado)",
  expandedUncertainty: "U",
  budget: "Orçamento de incerteza",
  estimate: "Estimativa",
  standardUncertainty: "u(xᵢ)",
  sensitivity: "cᵢ",
  share: "Parcela de u_c²",
  diagnostics: "Diagnósticos",
  noDiagnostics: "Nenhum diagnóstico.",
  diagnosticActions: {
    monte_carlo:
      "põe o intervalo de primeira ordem em dúvida: validado por Monte Carlo (secção 5)",
    shown_at_review:
      "mostrado na revisão técnica; o produto não exige outra ação",
  },
  diagnosticNames: {
    DIAG_ZERO_COMBINED_UNCERTAINTY: "Incerteza combinada nula",
    DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
      "Graus de liberdade efetivos abaixo de um",
    DIAG_EXPLICIT_SENSITIVITY:
      "Um coeficiente de sensibilidade indicado substituiu o calculado",
    DIAG_NON_SMOOTH_MODEL:
      "O modelo usa uma função sem derivada; as grandezas nela tomam a sensibilidade indicada",
    DIAG_COVARIANCE_TERMS_INCLUDED:
      "Correlações ou covariâncias declaradas entraram na incerteza combinada",
    DIAG_DEGREES_OF_FREEDOM_CORRELATED:
      "Com grandezas correlacionadas, os graus de liberdade efetivos são os da generalização para entradas correlacionadas",
    DIAG_COVERAGE_FACTOR_FIXED: "O fator de abrangência é o que o modelo fixa",
    DIAG_TYPE_A_ESTIMATE_GIVEN:
      "Uma grandeza do Tipo A tem estimativa própria, não a média das suas leituras",
    DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION: "Contribuição não normal dominante",
    DIAG_SECOND_ORDER_SIGNIFICANT: "Termo de segunda ordem significativo",
    DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
      "O modelo deixa de estar definido a menos de uma incerteza-padrão de uma estimativa",
    DIAG_SECOND_ORDER_CORRELATED_INPUTS:
      "Com correlações declaradas, a avaliação de segunda ordem tomou as grandezas relacionadas como conjuntamente normais",
    DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
      "A avaliação de segunda ordem tomou a curtose normal para algumas entradas",
    DIAG_SECOND_ORDER_UNAVAILABLE:
      "A avaliação de segunda ordem não pôde ser feita",
    DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
      "Algumas grandezas ficaram fora da avaliação de segunda ordem",
    DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Variância de segunda ordem negativa",
    DIAG_SECOND_ORDER_RATIO_UNDEFINED:
      "Com incerteza combinada nula, a razão de segunda ordem não existe",
    DIAG_MONTE_CARLO_NOT_VALIDATED:
      "A simulação de Monte Carlo não validou o intervalo",
    DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
      "A simulação de Monte Carlo não pôde decidir a validação",
    DIAG_MONTE_CARLO_NOT_STABILIZED:
      "A simulação de Monte Carlo adaptativa não estabilizou",
    DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
      "Alguns momentos da saída de Monte Carlo não existem (uma entrada com poucos graus de liberdade)",
    DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
      "O modelo ficou indefinido em algumas tentativas de Monte Carlo",
    DIAG_MONTE_CARLO_NORMAL_MARGINALS:
      "O Monte Carlo sorteou as grandezas correlacionadas com distribuição normal, não com a declarada",
    DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
      "As incertezas das observações do ajuste provêm de um único desvio-padrão residual",
    DIAG_FIT_QUANTITIES_OMITTED:
      "O ajuste tem pontos a mais para dar as suas observações e parâmetros como grandezas",
    DIAG_MONTE_CARLO_UNAVAILABLE:
      "Nenhuma simulação de Monte Carlo pôde ser relatada",
  },
  formulaResults: "Resultados das fórmulas",
  monteCarloTitle: "5. Validação por Monte Carlo (JCGM 101, cláusula 8)",
  noMonteCarlo:
    "Não houve validação por Monte Carlo: nenhum diagnóstico pôs o intervalo de primeira ordem em dúvida, ou não foi feita.",
  linkedMonteCarlo: (models) =>
    `${models} leem o resultado de outros modelos do método e são avaliados com eles num só pedido conjunto, que também dá a covariância dos resultados (registada com cada execução). A simulação de Monte Carlo de um modelo assim sorteia só o seu modelo composto, a fórmula com os modelos que ele lê escritos por extenso: um modelo de uma saída, como a JCGM 101 o trata. Uma simulação conjunta de vários mensurandos (JCGM 102, secção 7) não é feita: cada grandeza sorteia os mesmos números em todos os modelos que a têm, e a simulação conjunta daria a cada resultado a mesma simulação e acrescentaria apenas a covariância amostral deles.`,
  monteCarloRanBy: (verdict, by, at) =>
    `Resultado: ${verdict}. Executada por ${by} em ${at}.`,
  verdicts: {
    validated: "validado",
    conservative: "conservador (o intervalo do GUM é o mais largo)",
    optimistic: "otimista (o intervalo do GUM é mais curto)",
    optimisticTypeA:
      "otimista apenas pela distribuição t de uma avaliação de tipo A",
    inconclusive: "inconclusivo",
    notComparable: "sem comparação possível",
    incomplete: "incompleto",
    unavailable: "indisponível",
    refused: "recusado pelo motor",
  },
  scenario: "Cenário",
  model: "Modelo",
  outcome: "Resultado",
  gumInterval: "Intervalo y ± U",
  monteCarloInterval: "Intervalo de Monte Carlo",
  trials: "Tiragens",
  trialCap: (cap) => `no máximo ${cap}`,
  fitsHeading: "Curvas ajustadas",
  fitParameter: "Parâmetro",
  fitStandardUncertainty: "Incerteza-padrão",
  fitPoints: (count, low, high) => `${count} pontos, x de ${low} a ${high}.`,
  fitStatedTest: (chi, nu) =>
    `Os pontos pesam pela u_c dos seus modelos. Teste qui-quadrado das incertezas declaradas (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${chi} contra ν = ${nu}, aprovado.`,
  fitRefitted: (firstChi, nu, s, chi) =>
    `Os pontos pesam pela u_c dos seus modelos. Teste qui-quadrado das incertezas declaradas (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${firstChi} contra ν = ${nu}, não cumprido: os pontos dispersam-se em torno da curva mais do que as suas incertezas explicam. O desvio-padrão do ajuste a partir dos resíduos, s = ${s}, foi combinado em quadratura com a u_c de cada ponto e a curva foi novamente ajustada com esses pesos (C2.2-18b, C2.2-18c): χ²obs = ${chi}, que cumpre o teste. Na incerteza expandida da curva, a parte que provém de s conta com o fator t de ${nu} graus de liberdade.`,
  fitResiduals: (s, nu) =>
    `Pesos iguais; a incerteza é estimada pelos resíduos: s = ${s}, com ${nu} graus de liberdade (GUM H.3).`,
  fitShared: (share) =>
    `Até ${share} % da variância de um ponto provém de influências que os pontos partilham; o ajuste por mínimos quadrados generalizados toma-as como totalmente correlacionadas entre os pontos (EURAMET cg-18 v4.0 C2.2-3b), e cada ponto pesa pelo que é só seu.`,
  toleranceHeading: "Tolerância δ",
  endpointsHeading: "Extremos de y ± U",
  deltaBasis: {
    gum: "pela u_c do resultado GUM",
    secondOrder: "pela u da avaliação de segunda ordem",
    monteCarlo: "pela u(y) da simulação (u_c é nula)",
  },
  endpointText: (end, direction, difference, state) =>
    `${end === "low" ? "Inferior" : "Superior"}: ${
      direction === "equal"
        ? "igual"
        : `${direction === "wider" ? "mais largo" : "mais curto"} em ${difference}`
    }, ${
      state === "within"
        ? "dentro de δ"
        : state === "beyond"
          ? "além de δ"
          : "não decidido pela amostragem"
    }`,
  typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
    series === "observations"
      ? `${symbol} (${readings} leituras, ${degreesOfFreedom} graus de liberdade)`
      : readings === "1"
        ? `${symbol} (o desvio-padrão de uma leitura, com ${degreesOfFreedom} graus de liberdade)`
        : `${symbol} (um desvio-padrão com ${degreesOfFreedom} graus de liberdade, na média de ${readings} leituras)`,
  typeAExplained: (point, quantities, asNormal) =>
    `${point}: y ± U fica aquém do intervalo de Monte Carlo apenas pela avaliação de tipo A de ${quantities}. Com a mesma incerteza-padrão dada como entrada normal, a simulação dá: ${asNormal}.`,
  typeAReading:
    "Para uma avaliação de tipo A de poucas leituras, a JCGM 101:2008 (6.4.9) atribui uma distribuição t escalada e deslocada com n − 1 graus de liberdade: o seu intervalo de 95 % é muito mais largo do que o de uma distribuição normal de desvio-padrão s/√n, e a sua variância, (n − 1)/(n − 3)·s²/n, não existe com três leituras ou menos. O GUM (4.2.3, G.4), o EA-4/02 M:2022 e a NIT-DICLA-021, as regras pelas quais a acreditação avalia, tomam u = s/√n e levam as poucas leituras pelos graus de liberdade efetivos e pelo fator de expansão. Os dois documentos diferem aqui por conceção, e o certificado segue o GUM. Mais leituras, ou uma repetibilidade combinada do histórico do próprio laboratório com mais graus de liberdade (GUM 4.2.4; EA-4/02 M:2022 3.2.2 b), reduzem a diferença.",
  typeAConfirmed: (by, at) =>
    `${by} confirmou esta diferença na aprovação, em ${at}.`,
  typeAUnconfirmed:
    "Nenhum aprovador confirmou ainda esta diferença; a aprovação pede a confirmação.",
  optimisticConfirmed: (by, at) =>
    `${by} confirmou na aprovação, em ${at}, que leu este resultado otimista, que os diagnósticos do método não exigiam.`,
  optimisticUnconfirmed:
    "Nenhum aprovador confirmou ainda este resultado otimista; a aprovação pede a confirmação, embora os diagnósticos do método não exigissem a validação.",
  changesTitle:
    "6. O que mudou desde a versão anterior (ISO/IEC 17025 7.2.2.2 e 7.11.2)",
  firstVersion: "Esta é a primeira versão do método.",
  parentUnavailable: (version) =>
    `A versão anterior (${version}) não tem definição que se possa avaliar.`,
  comparedWith: (version) =>
    `Os cenários desta versão avaliados também na versão ${version}, com o mesmo motor; só os números que mudaram aparecem.`,
  sameDefinition: "A definição normalizada não mudou.",
  noChange: "Nenhum resultado mudou.",
  before: "Versão anterior",
  after: "Esta versão",
  changedQuantities: {
    value: "valor",
    u_c: "u_c",
    nu_eff: "ν_eff",
    k: "k",
    U: "U",
  },
  unevaluated: (scenario, reason) =>
    `O cenário ${scenario} não pôde ser avaliado na versão anterior: ${reason}`,
  transitionsTitle: "7. Pessoas e datas",
  action: "Ação",
  person: "Pessoa",
  date: "Data",
  actions: {
    create: "Criação",
    new_version: "Nova versão",
    update: "Alteração",
    request_approval: "Pedido de aprovação",
    technical_review: "Revisão técnica",
    quality_approve: "Aprovação da qualidade",
    publish: "Publicação",
    return_to_draft: "Regresso ao rascunho",
    archive: "Arquivo",
    monte_carlo_validation: "Validação por Monte Carlo",
    laboratory_validation: "Validação do laboratório",
  },
  laboratoryTitle:
    "8. Validação pelo laboratório e declaração de adequação (ISO/IEC 17025 7.2.2.4 b, d e e)",
  laboratoryMissing:
    "O laboratório não registou a sua validação desta versão: o uso pretendido, os requisitos, a comparação com um resultado de referência que escolheu e a declaração de adequação. Enquanto não o fizer, este registo não declara o método adequado ao uso.",
  intendedUse: "Uso pretendido",
  requirements: "Requisitos",
  reference: "Resultado de referência e sua origem",
  comparisons: "Comparação com a referência",
  referenceValue: "Referência",
  difference: "Diferença",
  normalizedError: "Eₙ",
  agrees: "|Eₙ| ≤ 1",
  statement: "Declaração de adequação",
  recordedBy: (by, at) => `Registada por ${by} em ${at}.`,
  footer: (version) =>
    `Gerado a partir da evidência guardada da versão ${version}; gerado de novo, dá o mesmo documento.`,
};
