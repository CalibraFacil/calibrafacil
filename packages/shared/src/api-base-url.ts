export function resolveApiBaseUrl({
  configuredUrl,
  fallbackUrl,
}: {
  configuredUrl: string | undefined;
  fallbackUrl: string;
}): string {
  if (configuredUrl) return configuredUrl;
  const location: unknown = Reflect.get(globalThis, "location");
  const origin: unknown =
    typeof location === "object" && location !== null
      ? Reflect.get(location, "origin")
      : undefined;
  return typeof origin === "string" ? origin : fallbackUrl;
}
