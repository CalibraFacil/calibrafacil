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

/** The glyph of each icon id of the route registry (which stays free of component imports). */
export const PORTAL_ICONS = {
  add: PlusIcon,
  appearance: PaletteIcon,
  assets: MeasuringInstrumentIcon,
  // The calendar lists the due dates, so it carries the interval glyph.
  calendar: CalibrationIntervalIcon,
  certificates: CalibrationCertificateIcon,
  home: HouseIcon,
  notifications: BellIcon,
  // Names the page, not a state: a warning sign that never clears would cry
  // wolf. The alarm belongs to the notices and to a nav badge once the
  // overview counts them.
  outOfTolerance: OutOfToleranceIcon,
  profile: UserIcon,
  reliability: ChartColumnIcon,
  requests: CalibrationRequestIcon,
  serviceOrders: ServiceOrderIcon,
} as const satisfies Record<PortalIconId, LucideIcon>;
