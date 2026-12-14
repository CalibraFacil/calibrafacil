export function buildCertificateAmendedLinks(params: {
  portalBaseUrl: string;
  supersededJobIdentifier: string;
}): { actionUrl: string; portalUrl: string } {
  const path = `/certificates/${encodeURIComponent(
    params.supersededJobIdentifier,
  )}`;
  return {
    actionUrl: `/portal${path}`,
    portalUrl: `${params.portalBaseUrl}${path}`,
  };
}
