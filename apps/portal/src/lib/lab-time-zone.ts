import {
  labTimeZone,
  setLabTimeZone,
} from "@calibra-facil/shared/calendar-date";

/**
 * Makes the time zone of the laboratory behind the active client organization
 * the one every formatter and "today" helper of the portal uses
 * (`@calibra-facil/shared`). Until the organization is known, and for one
 * without a zone, the default (America/Sao_Paulo) stays. Returns the zone in
 * force, which the layout keys its pages on.
 */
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
