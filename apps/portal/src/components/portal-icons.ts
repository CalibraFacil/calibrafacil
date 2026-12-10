import {
  Add01Icon,
  Analytics01Icon,
  Home01Icon,
  Notification01Icon,
  PaintBoardIcon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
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
  add: Add01Icon,
  appearance: PaintBoardIcon,
  assets: MeasuringInstrumentIcon,
  // The calendar lists the due dates, so it carries the interval glyph.
  calendar: CalibrationIntervalIcon,
  certificates: CalibrationCertificateIcon,
  home: Home01Icon,
  notifications: Notification01Icon,
  // Names the page, not a state: a warning sign that never clears would cry
  // wolf. The alarm belongs to the notices and to a nav badge once the
  // overview counts them.
  outOfTolerance: OutOfToleranceIcon,
  profile: UserIcon,
  reliability: Analytics01Icon,
  requests: CalibrationRequestIcon,
  serviceOrders: ServiceOrderIcon,
} as const satisfies Record<PortalIconId, IconSvgElement>;
