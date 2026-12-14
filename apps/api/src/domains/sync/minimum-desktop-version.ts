import { readSyncConfig } from "@calibra-facil/config";
import {
  buildSyncUpdateRequiredResponse,
  effectiveMinimumDesktopVersion,
} from "@calibra-facil/contracts";

export function minimumDesktopVersion(): string {
  return effectiveMinimumDesktopVersion(readSyncConfig().minDesktopVersion);
}

export function updateRequiredBody(desktopVersion: string | null) {
  return buildSyncUpdateRequiredResponse({
    minimumVersion: minimumDesktopVersion(),
    desktopVersion,
  });
}
