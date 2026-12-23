import { t } from '@lingui/core/macro'

import { namedItem, type MethodNameOf } from './method-names'
import {
  DIAGNOSTIC_CODES,
  ERROR_CODES,
  isDecimalText,
  isDiagnosticCode,
  isErrorCode,
  type Diagnostic,
  type DiagnosticCode,
  type EngineErrorDetail,
  type ErrorCode,
  type FormulaLimit,
  type MathEngineErrorDetail,
} from '@calibra-facil/math-engine'
import {
  formatCoverageFactor,
  formatDecimalValue,
  formatExpandedUncertainty,
  formatSharePercent,
} from '@calibra-facil/shared/decimal'

export type EngineAudience = 'operator' | 'author'

type Reach = 'reachable' | 'unreachable'

export const OPERATOR_ERROR_REACH = {
  ERR_REQUEST_TOO_LARGE: 'unreachable',
  ERR_JSON_SYNTAX: 'unreachable',
  ERR_INVALID_UTF8: 'unreachable',
  ERR_LONE_SURROGATE: 'unreachable',
  ERR_TRAILING_DATA: 'unreachable',
  ERR_NESTING_TOO_DEEP: 'unreachable',
  ERR_DUPLICATE_KEY: 'unreachable',
  ERR_STRING_TOO_LONG: 'unreachable',
  ERR_KEY_TOO_LONG: 'unreachable',
  ERR_WRONG_TYPE: 'unreachable',
  ERR_UNKNOWN_FIELD: 'unreachable',
  ERR_MISSING_FIELD: 'unreachable',
  ERR_MISSING_ONE_OF: 'unreachable',
  ERR_EXCLUSIVE_FIELDS: 'unreachable',
  ERR_UNKNOWN_OPERATION: 'unreachable',
  ERR_UNKNOWN_VARIANT: 'unreachable',
  ERR_INVALID_NUMBER: 'unreachable',
  ERR_NOT_AN_INTEGER: 'unreachable',
  ERR_OUT_OF_RANGE: 'unreachable',
  ERR_COLLECTION_TOO_LARGE: 'reachable',
  ERR_TOO_FEW_ITEMS: 'reachable',
  ERR_INVALID_IDENTIFIER: 'unreachable',
  ERR_DUPLICATE_ITEM: 'unreachable',
  ERR_INVALID_PROBABILITY: 'unreachable',
  ERR_NOT_POSITIVE: 'reachable',
  ERR_NEGATIVE_VALUE: 'reachable',
  ERR_INVALID_LIMITS: 'reachable',
  ERR_INVALID_CORRELATION: 'reachable',
  ERR_UNKNOWN_SYMBOL: 'unreachable',
  ERR_SELF_RELATIONSHIP: 'unreachable',
  ERR_DUPLICATE_RELATIONSHIP: 'unreachable',
  ERR_DERIVED_QUANTITY: 'unreachable',
  ERR_FORMULA_SYNTAX: 'unreachable',
  ERR_FORMULA_LIMIT: 'unreachable',
  ERR_UNKNOWN_IDENTIFIER: 'reachable',
  ERR_UNKNOWN_FUNCTION: 'unreachable',
  ERR_WRONG_ARITY: 'unreachable',
  ERR_UNUSED_QUANTITY: 'unreachable',
  ERR_DOMAIN: 'reachable',
  ERR_DIVISION_BY_ZERO: 'reachable',
  ERR_WORK_EXCEEDED: 'reachable',
  ERR_ROUNDING_UNDECIDED: 'reachable',
  ERR_RESULT_RANGE: 'reachable',
  ERR_NON_DIFFERENTIABLE_MODEL: 'reachable',
  ERR_DERIVATIVE_UNDEFINED: 'reachable',
  ERR_INVALID_COVARIANCE: 'reachable',
  ERR_COVARIANCE_NOT_PSD: 'reachable',
  ERR_DEGREES_OF_FREEDOM_BELOW_ONE: 'reachable',
  ERR_DEPENDENCY_FAILED: 'reachable',
  ERR_SINGULAR_DESIGN: 'reachable',
  ERR_INTERNAL: 'reachable',
} as const satisfies Record<ErrorCode, Reach>

export const AUTHOR_ERROR_REACH = {
  ...OPERATOR_ERROR_REACH,
  ERR_INVALID_NUMBER: 'reachable',
  ERR_INVALID_IDENTIFIER: 'reachable',
  ERR_DUPLICATE_ITEM: 'reachable',
  ERR_UNKNOWN_SYMBOL: 'reachable',
  ERR_SELF_RELATIONSHIP: 'reachable',
  ERR_DUPLICATE_RELATIONSHIP: 'reachable',
  ERR_FORMULA_SYNTAX: 'reachable',
  ERR_FORMULA_LIMIT: 'reachable',
  ERR_UNKNOWN_FUNCTION: 'reachable',
  ERR_WRONG_ARITY: 'reachable',
  ERR_UNUSED_QUANTITY: 'reachable',
} as const satisfies Record<ErrorCode, Reach>

function shown(value: string): string {
  return formatDecimalValue(value, {
    maxFractionDigits: 12,
    significantDigits: 6,
  })
}

function quoted(name: string): string {
  return `“${name}”`
}

function names(list: readonly string[]): string {
  return list.map(quoted).join(', ')
}

function formulaLimitText(limit: FormulaLimit, maximum: string): string {
  switch (limit) {
    case 'maxExpressionLength':
      return t`A expressão é longa demais para o motor (máximo de ${maximum} caracteres).`
    case 'maxAstDepth':
      return t`A expressão tem aninhamento demais para o motor (máximo de ${maximum} níveis).`
    case 'maxAstNodes':
      return t`A expressão tem termos demais para o motor (máximo de ${maximum}).`
    case 'maxIdentifierLength':
      return t`Um nome da expressão é longo demais para o motor (máximo de ${maximum} caracteres).`
    case 'maxNumberLiteralLength':
      return t`Um número da expressão é longo demais para o motor (máximo de ${maximum} caracteres).`
    case 'maxSignificantDigits':
      return t`Um número da expressão tem algarismos significativos demais (máximo de ${maximum}).`
    case 'maxExponentMagnitude':
      return t`Um número da expressão tem expoente grande demais (máximo de ${maximum}).`
    default: {
      const unhandled: never = limit
      return unhandled
    }
  }
}

export function operatorEngineErrorText(
  detail: EngineErrorDetail,
  nameOf?: MethodNameOf,
): string | null {
  switch (detail.code) {
    case 'ERR_UNKNOWN_IDENTIFIER': {
      const name = namedItem(detail.params.identifier, nameOf)
      return t`Aguardando o valor de ${name}.`
    }
    case 'ERR_DEPENDENCY_FAILED': {
      const step = namedItem(detail.params.step, nameOf)
      return t`Depende de ${step}, que não pôde ser calculado.`
    }
    case 'ERR_DOMAIN': {
      const fn = detail.params.function
      const argument = shown(detail.params.argument)
      return t`O valor ${argument} está fora do domínio de ${fn}; confira as leituras.`
    }
    case 'ERR_DIVISION_BY_ZERO':
      return t`Os valores informados levam a uma divisão por zero; confira as leituras.`
    case 'ERR_RESULT_RANGE':
      return t`O resultado é grande ou pequeno demais para ser calculado com exatidão; confira as leituras.`
    case 'ERR_ROUNDING_UNDECIDED': {
      const fn = detail.params.function
      return t`O arredondamento de ${fn} não pôde ser decidido com a precisão do motor para estes valores.`
    }
    case 'ERR_WORK_EXCEEDED':
      return t`O cálculo excede o limite de trabalho do motor; reduza o número de leituras ou avise o responsável pelo método.`
    case 'ERR_NON_DIFFERENTIABLE_MODEL': {
      const fn = detail.params.function
      const quantity = quoted(detail.params.quantity)
      return t`Com estes valores, a incerteza não pode ser propagada por ${fn} em relação a ${quantity} (função sem derivada neste ponto).`
    }
    case 'ERR_DERIVATIVE_UNDEFINED': {
      const fn = detail.params.function
      const quantity = quoted(detail.params.quantity)
      return t`A derivada de ${fn} em relação a ${quantity} não existe nos valores informados.`
    }
    case 'ERR_INVALID_COVARIANCE': {
      const first = quoted(detail.params.first)
      const second = quoted(detail.params.second)
      return t`A covariância entre ${first} e ${second} é maior do que suas incertezas permitem.`
    }
    case 'ERR_COVARIANCE_NOT_PSD': {
      const symbol = quoted(detail.params.symbol)
      return t`As correlações informadas para ${symbol} são incompatíveis entre si.`
    }
    case 'ERR_SINGULAR_DESIGN': {
      const parameters = shown(detail.params.parameters)
      return t`Os pontos não determinam os ${parameters} parâmetros do ajuste: há menos valores distintos de x do que parâmetros. Meça mais pontos distintos ou reduza o grau do ajuste.`
    }
    case 'ERR_DEGREES_OF_FREEDOM_BELOW_ONE': {
      const nu = shown(detail.params.degreesOfFreedom)
      return t`Os graus de liberdade efetivos (${nu}) ficaram abaixo de 1, e o método toma k nos graus de liberdade truncados: nenhuma tabela tem um inteiro abaixo de 1. Faça mais leituras, que dão à repetibilidade mais graus de liberdade, ou reveja o orçamento de incerteza.`
    }
    case 'ERR_NOT_POSITIVE':
      return t`Um valor que precisa ser maior que zero (incerteza, fator de abrangência ou divisor) é zero ou negativo; confira os valores do padrão.`
    case 'ERR_NEGATIVE_VALUE':
      return t`Uma incerteza informada é negativa; confira os valores do padrão.`
    case 'ERR_INVALID_LIMITS':
      return t`O limite inferior informado é maior que o superior.`
    case 'ERR_INVALID_CORRELATION':
      return t`Um coeficiente de correlação está fora do intervalo de −1 a 1.`
    case 'ERR_TOO_FEW_ITEMS': {
      const minimum = shown(detail.params.minimum)
      return t`São necessárias ao menos ${minimum} leituras para este cálculo.`
    }
    case 'ERR_COLLECTION_TOO_LARGE': {
      const maximum = shown(detail.params.maximum)
      return t`Há mais itens do que o motor aceita num cálculo (máximo de ${maximum}).`
    }
    case 'ERR_INTERNAL':
      return t`O motor de cálculo encontrou uma falha interna. Salve as leituras e avise o suporte.`
    case 'ERR_REQUEST_TOO_LARGE':
    case 'ERR_JSON_SYNTAX':
    case 'ERR_INVALID_UTF8':
    case 'ERR_LONE_SURROGATE':
    case 'ERR_TRAILING_DATA':
    case 'ERR_NESTING_TOO_DEEP':
    case 'ERR_DUPLICATE_KEY':
    case 'ERR_STRING_TOO_LONG':
    case 'ERR_KEY_TOO_LONG':
    case 'ERR_WRONG_TYPE':
    case 'ERR_UNKNOWN_FIELD':
    case 'ERR_MISSING_FIELD':
    case 'ERR_MISSING_ONE_OF':
    case 'ERR_EXCLUSIVE_FIELDS':
    case 'ERR_UNKNOWN_OPERATION':
    case 'ERR_UNKNOWN_VARIANT':
    case 'ERR_INVALID_NUMBER':
    case 'ERR_NOT_AN_INTEGER':
    case 'ERR_OUT_OF_RANGE':
    case 'ERR_INVALID_IDENTIFIER':
    case 'ERR_DUPLICATE_ITEM':
    case 'ERR_INVALID_PROBABILITY':
    case 'ERR_UNKNOWN_SYMBOL':
    case 'ERR_SELF_RELATIONSHIP':
    case 'ERR_DUPLICATE_RELATIONSHIP':
    case 'ERR_DERIVED_QUANTITY':
    case 'ERR_FORMULA_SYNTAX':
    case 'ERR_FORMULA_LIMIT':
    case 'ERR_UNKNOWN_FUNCTION':
    case 'ERR_WRONG_ARITY':
    case 'ERR_UNUSED_QUANTITY':
      return null
    default: {
      const unhandled: never = detail
      return unhandled
    }
  }
}

export function authorEngineErrorText(
  detail: EngineErrorDetail,
  nameOf?: MethodNameOf,
): string | null {
  switch (detail.code) {
    case 'ERR_FORMULA_SYNTAX': {
      const position = shown(detail.params.position)
      const found = detail.params.found
      return found === ''
        ? t`A expressão termina antes do esperado (posição ${position}).`
        : t`Erro de sintaxe na posição ${position}: ${found} não era esperado.`
    }
    case 'ERR_FORMULA_LIMIT':
      return formulaLimitText(detail.params.limit, shown(detail.params.maximum))
    case 'ERR_UNKNOWN_IDENTIFIER': {
      const name = namedItem(detail.params.identifier, nameOf)
      return t`A expressão usa ${name}, que não é uma entrada, uma variável nem um resultado anterior do método.`
    }
    case 'ERR_UNKNOWN_FUNCTION': {
      const fn = quoted(detail.params.function)
      return t`A função ${fn} não existe no motor de cálculo.`
    }
    case 'ERR_WRONG_ARITY': {
      const fn = detail.params.function
      const found = shown(detail.params.found)
      const minimum = shown(detail.params.minimum)
      const maximum = detail.params.maximum
      if (maximum === undefined) {
        return t`Número de argumentos de ${fn}: ${found}; a função pede ao menos ${minimum}.`
      }
      const most = shown(maximum)
      return most === minimum
        ? t`Número de argumentos de ${fn}: ${found}; a função pede exatamente ${minimum}.`
        : t`Número de argumentos de ${fn}: ${found}; a função aceita de ${minimum} a ${most}.`
    }
    case 'ERR_UNUSED_QUANTITY': {
      const symbol = quoted(detail.params.symbol)
      return t`A grandeza ${symbol} não aparece na expressão do modelo; remova-a ou informe um coeficiente de sensibilidade explícito.`
    }
    case 'ERR_UNKNOWN_SYMBOL': {
      const symbol = quoted(detail.params.symbol)
      return t`A relação cita ${symbol}, que não é uma grandeza do modelo.`
    }
    case 'ERR_SELF_RELATIONSHIP': {
      const symbol = quoted(detail.params.symbol)
      return t`Uma relação liga ${symbol} a ela mesma.`
    }
    case 'ERR_DUPLICATE_RELATIONSHIP': {
      const first = quoted(detail.params.first)
      const second = quoted(detail.params.second)
      return t`O par ${first} e ${second} tem mais de uma relação.`
    }
    case 'ERR_DUPLICATE_ITEM': {
      const item = quoted(detail.params.item)
      return t`O nome ${item} aparece mais de uma vez.`
    }
    case 'ERR_INVALID_IDENTIFIER':
      return t`Um nome usa caracteres que o motor não aceita: comece por uma letra e use letras, algarismos ou sublinhado.`
    case 'ERR_INVALID_NUMBER':
      return detail.params.reason === 'syntax'
        ? t`Um número do método não está escrito como decimal (algarismos, ponto decimal e expoente opcional).`
        : detail.params.reason === 'too_long'
          ? t`Um número do método é longo demais para o motor.`
          : t`O expoente de um número do método está fora da faixa aceita.`
    case 'ERR_NON_DIFFERENTIABLE_MODEL': {
      const fn = detail.params.function
      const quantity = quoted(detail.params.quantity)
      return t`${fn} não é derivável em relação a ${quantity}: informe um coeficiente de sensibilidade explícito para essa grandeza.`
    }
    case 'ERR_DERIVATIVE_UNDEFINED': {
      const fn = detail.params.function
      const quantity = quoted(detail.params.quantity)
      return t`A derivada de ${fn} em relação a ${quantity} não existe nos valores do cenário.`
    }
    case 'ERR_TOO_FEW_ITEMS': {
      const minimum = shown(detail.params.minimum)
      return t`São necessários ao menos ${minimum} itens aqui.`
    }
    case 'ERR_SINGULAR_DESIGN': {
      const parameters = shown(detail.params.parameters)
      return t`Os pontos do cenário não determinam os ${parameters} parâmetros do ajuste: há menos valores distintos de x do que parâmetros. Use mais pontos distintos no cenário ou um grau menor.`
    }
    case 'ERR_DEPENDENCY_FAILED':
    case 'ERR_DOMAIN':
    case 'ERR_DIVISION_BY_ZERO':
    case 'ERR_RESULT_RANGE':
    case 'ERR_ROUNDING_UNDECIDED':
    case 'ERR_WORK_EXCEEDED':
    case 'ERR_INVALID_COVARIANCE':
    case 'ERR_COVARIANCE_NOT_PSD':
    case 'ERR_DEGREES_OF_FREEDOM_BELOW_ONE':
    case 'ERR_NOT_POSITIVE':
    case 'ERR_NEGATIVE_VALUE':
    case 'ERR_INVALID_LIMITS':
    case 'ERR_INVALID_CORRELATION':
    case 'ERR_COLLECTION_TOO_LARGE':
    case 'ERR_INTERNAL':
      return operatorEngineErrorText(detail, nameOf)
    case 'ERR_REQUEST_TOO_LARGE':
    case 'ERR_JSON_SYNTAX':
    case 'ERR_INVALID_UTF8':
    case 'ERR_LONE_SURROGATE':
    case 'ERR_TRAILING_DATA':
    case 'ERR_NESTING_TOO_DEEP':
    case 'ERR_DUPLICATE_KEY':
    case 'ERR_STRING_TOO_LONG':
    case 'ERR_KEY_TOO_LONG':
    case 'ERR_WRONG_TYPE':
    case 'ERR_UNKNOWN_FIELD':
    case 'ERR_MISSING_FIELD':
    case 'ERR_MISSING_ONE_OF':
    case 'ERR_EXCLUSIVE_FIELDS':
    case 'ERR_UNKNOWN_OPERATION':
    case 'ERR_UNKNOWN_VARIANT':
    case 'ERR_NOT_AN_INTEGER':
    case 'ERR_OUT_OF_RANGE':
    case 'ERR_INVALID_PROBABILITY':
    case 'ERR_DERIVED_QUANTITY':
      return null
    default: {
      const unhandled: never = detail
      return unhandled
    }
  }
}

function distributionText(
  distribution: 'rectangular' | 'triangular' | 'uShaped',
): string {
  switch (distribution) {
    case 'rectangular':
      return t`distribuição retangular`
    case 'triangular':
      return t`distribuição triangular`
    case 'uShaped':
      return t`distribuição em U`
    default: {
      const unhandled: never = distribution
      return unhandled
    }
  }
}

export function dominantDistributionText(dominant: {
  taken: 'distribution_factor' | 'student_t'
  quantity: string
  distribution: 'rectangular' | 'triangular' | 'uShaped'
  share: string
  coverageFactor: string
  enlargedQuantities: readonly string[]
  studentT: { coverageFactor: string; expandedUncertainty: string }
}): string[] {
  const quantity = quoted(dominant.quantity)
  const distribution = distributionText(dominant.distribution)
  const share = formatSharePercent(dominant.share) ?? shown(dominant.share)
  const k =
    formatCoverageFactor(dominant.coverageFactor) ??
    shown(dominant.coverageFactor)
  const studentK =
    formatCoverageFactor(dominant.studentT.coverageFactor) ??
    shown(dominant.studentT.coverageFactor)
  const studentU =
    formatExpandedUncertainty(dominant.studentT.expandedUncertainty) ??
    shown(dominant.studentT.expandedUncertainty)
  const enlarged = names([...dominant.enlargedQuantities])
  return [
    dominant.taken === 'distribution_factor'
      ? t`A contribuição de ${quantity} (${distribution}) domina a incerteza combinada (${share} % de u_c²): o método toma o fator dessa distribuição com as demais contribuições, k = ${k}, que cobre a probabilidade declarada. O fator da distribuição t seria ${studentK}, com U = ${studentU}.`
      : t`A contribuição de ${quantity} (${distribution}) domina a incerteza combinada (${share} % de u_c²): o método mantém o fator da distribuição t, ${studentK}. O fator que cobre a probabilidade declarada, dessa distribuição com as demais contribuições, seria ${k}.`,
    ...(dominant.enlargedQuantities.length > 0
      ? [
          t`As contribuições com graus de liberdade finitos entram ampliadas pelo próprio fator t: ${enlarged}.`,
        ]
      : []),
  ]
}

export function modelDiagnosticText(diagnostic: Diagnostic): string {
  switch (diagnostic.code) {
    case 'DIAG_ZERO_COMBINED_UNCERTAINTY':
      return t`A incerteza combinada é zero: nenhuma grandeza contribui com incerteza.`
    case 'DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE': {
      const nu = shown(diagnostic.params.effectiveDegreesOfFreedom)
      return t`Os graus de liberdade efetivos (${nu}) ficaram abaixo de 1.`
    }
    case 'DIAG_EXPLICIT_SENSITIVITY': {
      const quantity = quoted(diagnostic.params.quantity)
      return t`${quantity} usa o coeficiente de sensibilidade informado no método, não a derivada.`
    }
    case 'DIAG_NON_SMOOTH_MODEL': {
      const list = diagnostic.params.functions.join(', ')
      return t`O modelo usa funções não deriváveis (${list}); as sensibilidades vêm do método.`
    }
    case 'DIAG_COVARIANCE_TERMS_INCLUDED': {
      const count = shown(diagnostic.params.count)
      return t`Termos de covariância na incerteza combinada: ${count}.`
    }
    case 'DIAG_DEGREES_OF_FREEDOM_CORRELATED':
      return t`Há grandezas correlacionadas; a fórmula de Welch-Satterthwaite é aplicada assim mesmo.`
    case 'DIAG_COVERAGE_FACTOR_FIXED': {
      const k = shown(diagnostic.params.coverageFactor)
      return t`O fator de abrangência é fixo pelo método: k = ${k}.`
    }
    case 'DIAG_TYPE_A_ESTIMATE_GIVEN': {
      const quantity = quoted(diagnostic.params.quantity)
      return t`${quantity} usa a estimativa informada, não a média das observações.`
    }
    case 'DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION': {
      const quantity = quoted(diagnostic.params.quantity)
      const share =
        formatSharePercent(diagnostic.params.share) ??
        shown(diagnostic.params.share)
      const distribution = distributionText(diagnostic.params.distribution)
      const factor = diagnostic.params.coverageFactor
      if (factor === undefined) {
        return t`A contribuição de ${quantity} (${distribution}) domina a incerteza combinada (${share} % de u_c²); o resultado segue essa distribuição, não a normal que um fator de abrangência fixo supõe: tome a abrangência de uma probabilidade.`
      }
      const covering = diagnostic.params.convolutionCoverageFactor
      if (covering === undefined) {
        return t`A contribuição de ${quantity} (${distribution}) domina a incerteza combinada (${share} % de u_c²); o resultado segue essa distribuição com as demais contribuições, não a distribuição t.`
      }
      const k = formatCoverageFactor(covering) ?? shown(covering)
      return t`A contribuição de ${quantity} (${distribution}) domina a incerteza combinada (${share} % de u_c²); o resultado segue essa distribuição com as demais contribuições, e o fator que cobre a probabilidade declarada é ${k}, não o da distribuição t.`
    }
    case 'DIAG_SECOND_ORDER_SIGNIFICANT': {
      const increase = shown(diagnostic.params.relativeIncrease)
      return t`Os termos de segunda ordem aumentariam a incerteza combinada em ${increase} (relativo); a aproximação de primeira ordem pode não bastar.`
    }
    case 'DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE': {
      const quantity = quoted(diagnostic.params.quantity)
      return t`O modelo deixa de estar definido a menos de uma incerteza-padrão da estimativa de ${quantity}.`
    }
    case 'DIAG_SECOND_ORDER_CORRELATED_INPUTS': {
      const count = shown(diagnostic.params.count)
      if (diagnostic.params.quantities.length === 0) {
        return t`Há relações declaradas entre grandezas (${count}); a avaliação de segunda ordem tomou as grandezas relacionadas como conjuntamente normais.`
      }
      const list = names(diagnostic.params.quantities)
      return t`Há relações declaradas entre grandezas (${count}); a avaliação de segunda ordem tomou as grandezas relacionadas como conjuntamente normais, inclusive ${list}, que têm outra distribuição declarada.`
    }
    case 'DIAG_SECOND_ORDER_KURTOSIS_ASSUMED': {
      const list = names(diagnostic.params.quantities)
      return t`A avaliação de segunda ordem supôs a curtose da distribuição normal para ${list}.`
    }
    case 'DIAG_SECOND_ORDER_UNAVAILABLE':
      return diagnostic.params.reason === 'undefined'
        ? t`A avaliação de segunda ordem não pôde ser feita: o modelo não está definido nas estimativas.`
        : diagnostic.params.reason === 'overflow'
          ? t`A avaliação de segunda ordem excedeu a faixa numérica e não foi feita.`
          : t`A avaliação de segunda ordem não alcançou a precisão necessária e não foi feita.`
    case 'DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT': {
      const list = names(diagnostic.params.quantities)
      return t`A avaliação de segunda ordem deixou de fora ${list}.`
    }
    case 'DIAG_SECOND_ORDER_VARIANCE_NEGATIVE': {
      const variance = shown(diagnostic.params.variance)
      return t`A variância de segunda ordem resultou negativa (${variance}) e foi descartada.`
    }
    case 'DIAG_SECOND_ORDER_RATIO_UNDEFINED':
      return t`A razão entre as avaliações de segunda e de primeira ordem não está definida.`
    case 'DIAG_MONTE_CARLO_NOT_VALIDATED': {
      const delta = shown(diagnostic.params.delta)
      return diagnostic.params.against === 'gum'
        ? t`O Monte Carlo não validou o intervalo da propagação de primeira ordem (tolerância ${delta}).`
        : t`O Monte Carlo não validou o intervalo da avaliação de segunda ordem (tolerância ${delta}).`
    }
    case 'DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE': {
      const delta = shown(diagnostic.params.delta)
      return diagnostic.params.against === 'gum'
        ? t`O Monte Carlo não pôde decidir se valida o intervalo da propagação de primeira ordem (tolerância ${delta}): a diferença está dentro do erro da própria simulação.`
        : t`O Monte Carlo não pôde decidir se valida o intervalo da avaliação de segunda ordem (tolerância ${delta}): a diferença está dentro do erro da própria simulação.`
    }
    case 'DIAG_MONTE_CARLO_NOT_STABILIZED': {
      const trials = shown(diagnostic.params.trials)
      return diagnostic.params.reason === 'work'
        ? t`O Monte Carlo adaptativo esgotou o limite de trabalho do motor em ${trials} ensaios, sem estabilizar.`
        : t`O Monte Carlo adaptativo atingiu o limite de ${trials} ensaios sem estabilizar.`
    }
    case 'DIAG_MONTE_CARLO_MOMENTS_UNDEFINED': {
      const quantity = quoted(diagnostic.params.quantity)
      const nu = shown(diagnostic.params.degreesOfFreedom)
      return t`${quantity} (distribuição t com ${nu} graus de liberdade) não tem todos os momentos definidos.`
    }
    case 'DIAG_MONTE_CARLO_UNDEFINED_DRAWS': {
      const count = shown(diagnostic.params.count)
      const trials = shown(diagnostic.params.trials)
      return t`Ensaios do Monte Carlo com valor indefinido: ${count} de ${trials}.`
    }
    case 'DIAG_MONTE_CARLO_NORMAL_MARGINALS': {
      const list = names(diagnostic.params.quantities)
      return t`O Monte Carlo sorteou ${list} com distribuição normal, porque estão relacionadas a outras grandezas; a distribuição declarada delas não foi reproduzida na simulação.`
    }
    case 'DIAG_FIT_SHARED_DEGREES_OF_FREEDOM': {
      const nu = shown(diagnostic.params.degreesOfFreedom)
      return t`As incertezas das observações do ajuste vêm de um único desvio-padrão residual, com ${nu} graus de liberdade; uma avaliação posterior que as trate como independentes superestima os graus de liberdade efetivos.`
    }
    case 'DIAG_FIT_QUANTITIES_OMITTED': {
      const points = shown(diagnostic.params.points)
      const maximum = shown(diagnostic.params.maximum)
      return t`O ajuste tem ${points} pontos, mais que os ${maximum} cujas observações e parâmetros cabem como grandezas de uma avaliação posterior; essas grandezas não foram fornecidas.`
    }
    case 'DIAG_MONTE_CARLO_UNAVAILABLE':
      return diagnostic.params.reason === 'undefined'
        ? t`O Monte Carlo não foi feito: o modelo fica indefinido em todos os ensaios, ou em quase todos; vale o resultado da propagação de primeira ordem.`
        : diagnostic.params.reason === 'overflow'
          ? t`O Monte Carlo não foi feito: os valores deste modelo excedem a faixa numérica da simulação; vale o resultado da propagação de primeira ordem.`
          : t`O Monte Carlo não foi feito: a precisão numérica da simulação não basta para este modelo; vale o resultado da propagação de primeira ordem.`
    default: {
      const unhandled: never = diagnostic
      return unhandled
    }
  }
}

function isEngineDetail(
  detail: MathEngineErrorDetail,
): detail is EngineErrorDetail {
  return isErrorCode(detail.code)
}

function unexplainedEngineErrorText(): string {
  return t`O motor de cálculo não conseguiu concluir este cálculo. Confira as leituras e as fórmulas; se persistir, avise quem administra o sistema.`
}

export function engineErrorText(
  detail: MathEngineErrorDetail & { readonly message?: string },
  audience: EngineAudience,
  nameOf?: MethodNameOf,
): string {
  if (!isEngineDetail(detail)) return unexplainedEngineErrorText()
  const text =
    audience === 'operator'
      ? operatorEngineErrorText(detail, nameOf)
      : authorEngineErrorText(detail, nameOf)
  return text ?? unexplainedEngineErrorText()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function matchesParam(spec: unknown, value: unknown): boolean {
  if (typeof spec === 'string') {
    const optional = spec.endsWith('?')
    if (value === undefined) return optional
    const kind = optional ? spec.slice(0, -1) : spec
    if (kind === 'text') return typeof value === 'string'
    if (kind === 'decimal') {
      return typeof value === 'string' && isDecimalText(value)
    }
    if (kind === 'list') {
      return (
        Array.isArray(value) && value.every((item) => typeof item === 'string')
      )
    }
    if (kind === 'boolean') return typeof value === 'boolean'
    return false
  }
  if (!isRecord(spec) || !Array.isArray(spec.oneOf)) return false
  if (value === undefined) return spec.optional === true
  return spec.oneOf.some((option) => option === value)
}

function matchesParams(specs: object, params: unknown): boolean {
  if (!isRecord(params)) return false
  const expected = Object.entries(specs)
  const known = new Set(expected.map(([name]) => name))
  return (
    Object.keys(params).every((name) => known.has(name)) &&
    expected.every(([name, spec]) => matchesParam(spec, params[name]))
  )
}

export function isEngineErrorDetail(
  value: unknown,
): value is EngineErrorDetail & { readonly message?: string } {
  if (!isRecord(value)) return false
  const { code, path, params, message } = value
  return (
    typeof code === 'string' &&
    isErrorCode(code) &&
    typeof path === 'string' &&
    (message === undefined || typeof message === 'string') &&
    matchesParams(ERROR_CODES[code].params, params)
  )
}

export function isModelDiagnostic(value: unknown): value is Diagnostic {
  if (!isRecord(value)) return false
  const { code, severity, params } = value
  if (typeof code !== 'string' || !isDiagnosticCode(code)) return false
  const known: DiagnosticCode = code
  return (
    severity === DIAGNOSTIC_CODES[known].severity &&
    matchesParams(DIAGNOSTIC_CODES[known].params, params)
  )
}
