import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

const ENUM_LABELS: Readonly<Record<string, MessageDescriptor>> = {
  text: msg`Texto`,
  number: msg`Número`,
  select: msg`Lista de opções`,
  table: msg`Tabela de pontos`,
  paragraphs: msg`Parágrafos`,
  bullets: msg`Lista`,
  definition_list: msg`Definições`,
  error: msg`Bloqueia a calibração`,
  warning: msg`Só avisa`,
  normal: msg`Normal`,
  rectangular: msg`Retangular`,
  triangular: msg`Triangular`,
  'u-shaped': msg`Em U`,
  data_field: msg`Campo do método`,
  table_column: msg`Coluna de uma tabela`,
  table_statistic: msg`Estatística de uma coluna`,
  environment: msg`Condição ambiental`,
  standard: msg`Valor do padrão`,
  standard_channel: msg`Canal do padrão`,
  mean: msg`Média`,
  sample_stddev: msg`Desvio-padrão amostral`,
  count: msg`Número de leituras`,
  min: msg`Mínimo`,
  max: msg`Máximo`,
  temperature: msg`Temperatura`,
  humidity: msg`Umidade relativa`,
  pressure: msg`Pressão`,
  value: msg`Valor`,
  correction: msg`Correção`,
  uncertainty: msg`Incerteza`,
  coverageFactor: msg`Fator de abrangência (k)`,
  drift: msg`Deriva`,
}

export function enumLabel(value: string): string {
  const label = Object.hasOwn(ENUM_LABELS, value)
    ? ENUM_LABELS[value]
    : undefined
  return label ? i18n._(label) : value
}
