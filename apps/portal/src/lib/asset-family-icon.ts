import type { IconSvgElement } from "@hugeicons/react";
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
} from "@calibra-facil/ui/metrology-icons";

/**
 * Instrument family → metrology icon, keyed by a fragment of the asset type
 * slug or name (first match wins; unknown types get the generic instrument).
 * The portal's copy of the lab app's `shared/asset-family-icon.ts`, which the
 * portal cannot import: keep the two lists in step.
 */
const FAMILY_ICONS: ReadonlyArray<readonly [string, IconSvgElement]> = [
  ["analitica", AnalyticalBalanceIcon],
  ["balanca", WeighingScaleIcon],
  ["peso", MassStandardIcon],
  ["manometro", PressureGaugeIcon],
  ["pressao", PressureGaugeIcon],
  ["termohigrometro", ThermoHygrometerIcon],
  ["termometro", ThermoHygrometerIcon],
  ["higrometro", ThermoHygrometerIcon],
  ["paquimetro", VernierCaliperIcon],
  ["micrometro", MicrometerIcon],
  ["relogio-comparador", DialIndicatorIcon],
  ["comparador", DialIndicatorIcon],
  ["bloco-padrao", GaugeBlockIcon],
  ["torquimetro", TorqueWrenchIcon],
  ["torque", TorqueWrenchIcon],
  ["dinamometro", LoadCellIcon],
  ["celula-de-carga", LoadCellIcon],
  ["celula", LoadCellIcon],
  ["multimetro", MultimeterIcon],
  ["tacometro", TachometerIcon],
  ["vidraria", VolumetricFlaskIcon],
  ["pipeta", VolumetricFlaskIcon],
  ["balao", VolumetricFlaskIcon],
  ["trena", MeasuringTapeIcon],
  ["camara", ClimaticChamberIcon],
  ["estufa", ClimaticChamberIcon],
];

function normalizeSlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-");
}

/** The icon of an instrument family, from its type slug or name. */
export function assetFamilyIcon(
  slugOrName: string | null | undefined,
): IconSvgElement {
  if (!slugOrName) return MeasuringInstrumentIcon;
  const slug = normalizeSlug(slugOrName);
  return (
    FAMILY_ICONS.find(([fragment]) => slug.includes(fragment))?.[1] ??
    MeasuringInstrumentIcon
  );
}
