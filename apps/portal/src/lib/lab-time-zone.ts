import {
  labTimeZone,
  setLabTimeZone,
} from "@calibra-facil/shared/calendar-date";

export function applyPortalLabTimeZone(
  organizations: ReadonlyArray<{ id: string; labTimeZone?: string | null }>,
  activeOrganizationId: string | null,
): string {
  const active = organizations.find(
    (organization) => organization.id === activeOrganizationId,
  );
  setLabTimeZone(active?.labTimeZone);
  return labTimeZone();
}
