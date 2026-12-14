import { rawEnv } from "@calibra-facil/config";

export function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function getRequiredEnv(name: string): string {
  const value = readEnv(name);
  if (!value) {
    throw new Error(`${name} environment variable is required`);
  }
  return value;
}

export function readEnvList(name: string): string[] {
  return (readEnv(name) ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function environmentFingerprint(): string {
  return JSON.stringify(
    Object.entries(rawEnv()).sort(([left], [right]) =>
      left.localeCompare(right),
    ),
  );
}
