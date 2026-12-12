import type { LucideIcon } from 'lucide-react'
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
 * unknown falls back to `MeasuringInstrumentIcon` (`instrumento`). Key order
 * is the match order.
 *
 * Shared by the asset list/detail/empty states and by any page of the lab app
 * (`apps/web`) that shows an instrument next to its type (service orders,
 * calibrations). The portal cannot import it (it has no `apps/web` access and
 * keeps its own type icons); a change here does not reach it.
 */
export const ASSET_FAMILY_ICONS = {
  analitica: AnalyticalBalanceIcon,
  balanca: WeighingScaleIcon,
  peso: MassStandardIcon,
  manometro: PressureGaugeIcon,
  pressao: PressureGaugeIcon,
  termohigrometro: ThermoHygrometerIcon,
  termometro: ThermoHygrometerIcon,
  higrometro: ThermoHygrometerIcon,
  paquimetro: VernierCaliperIcon,
  micrometro: MicrometerIcon,
  'relogio-comparador': DialIndicatorIcon,
  comparador: DialIndicatorIcon,
  'bloco-padrao': GaugeBlockIcon,
  torquimetro: TorqueWrenchIcon,
  torque: TorqueWrenchIcon,
  dinamometro: LoadCellIcon,
  'celula-de-carga': LoadCellIcon,
  celula: LoadCellIcon,
  multimetro: MultimeterIcon,
  tacometro: TachometerIcon,
  vidraria: VolumetricFlaskIcon,
  pipeta: VolumetricFlaskIcon,
  balao: VolumetricFlaskIcon,
  trena: MeasuringTapeIcon,
  camara: ClimaticChamberIcon,
  estufa: ClimaticChamberIcon,
  instrumento: MeasuringInstrumentIcon,
} satisfies Record<string, LucideIcon>

/** An instrument family: the slug fragment that picked its icon. */
export type AssetFamily = keyof typeof ASSET_FAMILY_ICONS

function isAssetFamily(value: string): value is AssetFamily {
  return Object.hasOwn(ASSET_FAMILY_ICONS, value)
}

function normalizeSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
}

/**
 * The instrument family of a type slug (preferred) or, when a payload only
 * carries the type name, of the name: both are normalised the same way
 * (accents, case and separators ignored). In render, take the icon from
 * `ASSET_FAMILY_ICONS[assetFamily(...)]`: a lookup in the static map, so the
 * component stays the same across renders.
 */
export function assetFamily(
  slugOrName: string | null | undefined,
): AssetFamily {
  if (!slugOrName) return 'instrumento'
  const normalized = normalizeSlug(slugOrName)
  for (const fragment of Object.keys(ASSET_FAMILY_ICONS)) {
    if (isAssetFamily(fragment) && normalized.includes(fragment))
      return fragment
  }
  return 'instrumento'
}

/** The icon for an instrument family, as data (an `icon` prop, a map). */
export function assetFamilyIcon(
  slugOrName: string | null | undefined,
): LucideIcon {
  return ASSET_FAMILY_ICONS[assetFamily(slugOrName)]
}
