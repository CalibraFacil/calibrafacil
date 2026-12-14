export const DEFAULT_POSTGRES_PORT = "5442";
export const DEFAULT_S3_PORT = "7070";

function portOf(value) {
  if (!value) return undefined;
  try {
    const { port } = new URL(value);
    return port || undefined;
  } catch {
    return undefined;
  }
}

/**
 * @param {{ ownerUrl?: string, r2Endpoint?: string, environment?: Record<string, string | undefined> }} input
 * @returns {{ CALIBRA_POSTGRES_PORT: string, CALIBRA_S3_PORT: string }}
 */
export function composePorts({ ownerUrl, r2Endpoint, environment = {} }) {
  return {
    CALIBRA_POSTGRES_PORT:
      environment.CALIBRA_POSTGRES_PORT ||
      portOf(ownerUrl) ||
      DEFAULT_POSTGRES_PORT,
    CALIBRA_S3_PORT:
      environment.CALIBRA_S3_PORT || portOf(r2Endpoint) || DEFAULT_S3_PORT,
  };
}
