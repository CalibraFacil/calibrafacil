import type { readDesktopConfig } from "@calibra-facil/config";

type DesktopConfig = ReturnType<typeof readDesktopConfig>;

const developmentRendererUrl = "http://localhost:5173";

const developmentApiOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

export type DesktopEnvironmentInput = {
  config: DesktopConfig;
  isPackaged: boolean;
  buildCloudApiUrl: string | undefined;
  buildCloudWebOrigin: string | undefined;
};

export function createDesktopEnvironment(input: DesktopEnvironmentInput) {
  const { config, isPackaged } = input;
  const defaultCloudApiUrl = input.buildCloudApiUrl || "http://localhost:3000";
  const defaultCloudWebOrigin =
    input.buildCloudWebOrigin || developmentRendererUrl;
  const packagedRendererUrl = "app://calibra-facil/";

  const cloudApiUrl = config.authApiUrl ?? defaultCloudApiUrl;
  const rendererUrl = isPackaged
    ? packagedRendererUrl
    : (config.rendererUrl ?? developmentRendererUrl);

  return {
    isPackaged,
    defaultCloudApiUrl,
    cloudApiUrl,
    rendererUrl,
    configuredRendererUrl: config.rendererUrl,
    skipLocalServer: config.skipLocalServer,
    smokeDownloadedUpdateVersion: config.smokeDownloadedUpdateVersion,

    allowedCloudApiOrigins(): Set<string> {
      const origins = [
        safeUrlOrigin(defaultCloudApiUrl),
        ...developmentApiOrigins,
        config.authApiUrl ? safeUrlOrigin(config.authApiUrl) : null,
      ];
      return new Set(origins.filter((origin) => origin !== null));
    },

    cloudAuthOrigin(url: URL): string {
      const configured = config.authOrigin
        ? safeUrlOrigin(config.authOrigin)
        : null;
      if (configured) return configured;

      if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
        return safeUrlOrigin(rendererUrl) ?? developmentRendererUrl;
      }

      return defaultCloudWebOrigin;
    },
  };
}

export type DesktopEnvironment = ReturnType<typeof createDesktopEnvironment>;

function safeUrlOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}
