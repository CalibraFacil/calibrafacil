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

export function assetFamilyIcon(
  slugOrName: string | null | undefined,
): LucideIcon {
  return ASSET_FAMILY_ICONS[assetFamily(slugOrName)]
}
