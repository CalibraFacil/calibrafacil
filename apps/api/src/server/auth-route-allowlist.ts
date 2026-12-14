export type AuthSurface = "lab" | "portal";

type AuthMethod = "GET" | "POST";

type AllowedAuthRoute = {
  method: AuthMethod;
  path: string;
};

const get = (path: string): AllowedAuthRoute => ({ method: "GET", path });
const post = (path: string): AllowedAuthRoute => ({ method: "POST", path });

const COMMON_ROUTES: readonly AllowedAuthRoute[] = [
  get("/get-session"),
  post("/get-session"),
  post("/sign-out"),
  get("/error"),
  post("/sign-in/magic-link"),
  get("/magic-link/verify"),
  get("/organization/list"),
  get("/organization/get-full-organization"),
  post("/organization/set-active"),
  post("/organization/accept-invitation"),
  post("/update-user"),
];

const LAB_ROUTES: readonly AllowedAuthRoute[] = [
  ...COMMON_ROUTES,
  post("/email-otp/send-verification-otp"),
  post("/sign-in/email-otp"),
  get("/passkey/generate-authenticate-options"),
  post("/passkey/verify-authentication"),
  get("/passkey/generate-register-options"),
  post("/passkey/verify-registration"),
  get("/passkey/list-user-passkeys"),
  post("/passkey/update-passkey"),
  post("/passkey/delete-passkey"),
  post("/organization/update"),
  post("/organization/invite-member"),
  post("/organization/cancel-invitation"),
  post("/organization/reject-invitation"),
  post("/organization/remove-member"),
  get("/organization/list-members"),
  get("/organization/list-invitations"),
  get("/list-sessions"),
  post("/revoke-other-sessions"),
  post("/revoke-sessions"),
  get("/sso/callback/:providerId"),
];

const PORTAL_ROUTES: readonly AllowedAuthRoute[] = [...COMMON_ROUTES];

const ALLOWED_ROUTES: Record<AuthSurface, readonly AllowedAuthRoute[]> = {
  lab: LAB_ROUTES,
  portal: PORTAL_ROUTES,
};

const PROVIDER_SEGMENT = /^(?!\.+$)[A-Za-z0-9._~-]+$/;

function pathMatches(pattern: string, path: string): boolean {
  if (!pattern.includes(":")) return pattern === path;

  const patternSegments = pattern.split("/");
  const pathSegments = path.split("/");
  if (patternSegments.length !== pathSegments.length) return false;

  return patternSegments.every((segment, index) => {
    const actual = pathSegments[index] ?? "";
    return segment.startsWith(":")
      ? PROVIDER_SEGMENT.test(actual)
      : segment === actual;
  });
}

export function isAllowedAuthRoute(
  surface: AuthSurface,
  method: string,
  subPath: string,
): boolean {
  return ALLOWED_ROUTES[surface].some(
    (route) => route.method === method && pathMatches(route.path, subPath),
  );
}

export function listAllowedAuthRoutes(surface: AuthSurface) {
  return ALLOWED_ROUTES[surface].map(
    (route) => `${route.method} ${route.path}`,
  );
}
