import {
  labTimeZone,
  setLabTimeZone,
} from "@calibra-facil/shared/calendar-date";

export function applyPortalLabTimeZone(
  accesses: ReadonlyArray<{ id: number; labTimeZone?: string | null }>,
  activeAccessId: number | null,
): string {
  const active = accesses.find((access) => access.id === activeAccessId);
  setLabTimeZone(active?.labTimeZone);
  return labTimeZone();
}
