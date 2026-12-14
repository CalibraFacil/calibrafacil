export function setProcessEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

export function setProcessEnvDefault(name: string, value: string): void {
  process.env[name] ??= value;
}

export function rawEnv(): Readonly<Record<string, string | undefined>> {
  return process.env;
}
