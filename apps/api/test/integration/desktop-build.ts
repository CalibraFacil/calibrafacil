import {
  SYNC_DESKTOP_VERSION_FLOOR,
  SYNC_PROTOCOL_VERSION,
} from "@calibra-facil/contracts";

export const CURRENT_DESKTOP_BUILD = {
  protocolVersion: SYNC_PROTOCOL_VERSION,
  desktopVersion: SYNC_DESKTOP_VERSION_FLOOR,
} as const;
