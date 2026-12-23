import { t } from '@lingui/core/macro'
import {
  formatCoverageFactor,
  formatExpandedUncertainty,
  formatGroupedUpToDecimalPlaces,
} from '@calibra-facil/shared/decimal'
import {
  isAwaitingInput,
  isMethodDiagnosticCode,
  rootCauseOf,
  type CalculationCause,
  type EngineFailure,
  type MethodDiagnostic,
  type MethodDiagnosticCode,
} from '@calibra-facil/method-definition'

import {
  columnRoleNamed,
  reportingRoleNamed,
  tableRoleNamed,
} from '@/features/methods/reporting-roles'
import { namedItem, type MethodNameOf } from './method-names'
import {
  engineErrorText,
  isEngineErrorDetail,
  type EngineAudience,
} from './engine-messages'

const AWAITING_CODES: ReadonlySet<string> = new Set([
  'REQUIRED_PREVIEW_INPUT_MISSING',
  'PREVIEW_TABLE_CELL_MISSING',
  'ROW_FORMULA_TABLE_INPUT_MISSING',
  'ROW_MEASUREMENT_MODEL_TABLE_INPUT_MISSING',
])

export function isAwaitingDiagnostic(
  diagnostic: Pick<MethodDiagnostic, 'code' | 'engine' | 'cause'>,
): boolean {
  return AWAITING_CODES.has(diagnostic.code) || isAwaitingInput(diagnostic)
}

function causeText(
  cause: CalculationCause,
  audience: EngineAudience,
  nameOf?: MethodNameOf,
): string {
  if (cause.kind === 'missing') {
    const name = namedItem(cause.name, nameOf)
    return t`Aguardando o valor de ${name}.`
  }
  return engineErrorText(cause.error, audience, nameOf)
}

function detailText(diagnostic: MethodDiagnostic, key: string): string {
  const value = diagnostic.details?.[key]
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : ''
}

function fieldOf(path: string | undefined, nameOf?: MethodNameOf): string {
  if (!path) return ''
  const [, field = ''] = path.split('.')
  return namedItem(field, nameOf)
}

function codeText(
  code: MethodDiagnosticCode,
  diagnostic: MethodDiagnostic,
  nameOf?: MethodNameOf,
): string {
  const field = fieldOf(diagnostic.path, nameOf)
  const named = (key: string) => namedItem(detailText(diagnostic, key), nameOf)
  switch (code) {
    case 'METHOD_SHAPE_INVALID':
      return t`O método está num formato que o compilador não lê.`
    case 'DUPLICATE_METHOD_KEY':
    case 'DUPLICATE_TABLE_COLUMN_KEY':
    case 'ROW_FORMULA_VARIABLE_COLLISION':
      return t`O nome ${field} é usado por mais de uma definição do método; use nomes distintos.`
    case 'METHOD_COVERAGE_NAME_TAKEN': {
      const name = `“${detailText(diagnostic, 'name')}”`
      return t`${name} é o nome pelo qual as fórmulas leem a abrangência declarada; renomeie a chave que o usa.`
    }
    case 'VARIABLE_BINDING_TABLE_UNKNOWN':
    case 'ROW_FORMULA_TABLE_UNKNOWN':
      return t`${field} se refere a uma tabela que o método não tem.`
    case 'TABLE_COLUMN_BINDING_REQUIRES_AGGREGATE':
    case 'ROW_FORMULA_OUTPUT_REQUIRES_AGGREGATE':
    case 'ROW_MEASUREMENT_MODEL_OUTPUT_REQUIRES_AGGREGATE':
      return t`${field} usa uma coluna de tabela fora da linha: use média, desvio-padrão, mínimo ou máximo.`
    case 'ROW_FORMULA_CROSS_TABLE_BINDING':
    case 'ROW_FORMULA_CROSS_TABLE_DEPENDENCY':
      return t`${field} mistura linhas de tabelas diferentes.`
    case 'UNKNOWN_FORMULA_VARIABLE':
    case 'UNKNOWN_ACCEPTANCE_CRITERION_VARIABLE':
    case 'UNKNOWN_MEASUREMENT_MODEL_VARIABLE':
      return t`${field} usa um nome que o método não declara.`
    case 'NON_NUMERIC_FORMULA_VARIABLE':
    case 'NON_NUMERIC_ACCEPTANCE_CRITERION_VARIABLE':
      return t`${field} usa um campo que não é numérico.`
    case 'METHOD_AGGREGATE_INVALID':
    case 'METHOD_AGGREGATE_TOO_FEW_VALUES':
      return t`A agregação em ${field} é inválida ou tem valores de menos.`
    case 'FORMULA_COMPILE_FAILED':
    case 'ACCEPTANCE_CRITERION_COMPILE_FAILED':
    case 'MEASUREMENT_MODEL_COMPILE_FAILED':
      return t`${field} não compila: confira a expressão.`
    case 'DIMENSIONAL_ERROR':
      return t`As unidades de ${field} não são coerentes.`
    case 'FORMULA_CYCLE':
      return t`As fórmulas dependem umas das outras em ciclo, a partir de ${field}.`
    case 'FORMULA_TRUNCATED_ARGUMENT_ROUNDED': {
      const fn = detailText(diagnostic, 'function')
      return t`${field} trunca para inteiro (${fn}) um valor calculado com uma função arredondada: um inteiro exato pode chegar como um a menos. Escreva-o a partir de quadrados e produtos das entradas.`
    }
    case 'MEASUREMENT_MODEL_NON_SMOOTH_QUANTITY':
      return t`Uma grandeza do modelo ${field} aparece numa função sem derivada: informe o coeficiente de sensibilidade.`
    case 'MEASUREMENT_MODEL_QUANTITY_UNUSED':
      return t`Uma grandeza do modelo ${field} não aparece na expressão.`
    case 'MEASUREMENT_MODEL_DEGREES_OF_FREEDOM_RULE_MISSING':
      return t`O modelo ${field} declara uma probabilidade de abrangência, mas não diz em que graus de liberdade k é tomado: escolha truncados para o inteiro abaixo, como pedem a EA e a Cgcre, ou com a fração, que o GUM também aceita.`
    case 'MEASUREMENT_MODEL_DOMINANT_CONTRIBUTION_COVERAGE_MISSING':
      return t`O modelo ${field} declara uma probabilidade de abrangência, mas não diz que fator usa quando uma contribuição retangular, triangular ou em U domina: escolha o fator dessa distribuição, como fazem a EA e a EURAMET, ou o fator da distribuição t de Student.`
    case 'MEASUREMENT_MODEL_TYPE_A_DEGREES_OF_FREEDOM_MISSING':
      return t`Uma grandeza do modelo ${field} informa a repetibilidade pelo desvio-padrão ou pela variância de uma leitura: informe os graus de liberdade desse desvio-padrão, n − 1 para as n leituras do ensaio de onde ele vem.`
    case 'MEASUREMENT_MODEL_POOLED_REPEATABILITY_UNKNOWN': {
      const pooled = detailText(diagnostic, 'pooled')
      return t`Uma grandeza do modelo ${field} toma a repetibilidade combinada ${pooled}, que o método não declara.`
    }
    case 'MEASUREMENT_MODEL_POOLED_DEGREES_OF_FREEDOM_STATED':
      return t`Uma grandeza do modelo ${field} toma os graus de liberdade da repetibilidade combinada: apague os que ela informa.`
    case 'POOLED_REPEATABILITY_INVALID':
      return detailText(diagnostic, 'field') === 'degreesOfFreedom'
        ? t`Os graus de liberdade da repetibilidade combinada ${field} são um número maior que zero.`
        : t`O desvio-padrão da repetibilidade combinada ${field} é um número maior ou igual a zero.`
    case 'MEASUREMENT_MODEL_LINK_INVALID': {
      const linked = named('model')
      switch (detailText(diagnostic, 'reason')) {
        case 'unknown':
          return t`Uma grandeza do modelo ${field} lê o modelo ${linked}, que o método não declara.`
        case 'order':
          return t`Uma grandeza do modelo ${field} lê o modelo ${linked}, declarado depois dele: um modelo lê só os modelos acima dele.`
        case 'scope':
          return t`O modelo ${field} não pode ler o modelo ${linked}: um modelo avaliado uma vez lê só modelos avaliados uma vez, e um modelo por ponto lê modelos da mesma tabela ou avaliados uma vez.`
        default:
          return t`Uma grandeza do modelo ${field} é o resultado do modelo ${linked}, que dá a estimativa, a incerteza e os graus de liberdade: apague a fonte, os graus de liberdade e a sensibilidade dela.`
      }
    }
    case 'MEASUREMENT_MODEL_LINK_NAME_TAKEN': {
      const symbol = detailText(diagnostic, 'symbol')
      return t`A grandeza ${symbol} tem a chave de um modelo avaliado com ela: renomeie a grandeza ou o modelo.`
    }
    case 'MEASUREMENT_MODEL_LINKED_QUANTITY_UNDECLARED': {
      const symbol = detailText(diagnostic, 'symbol')
      return t`Os modelos ligados declaram, cada um, uma grandeza ${symbol}: diga em cada um se é a mesma grandeza nos modelos ligados ou uma grandeza própria.`
    }
    case 'MEASUREMENT_MODEL_LINKED_QUANTITY_DIFFERS': {
      const symbol = detailText(diagnostic, 'symbol')
      return t`A grandeza ${symbol} é a mesma nos modelos ligados, mas a fonte, a incerteza, os graus de liberdade, a unidade ou as correlações dela diferem entre eles: uma grandeza tem uma só declaração.`
    }
    case 'MEASUREMENT_MODEL_LINKED_COVERAGE_DIFFERS': {
      const models = detailText(diagnostic, 'models').split(',').join(', ')
      return t`Os modelos ligados ${models} são avaliados juntos, com uma só abrangência: declare neles a mesma probabilidade de abrangência e a mesma regra dos graus de liberdade, ou o mesmo fator de abrangência fixo. Na edição de um deles, Usar a abrangência deste modelo nos modelos ligados aplica a dele aos outros.`
    }
    case 'MEASUREMENT_MODEL_LINKED_SENSITIVITY':
      return t`Uma grandeza do modelo ${field} tem coeficiente de sensibilidade informado, que vale para uma só equação, e o modelo é avaliado junto com outros: escreva a grandeza na equação do modelo.`
    case 'METHOD_COVERAGE_UNDECLARED':
      return t`O método calcula uma incerteza expandida, mas não declara a abrangência: escolha uma probabilidade de abrangência ou um fator de abrangência fixo.`
    case 'METHOD_COVERAGE_DEGREES_OF_FREEDOM_RULE_MISSING':
      return t`O método declara uma probabilidade de abrangência, mas não diz em que graus de liberdade k é tomado: escolha truncados para o inteiro abaixo, como pedem a EA e a Cgcre.`
    case 'METHOD_COVERAGE_FRACTIONAL_RULE_IN_FORMULA':
      return t`O método declara a fração dos graus de liberdade, mas student_t_inverse_2t toma k no inteiro abaixo, como a função TINV das planilhas: escolha truncados, ou calcule o resultado num modelo de medição, que toma k com a fração.`
    case 'METHOD_COVERAGE_NOT_READ':
      return t`As fórmulas não leem a abrangência declarada: use student_t_inverse_2t(1 - coverage_probability, ν), ou coverage_factor quando o fator é fixo.`
    case 'REPORTING_ROLE_DUPLICATED': {
      const role = reportingRoleNamed(detailText(diagnostic, 'role'))
      const first = named('first')
      const second = named('second')
      return t`${first} e ${second} declaram o mesmo papel (${role}) para a mesma linha de resultado; cada papel tem uma só saída por linha.`
    }
    case 'REPORTING_EXPANDED_UNCERTAINTY_MISSING': {
      const role = reportingRoleNamed(detailText(diagnostic, 'role'))
      return t`${field} declara o papel ${role}, mas a linha de resultado dele não declara a incerteza expandida.`
    }
    case 'REPORTING_RESULT_VALUE_MISSING':
      return t`${field} é a incerteza expandida de uma linha de resultado que não declara o valor: marque a saída do resultado como resultado principal, valor medido ou indicação média.`
    case 'REPORTING_COVERAGE_FACTOR_MISSING':
      return t`O método declara uma probabilidade de abrangência, mas a linha de resultado de ${field} não declara qual saída é o fator de abrangência k.`
    case 'REPORTING_DEGREES_OF_FREEDOM_MISSING':
      return t`O fator de abrangência ${field} só corresponde à probabilidade declarada para os seus graus de liberdade: declare a saída que os calcula como graus de liberdade efetivos.`
    case 'REPORTING_FIXED_FACTOR_DEGREES_OF_FREEDOM_MISSING':
      return t`O fator de abrangência fixo só dá a probabilidade declarada quando os graus de liberdade efetivos são grandes o bastante, e o certificado confere isso em cada ponto: declare a saída da linha de ${field} que os calcula como graus de liberdade efetivos.`
    case 'REPORTING_T_QUANTILE_NOT_DECLARED_DEGREES_OF_FREEDOM': {
      const declared = named('declared')
      const written = named('written')
      return t`${field} calcula o quantil t com ${written} graus de liberdade, mas a linha declara ${declared} como os graus de liberdade efetivos.`
    }
    case 'REPORTING_T_QUANTILE_OUTSIDE_COVERAGE_FACTOR':
      return t`${field} calcula um quantil t, mas não está declarada como o fator de abrangência da sua linha de resultado.`
    case 'METHOD_COVERAGE_FACTOR_BELOW_NORMAL': {
      const factor =
        formatCoverageFactor(detailText(diagnostic, 'factor')) ?? ''
      const normal =
        formatCoverageFactor(detailText(diagnostic, 'normalFactor')) ?? ''
      return t`O fator de abrangência fixo k = ${factor} é menor que ${normal}, o fator de uma distribuição normal para a probabilidade declarada: nenhum número de graus de liberdade torna verdadeira a frase do certificado. Aumente k ou declare uma probabilidade menor.`
    }
    case 'METHOD_NORMAL_COVERAGE_WITHOUT_PROBABILITY':
      return t`normal_coverage_factor é o fator de abrangência normal da probabilidade declarada, mas o método não declara uma probabilidade de abrangência.`
    case 'METHOD_CERTIFICATE_TABLE_MISSING':
      return t`Toda calibração aprovada emite um certificado, e a tabela de resultados dele precisa de uma tabela de pontos com o valor do resultado e a sua incerteza expandida. Declare esses papéis nas fórmulas de uma tabela ou num modelo de medição.`
    case 'REPORTING_COMBINED_UNCERTAINTY_MISSING':
      return t`O certificado confere que ${field} é o fator de abrangência vezes a incerteza-padrão combinada: declare a saída que calcula u_c como incerteza-padrão combinada.`
    case 'REPORTING_COVERAGE_FACTOR_LITERAL': {
      const literal = detailText(diagnostic, 'literal')
      return t`${field} escreve o número ${literal} como fator de abrangência, mas o método declara uma probabilidade: onde os graus de liberdade são infinitos use normal_coverage_factor; nos demais casos, student_t_inverse_2t(1 - coverage_probability, ν).`
    }
    case 'REPORTING_EXPANDED_UNCERTAINTY_NOT_K_TIMES_UC': {
      const factor = named('factor')
      const combined = named('combined')
      return t`${field} não está escrita como ${factor} * ${combined}. O certificado recusa todo ponto em que U difere de k · u_c.`
    }
    case 'REPORTING_ROLE_UNIT_MISMATCH': {
      const role = reportingRoleNamed(detailText(diagnostic, 'role'))
      const unit = detailText(diagnostic, 'unit') || '—'
      const expected = detailText(diagnostic, 'expected') || '—'
      return t`${field} declara ${role} na unidade ${unit}, mas a linha de resultado pede ${expected}: o erro, U e u_c de um ponto têm a mesma unidade, e k e ν(eff) não têm unidade.`
    }
    case 'INPUT_TABLE_ROLE_DUPLICATED': {
      const role = `“${tableRoleNamed(detailText(diagnostic, 'role'))}”`
      const first = named('first')
      const second = named('second')
      return t`${first} e ${second} declaram registrar o mesmo ensaio, ${role}; o método tem uma tabela para cada ensaio.`
    }
    case 'INPUT_COLUMN_ROLE_OUTSIDE_TABLE_ROLE': {
      const role = `“${columnRoleNamed(detailText(diagnostic, 'role'))}”`
      const expected = `“${tableRoleNamed(detailText(diagnostic, 'expected'))}”`
      const column = named('column')
      return t`A coluna ${column} declara o papel ${role}, que só existe numa tabela que registra ${expected}.`
    }
    case 'INPUT_COLUMN_ROLE_DUPLICATED': {
      const role = `“${columnRoleNamed(detailText(diagnostic, 'role'))}”`
      const table = named('table')
      return t`A tabela ${table} tem mais de uma coluna com o papel ${role}; declare-o numa só.`
    }
    case 'INPUT_READING_NOT_NUMBER': {
      const column = named('column')
      return t`A coluna ${column} é declarada como leitura, mas não é numérica.`
    }
    case 'INPUT_TABLE_READINGS_MISSING': {
      const table = named('table')
      const role = `“${tableRoleNamed(detailText(diagnostic, 'role'))}”`
      return t`A tabela ${table} registra ${role}, mas nenhuma coluna dela é declarada como leitura; o certificado imprime as leituras dessa tabela.`
    }
    case 'INPUT_ECCENTRICITY_POSITION_MISSING': {
      const table = named('table')
      return t`A tabela ${table} é declarada como ensaio de excentricidade, mas nenhuma coluna dela é declarada como a posição da carga.`
    }
    case 'INPUT_ECCENTRICITY_READING_PHASE': {
      const column = named('column')
      return t`No ensaio de excentricidade cada posição tem uma leitura, ou uma antes do ajuste e uma após: declare a fase de ${column} ao lado de outra leitura e não repita a fase de outra leitura.`
    }
    case 'PHASE_WITHOUT_BLOCK':
      return t`${field} é calculado só antes ou só após o ajuste, mas não pertence a nenhum bloco de fases: escolha o bloco cujas fases a execução registra.`
    case 'PHASE_BLOCK_UNDECLARED': {
      const block = `“${detailText(diagnostic, 'block')}”`
      return t`${field} pertence ao bloco de fases ${block}, que nenhuma tabela do método declara: declare o bloco numa tabela ou escolha um bloco declarado.`
    }
    case 'PHASE_REPORTING_MISMATCH': {
      const block = `“${detailText(diagnostic, 'blockLabel')}”`
      return detailText(diagnostic, 'reportingPhase') === 'before'
        ? t`${field} é impresso no certificado como antes do ajuste, mas a execução do bloco ${block} o calcula noutra fase: use a mesma fase nos dois.`
        : t`${field} é impresso no certificado como após o ajuste, mas a execução do bloco ${block} o calcula noutra fase: use a mesma fase nos dois.`
    }
    case 'PHASE_READS_OTHER_PHASE': {
      const source = named('source')
      return detailText(diagnostic, 'phase') === 'before'
        ? t`${field} é calculado antes do ajuste, mas lê ${source}, registrado após o ajuste: quando só uma fase é realizada, falta-lhe o valor.`
        : t`${field} é calculado após o ajuste, mas lê ${source}, registrado antes do ajuste: quando só uma fase é realizada, falta-lhe o valor.`
    }
    case 'INPUT_RESULTS_TABLE_ROLE_MISSING': {
      const table = named('table')
      return t`A tabela ${table} traz as linhas de resultado do certificado: declare-a como a tabela de pontos de calibração.`
    }
    case 'INPUT_POINT_COLUMN_MISSING': {
      const table = named('table')
      return t`A tabela ${table} traz as linhas de resultado do certificado: declare a coluna que identifica cada ponto, que rotula o ponto no certificado e é comparada com o escopo acreditado.`
    }
    case 'INPUT_POINT_COLUMN_UNKNOWN': {
      const table = named('table')
      return t`A coluna de ponto declarada para a tabela ${table} não é uma coluna dela.`
    }
    case 'PREVIEW_REQUIRED':
    case 'POSITIVE_PREVIEW_REQUIRED':
      return t`Para publicar, o método precisa de ao menos um cenário de prévia que passe.`
    case 'PREVIEW_FAILED':
      return t`O cenário de prévia ${field} não passou.`
    case 'PREVIEW_EXPECTED_VALUE_INVALID':
      return t`O valor esperado em ${field} não é um número decimal.`
    case 'PREVIEW_EXPECTED_VALUE_MISMATCH':
      return t`O resultado de ${field} não arredonda para o valor esperado escrito.`
    case 'COMPILED_METHOD_SNAPSHOT_REQUIRED':
    case 'COMPILED_METHOD_SNAPSHOT_INVALID':
    case 'COMPILED_METHOD_SNAPSHOT_MISMATCH':
      return t`O método congelado nesta calibração não confere com o registro do método; reexecute a calibração com o método atual.`
    case 'UNCERTAINTY_PARAMS_NOT_GUM_MODELED':
      return t`Há componentes de incerteza Tipo B configurados, mas nenhum modelo de medição os usa.`
    case 'REQUIRED_PREVIEW_INPUT_MISSING':
    case 'PREVIEW_TABLE_CELL_MISSING':
    case 'ROW_FORMULA_TABLE_INPUT_MISSING':
    case 'ROW_MEASUREMENT_MODEL_TABLE_INPUT_MISSING':
      return t`Aguardando o preenchimento de ${field}.`
    case 'PREVIEW_INPUT_NOT_DECIMAL':
    case 'PREVIEW_OBSERVATION_NOT_DECIMAL':
    case 'PREVIEW_TABLE_CELL_NOT_DECIMAL':
      return t`O valor de ${field} não é um número decimal que o motor aceite.`
    case 'PREVIEW_INPUT_BELOW_MIN':
      return t`O valor de ${field} está abaixo do mínimo do método.`
    case 'PREVIEW_INPUT_ABOVE_MAX':
      return t`O valor de ${field} está acima do máximo do método.`
    case 'PREVIEW_INPUT_NOT_INTEGER':
      return t`O valor de ${field} precisa ser um número inteiro.`
    case 'PREVIEW_INPUT_NOT_ARRAY':
    case 'PREVIEW_TABLE_NOT_ARRAY':
    case 'PREVIEW_TABLE_ROW_INVALID':
      return t`Os dados de ${field} estão num formato que o método não lê.`
    case 'PREVIEW_OBSERVATION_COUNT_BELOW_MIN':
      return t`${field} tem menos leituras do que o método pede.`
    case 'PREVIEW_OBSERVATION_COUNT_ABOVE_MAX':
      return t`${field} tem mais leituras do que o método aceita.`
    case 'PREVIEW_TABLE_ROW_COUNT_BELOW_MIN':
      return t`${field} tem menos linhas do que o método pede.`
    case 'PREVIEW_TABLE_ROW_COUNT_ABOVE_MAX':
      return t`${field} tem mais linhas do que o método aceita.`
    case 'PREVIEW_SELECT_INPUT_NOT_TEXT':
    case 'PREVIEW_SELECT_INPUT_INVALID_OPTION':
      return t`Escolha uma das opções do método em ${field}.`
    case 'FORMULA_PREVIEW_FAILED':
    case 'ROW_FORMULA_PREVIEW_FAILED':
    case 'MEASUREMENT_MODEL_PREVIEW_FAILED':
    case 'ROW_MEASUREMENT_MODEL_PREVIEW_FAILED':
    case 'ACCEPTANCE_CRITERION_PREVIEW_FAILED':
      return t`Não foi possível calcular ${field}.`
    case 'BLOCKING_ACCEPTANCE_CRITERION_FAILED':
      return diagnostic.message
    case 'CURVE_FIT_TABLE_UNKNOWN': {
      const table = named('table')
      return t`O ajuste ${field} lê as linhas de ${table}, que não é uma tabela do método.`
    }
    case 'CURVE_FIT_SOURCE_UNKNOWN': {
      const axis = detailText(diagnostic, 'axis')
      const source = named('source')
      const table = named('table')
      return t`O ajuste ${field} toma ${axis} de ${source}, que não é coluna, fórmula por ponto nem modelo por ponto de ${table}.`
    }
    case 'CURVE_FIT_STATED_REQUIRES_MODEL':
      return t`O ajuste ${field} declara a incerteza de cada ponto, que só o resultado de um modelo de medição tem: tome y de um modelo, ou estime a incerteza pelos resíduos.`
    case 'CURVE_FIT_DEGREE_INVALID':
      return t`O grau do ajuste ${field} vai de 0 a 10, e é pelo menos 1 sem o termo constante.`
    case 'CURVE_FIT_VALUE_INVALID':
      return t`O ajuste ${field} declara um centro, um ponto a avaliar ou uma probabilidade de abrangência que não é um número, ou mais de 64 pontos a avaliar.`
    case 'CURVE_FIT_SHARED_QUANTITY_UNKNOWN': {
      const quantity = named('quantity')
      return t`O ajuste ${field} diz que os pontos partilham ${quantity}, que não é grandeza do modelo que dá y.`
    }
    case 'CURVE_FIT_SHARED_QUANTITY_RELATED': {
      const quantity = named('quantity')
      const other = named('other')
      return t`O ajuste ${field} partilha uma grandeza relacionada a outra: ${quantity} e ${other}. Marque as duas como partilhadas, com a relação dada como correlação, ou nenhuma.`
    }
    case 'CURVE_FIT_POINTS_LEFT_OUT': {
      const rows = detailText(diagnostic, 'rows')
      return t`O ajuste ${field} deixou de fora as linhas ${rows}, em que x ou y não foram calculados.`
    }
    case 'CURVE_FIT_TOO_FEW_POINTS': {
      const minimum = detailText(diagnostic, 'minimum')
      const points = detailText(diagnostic, 'points')
      return t`O ajuste ${field} precisa de pelo menos ${minimum} pontos com x e y, e há ${points}: ele não é feito, e o certificado não o traz.`
    }
    case 'CURVE_FIT_FAILED':
      return t`Não foi possível fazer o ajuste ${field}.`
    case 'CURVE_FIT_SCATTER_ADDED': {
      const chi =
        formatGroupedUpToDecimalPlaces(
          detailText(diagnostic, 'chiSquared'),
          3,
        ) ?? ''
      const nu = detailText(diagnostic, 'degreesOfFreedom')
      const deviation =
        formatExpandedUncertainty(
          detailText(diagnostic, 'standardDeviation'),
        ) ?? ''
      const unit = detailText(diagnostic, 'unit')
      const s = unit ? `${deviation} ${unit}` : deviation
      return t`Os pontos do ajuste ${field} se dispersam em torno da curva mais do que as suas incertezas declaradas explicam (χ²obs = ${chi}, maior que ν = ${nu}). O desvio-padrão dessa dispersão, s = ${s}, foi combinado com a incerteza de cada ponto e a curva foi ajustada de novo, como o certificado diz. Se s for grande diante das incertezas dos pontos, outro grau pode descrever melhor os pontos.`
    }
    case 'ENGINE_CONTRACT_MISMATCH': {
      const compiled = detailText(diagnostic, 'compiledContractVersion')
      const running = detailText(diagnostic, 'runningContractVersion')
      return t`O método foi compilado para o contrato ${compiled} do motor, mas este motor fala o contrato ${running}. Recompile o método antes de executar.`
    }
    default: {
      const unhandled: never = code
      return unhandled
    }
  }
}

export function methodDiagnosticText(
  diagnostic: MethodDiagnostic,
  audience: EngineAudience,
  nameOf?: MethodNameOf,
): string {
  const cause = rootCauseOf(diagnostic)
  if (cause) return causeText(cause, audience, nameOf)
  return codeText(diagnostic.code, diagnostic, nameOf)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readEngineFailure(value: unknown): EngineFailure | undefined {
  if (!isEngineErrorDetail(value)) return undefined
  return { ...value, message: value.message ?? value.code }
}

function readCause(value: unknown): CalculationCause | undefined {
  if (!isRecord(value)) return undefined
  if (value.kind === 'missing' && typeof value.name === 'string') {
    return { kind: 'missing', name: value.name }
  }
  const error =
    value.kind === 'engine' ? readEngineFailure(value.error) : undefined
  return error ? { kind: 'engine', error } : undefined
}

function readSeverity(value: unknown): MethodDiagnostic['severity'] {
  return value === 'info' || value === 'warning' ? value : 'error'
}

function readDetails(value: unknown): MethodDiagnostic['details'] {
  if (!isRecord(value)) return undefined
  const details: NonNullable<MethodDiagnostic['details']> = {}
  for (const [key, item] of Object.entries(value)) {
    if (
      item === null ||
      typeof item === 'string' ||
      typeof item === 'number' ||
      typeof item === 'boolean'
    ) {
      details[key] = item
    }
  }
  return details
}

export function readMethodDiagnostic(value: unknown): MethodDiagnostic | null {
  if (!isRecord(value) || !isMethodDiagnosticCode(value.code)) return null
  const cause = readCause(value.cause)
  const engine = readEngineFailure(value.engine)
  const details = readDetails(value.details)
  return {
    code: value.code,
    severity: readSeverity(value.severity),
    message: typeof value.message === 'string' ? value.message : value.code,
    ...(typeof value.path === 'string' ? { path: value.path } : {}),
    ...(details ? { details } : {}),
    ...(engine ? { engine } : {}),
    ...(cause ? { cause } : {}),
  }
}
