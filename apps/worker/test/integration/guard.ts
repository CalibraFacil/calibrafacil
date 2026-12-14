const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", ""]);

export function assertEphemeralTestDb(rawUrl: string | undefined): string {
  if (!rawUrl) {
    throw new Error(
      "[int-guard] DATABASE_URL is not set for the integration tier — refusing to run.",
    );
  }

  let host: string;
  try {
    host = new URL(rawUrl).hostname;
  } catch {
    throw new Error(
      "[int-guard] DATABASE_URL is not a valid URL — refusing to run.",
    );
  }

  if (host.endsWith("neon.tech")) {
    throw new Error(
      `[int-guard] REFUSING to run the TRUNCATE-based integration suite against a Neon host (${host}). ` +
        "This tier wipes every table; it must only target the ephemeral Docker Postgres. " +
        "If Docker is broken, fix Docker — never point this suite at a real database.",
    );
  }

  const allowRemote = process.env.CF_INT_ALLOW_REMOTE_DB === "1";
  if (!LOCAL_HOSTS.has(host) && !allowRemote) {
    throw new Error(
      `[int-guard] REFUSING to run the integration suite against non-local host "${host}". ` +
        "Set CF_INT_ALLOW_REMOTE_DB=1 only for a disposable CI service-container Postgres.",
    );
  }

  return rawUrl;
}
