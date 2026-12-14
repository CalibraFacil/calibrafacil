interface ImportMetaEnv {
  readonly VITE_DESKTOP_AUTH_API_URL?: string;
  readonly VITE_DESKTOP_AUTH_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
