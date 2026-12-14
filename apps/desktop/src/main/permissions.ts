import { isTrustedUrl, type TrustedOrigins } from "./trusted-origins";

export const allowedPermissions: ReadonlySet<string> = new Set([
  "clipboard-sanitized-write",
]);

export function isPermissionAllowed(
  permission: string,
  requestingUrl: unknown,
  trusted: TrustedOrigins,
): boolean {
  return (
    allowedPermissions.has(permission) && isTrustedUrl(requestingUrl, trusted)
  );
}

type RequestDetails = { requestingUrl?: string };

export type PermissionSession = {
  setPermissionRequestHandler(
    handler:
      | ((
          webContents: unknown,
          permission: string,
          callback: (permissionGranted: boolean) => void,
          details: RequestDetails,
        ) => void)
      | null,
  ): void;
  setPermissionCheckHandler(
    handler:
      | ((
          webContents: unknown,
          permission: string,
          requestingOrigin: string,
          details: RequestDetails,
        ) => boolean)
      | null,
  ): void;
  setDevicePermissionHandler(
    handler: ((details: unknown) => boolean) | null,
  ): void;
};

export function installPermissionPolicy(
  session: PermissionSession,
  trustedOrigins: () => TrustedOrigins,
) {
  session.setPermissionRequestHandler(
    (_webContents, permission, callback, details) => {
      callback(
        isPermissionAllowed(
          permission,
          details.requestingUrl,
          trustedOrigins(),
        ),
      );
    },
  );

  session.setPermissionCheckHandler(
    (_webContents, permission, requestingOrigin, details) =>
      isPermissionAllowed(
        permission,
        details.requestingUrl ?? requestingOrigin,
        trustedOrigins(),
      ),
  );

  session.setDevicePermissionHandler(() => false);
}
