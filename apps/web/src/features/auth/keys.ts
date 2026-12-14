export const authKeys = {
  instanceSsoProvider: () => ['sso-instance-provider'] as const,
  labSetup: (token: string | undefined) => ['lab-setup', token] as const,
  magicLinkPreview: (token: string | undefined) =>
    ['magic-link-preview', token] as const,
}
