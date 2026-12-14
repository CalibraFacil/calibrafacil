export const LAB_HANDOFF_ORGANIZATION_PARAM = "organization";

export function labHandoffUrl(
  webAppUrl: string,
  organizationId: string,
): string {
  const url = new URL("/dashboard", webAppUrl);
  url.searchParams.set(LAB_HANDOFF_ORGANIZATION_PARAM, organizationId);
  return url.toString();
}

export function readLabHandoffOrganizationId(
  searchStr: string | undefined,
): string | null {
  if (!searchStr) return null;
  const value = new URLSearchParams(searchStr).get(
    LAB_HANDOFF_ORGANIZATION_PARAM,
  );
  return value?.trim() ? value : null;
}
