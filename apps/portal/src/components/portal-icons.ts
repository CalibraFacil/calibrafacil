import {
  BellIcon,
  ChartColumnIcon,
  HouseIcon,
  PaletteIcon,
  PlusIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";
import {
  CalibrationCertificateIcon,
  CalibrationIntervalIcon,
  CalibrationRequestIcon,
  MeasuringInstrumentIcon,
  OutOfToleranceIcon,
  ServiceOrderIcon,
} from "@calibra-facil/ui/metrology-icons";

import type { PortalIconId } from "@/lib/route-registry";

export const PORTAL_ICONS = {
  add: PlusIcon,
  appearance: PaletteIcon,
  assets: MeasuringInstrumentIcon,
  calendar: CalibrationIntervalIcon,
  certificates: CalibrationCertificateIcon,
  home: HouseIcon,
  notifications: BellIcon,
  outOfTolerance: OutOfToleranceIcon,
  profile: UserIcon,
  reliability: ChartColumnIcon,
  requests: CalibrationRequestIcon,
  serviceOrders: ServiceOrderIcon,
} as const satisfies Record<PortalIconId, LucideIcon>;
