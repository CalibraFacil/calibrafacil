import type { IconSvgElement } from '@hugeicons/react'
import {
  AnalyticalBalanceIcon,
  ClimaticChamberIcon,
  DialIndicatorIcon,
  GaugeBlockIcon,
  LoadCellIcon,
  MassStandardIcon,
  MeasuringInstrumentIcon,
  MeasuringTapeIcon,
  MicrometerIcon,
  MultimeterIcon,
  PressureGaugeIcon,
  TachometerIcon,
  ThermoHygrometerIcon,
  TorqueWrenchIcon,
  VernierCaliperIcon,
  VolumetricFlaskIcon,
  WeighingScaleIcon,
} from '@calibra-facil/ui/metrology-icons'

/**
 * Instrument family → metrology icon, keyed by (a fragment of) the
 * `asset_type` slug. Slugs are the pt-BR slugified type names
 * (`balanca-digital`, `termometro-liquido-vidro`…) and laboratories can add
 * their own, so the lookup is by fragment, first match wins, and anything
 * unknown falls back to `MeasuringInstrumentIcon`.
 *
 * Shared by the asset list/detail/empty states and by any page of the lab app
 * (`apps/web`) that shows an instrument next to its type (service orders,
 * calibrations). The portal cannot import it (it has no `apps/web` access and
 * keeps its own type icons); a change here does not reach it.
 */
const FAMILY_ICONS: ReadonlyArray<readonly [string, IconSvgElement]> = [
  ['analitica', AnalyticalBalanceIcon],
  ['balanca', WeighingScaleIcon],
  ['peso', MassStandardIcon],
  ['manometro', PressureGaugeIcon],
  ['pressao', PressureGaugeIcon],
  ['termohigrometro', ThermoHygrometerIcon],
  ['termometro', ThermoHygrometerIcon],
  ['higrometro', ThermoHygrometerIcon],
  ['paquimetro', VernierCaliperIcon],
  ['micrometro', MicrometerIcon],
  ['relogio-comparador', DialIndicatorIcon],
  ['comparador', DialIndicatorIcon],
  ['bloco-padrao', GaugeBlockIcon],
  ['torquimetro', TorqueWrenchIcon],
  ['torque', TorqueWrenchIcon],
  ['dinamometro', LoadCellIcon],
  ['celula-de-carga', LoadCellIcon],
  ['celula', LoadCellIcon],
  ['multimetro', MultimeterIcon],
  ['tacometro', TachometerIcon],
  ['vidraria', VolumetricFlaskIcon],
  ['pipeta', VolumetricFlaskIcon],
  ['balao', VolumetricFlaskIcon],
  ['trena', MeasuringTapeIcon],
  ['camara', ClimaticChamberIcon],
  ['estufa', ClimaticChamberIcon],
]

function normalizeSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
}

/**
 * The icon for an instrument family. Pass the type slug (preferred) or, when a
 * payload only carries the type name, the name: both are normalised the same
 * way (accents, case and separators ignored).
 */
export function assetFamilyIcon(
  slugOrName: string | null | undefined,
): IconSvgElement {
  if (!slugOrName) return MeasuringInstrumentIcon
  const normalized = normalizeSlug(slugOrName)
  for (const [fragment, icon] of FAMILY_ICONS) {
    if (normalized.includes(fragment)) return icon
  }
  return MeasuringInstrumentIcon
}
