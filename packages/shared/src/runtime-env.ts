export const RUNTIME_ENV_GLOBAL = "calibraRuntimeEnv";

export const RUNTIME_ENV_PREFIX = "VITE_";

export function runtimeEnv(
  name: string,
  buildTimeValue: string | undefined,
): string | undefined {
  const host: unknown = Reflect.get(globalThis, "window");
  const served: unknown =
    typeof host === "object" && host !== null
      ? Reflect.get(host, RUNTIME_ENV_GLOBAL)
      : undefined;
  const value: unknown =
    typeof served === "object" && served !== null
      ? Reflect.get(served, name)
      : undefined;

  return typeof value === "string" && value.trim() ? value : buildTimeValue;
}
