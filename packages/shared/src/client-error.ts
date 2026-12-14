export type ClientErrorContext = {
  app: "web" | "portal";
  route: string;
  componentStack?: string | null;
};

export function reportClientError(
  error: unknown,
  { app, route, componentStack }: ClientErrorContext,
): void {
  try {
    const failure = error instanceof Error ? error : new Error(String(error));
    console.error(
      JSON.stringify({
        message: failure.message,
        name: failure.name,
        stack: failure.stack ?? null,
        route,
        componentStack: componentStack ?? null,
        app,
        timestamp: new Date().toISOString(),
      }),
    );
  } catch {}
}
