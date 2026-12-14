import { readOriginsConfig } from "@calibra-facil/config";

export function configuredAppUrl(): string | undefined {
  const { appUrl, webUrl, appBaseUrl } = readOriginsConfig();
  return (appUrl ?? webUrl) ? appBaseUrl : undefined;
}

export function resolveWebBaseUrl(isProduction: boolean): string {
  const configured = configuredAppUrl();
  if (configured) return configured;
  if (isProduction) {
    throw new Error("APP_URL environment variable is required");
  }
  return readOriginsConfig().appBaseUrl;
}

export function organizationInvitationLink(
  invitationId: string,
  isProduction: boolean,
): string {
  return `${resolveWebBaseUrl(isProduction)}/accept-invitation/${invitationId}`;
}
