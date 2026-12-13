import { i18n } from '@lingui/core'
import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import type { ReferenceStandardKind } from '@calibra-facil/schemas'

/** A kind as the form and the page read it: the text already translated. */
export type MetrologyKindDefinition = {
  kind: ReferenceStandardKind
  label: string
  typeLabel: string
  mode: 'scalar' | 'mass' | 'channels'
  description: string
  channels: Array<{
    key: string
    label: string
    quantity: string
    unit: string
  }>
}

/** The kinds as declared: text is a `msg` descriptor, translated by `resolve`. */
type MetrologyKindSource = {
  kind: ReferenceStandardKind
  label: MessageDescriptor
  typeLabel: MessageDescriptor
  mode: 'scalar' | 'mass' | 'channels'
  description: MessageDescriptor
  channels: Array<{
    key: string
    label: MessageDescriptor
    quantity: string
    unit: string
  }>
}

export const METROLOGY_KIND_DEFINITIONS: MetrologyKindSource[] = [
  {
    kind: 'mass_single',
    label: msg`Peso individual`,
    typeLabel: msg`Peso`,
    mode: 'mass',
    description: msg`Um peso ou massa padrão com um valor certificado.`,
    channels: [],
  },
  {
    kind: 'mass_set',
    label: msg`Conjunto de pesos`,
    typeLabel: msg`Conjunto de pesos`,
    mode: 'mass',
    description: msg`Jogo de pesos com múltiplos valores e perfis de composição.`,
    channels: [],
  },
  {
    kind: 'thermohygrometer',
    label: msg`Temperatura e Umidade`,
    typeLabel: msg`Termohigrômetro`,
    mode: 'channels',
    description: msg`Padrão ambiental com canais de temperatura e umidade.`,
    channels: [
      {
        key: 'temperature',
        label: msg`Temperatura`,
        quantity: 'temperature',
        unit: '°C',
      },
      {
        key: 'humidity',
        label: msg`Umidade`,
        quantity: 'humidity',
        unit: '%RH',
      },
    ],
  },
  {
    kind: 'thermometer',
    label: msg`Temperatura`,
    typeLabel: msg`Termômetro`,
    mode: 'channels',
    description: msg`Padrão com canal de temperatura.`,
    channels: [
      {
        key: 'temperature',
        label: msg`Temperatura`,
        quantity: 'temperature',
        unit: '°C',
      },
    ],
  },
  {
    kind: 'hygrometer',
    label: msg`Umidade`,
    typeLabel: msg`Higrômetro`,
    mode: 'channels',
    description: msg`Padrão com canal de umidade relativa.`,
    channels: [
      {
        key: 'humidity',
        label: msg`Umidade`,
        quantity: 'humidity',
        unit: '%RH',
      },
    ],
  },
  {
    kind: 'barometer',
    label: msg`Pressão`,
    typeLabel: msg`Barômetro`,
    mode: 'channels',
    description: msg`Padrão com canal de pressão atmosférica.`,
    channels: [
      {
        key: 'pressure',
        label: msg`Pressão`,
        quantity: 'pressure',
        unit: 'hPa',
      },
    ],
  },
  {
    kind: 'manometer',
    label: msg`Pressão manométrica`,
    typeLabel: msg`Manômetro`,
    mode: 'channels',
    description: msg`Padrão com canal de pressão manométrica.`,
    channels: [
      {
        key: 'pressure',
        label: msg`Pressão`,
        quantity: 'pressure',
        unit: 'bar',
      },
    ],
  },
  {
    kind: 'dimensional',
    label: msg`Dimensional`,
    typeLabel: msg`Dimensional`,
    mode: 'channels',
    description: msg`Blocos, paquímetros, micrômetros e outros padrões dimensionais.`,
    channels: [
      {
        key: 'length',
        label: msg`Comprimento`,
        quantity: 'length',
        unit: 'mm',
      },
    ],
  },
  {
    kind: 'electrical',
    label: msg`Elétrico`,
    typeLabel: msg`Elétrico`,
    mode: 'channels',
    description: msg`Grandezas elétricas como tensão, corrente e resistência.`,
    channels: [
      {
        key: 'electrical',
        label: msg`Grandeza elétrica`,
        quantity: 'electrical',
        unit: 'V',
      },
    ],
  },
  {
    kind: 'time_frequency',
    label: msg`Tempo/Frequência`,
    typeLabel: msg`Tempo e frequência`,
    mode: 'channels',
    description: msg`Cronômetros, temporizadores e frequência.`,
    channels: [
      {
        key: 'time',
        label: msg`Tempo`,
        quantity: 'time',
        unit: 's',
      },
    ],
  },
  {
    kind: 'volume',
    label: msg`Volume`,
    typeLabel: msg`Volume`,
    mode: 'channels',
    description: msg`Padrões volumétricos e vidrarias.`,
    channels: [
      {
        key: 'volume',
        label: msg`Volume`,
        quantity: 'volume',
        unit: 'mL',
      },
    ],
  },
  {
    kind: 'force_torque',
    label: msg`Força/Torque`,
    typeLabel: msg`Força e torque`,
    mode: 'channels',
    description: msg`Células de carga, dinamômetros e torquímetros.`,
    channels: [
      {
        key: 'force',
        label: msg`Força`,
        quantity: 'force',
        unit: 'N',
      },
    ],
  },
  {
    kind: 'rpm',
    label: msg`Rotação`,
    typeLabel: msg`Rotação`,
    mode: 'channels',
    description: msg`Tacômetros e padrões de rotação.`,
    channels: [
      {
        key: 'rotation',
        label: msg`Rotação`,
        quantity: 'rotation',
        unit: 'rpm',
      },
    ],
  },
  {
    kind: 'generic_scalar',
    label: msg`Genérico: valor único`,
    typeLabel: msg`Padrão genérico`,
    mode: 'scalar',
    description: msg`Padrão com um único valor de referência.`,
    channels: [],
  },
  {
    kind: 'generic_multi_channel',
    label: msg`Genérico: múltiplos canais`,
    typeLabel: msg`Padrão multicanal`,
    mode: 'channels',
    description: msg`Padrão com canais configurados manualmente.`,
    channels: [
      {
        key: 'channel_1',
        label: msg`Canal 1`,
        quantity: 'generic',
        unit: '',
      },
    ],
  },
]

function resolveKind(source: MetrologyKindSource): MetrologyKindDefinition {
  return {
    kind: source.kind,
    label: i18n._(source.label),
    typeLabel: i18n._(source.typeLabel),
    mode: source.mode,
    description: i18n._(source.description),
    channels: source.channels.map((channel) => ({
      ...channel,
      label: i18n._(channel.label),
    })),
  }
}

/** Every kind, translated into the active language (call at render). */
export function metrologyKindDefinitions(): MetrologyKindDefinition[] {
  return METROLOGY_KIND_DEFINITIONS.map(resolveKind)
}

const GENERIC_SCALAR_SOURCE = METROLOGY_KIND_DEFINITIONS.find(
  (definition) => definition.kind === 'generic_scalar',
)

export function metrologyKindDefinition(
  kind: ReferenceStandardKind,
): MetrologyKindDefinition {
  const source =
    METROLOGY_KIND_DEFINITIONS.find((definition) => definition.kind === kind) ??
    GENERIC_SCALAR_SOURCE
  if (!source) throw new Error('generic_scalar kind is not defined')
  return resolveKind(source)
}
