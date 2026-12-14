export interface EnvFile {
  readonly env: Record<string, string>;
  readonly problems: readonly string[];
}

export function parseEnvFile(contents: string): EnvFile {
  const env: Record<string, string> = {};
  const problems: string[] = [];

  contents.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) return;

    const match = line.match(
      /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/,
    );
    if (!match?.[1]) {
      problems.push(`line ${index + 1} is not KEY=VALUE`);
      return;
    }

    let value = (match[2] ?? "").trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    env[match[1]] = value;
  });

  return { env, problems };
}
