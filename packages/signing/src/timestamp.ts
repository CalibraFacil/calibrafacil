import { timestampPdf } from "pdf-rfc3161";

export interface TimestampConfig {
  tsaUrl: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  icpBrasilConformant?: boolean;
  reason?: string;
  location?: string;
}

export interface TimestampOutcome {
  pdf: Uint8Array;
  timestamped: boolean;
  icpBrasilConformant: boolean;
}

export async function addRfc3161Timestamp(
  pdf: Uint8Array,
  config?: TimestampConfig | null,
): Promise<TimestampOutcome> {
  if (!config?.tsaUrl) {
    return { pdf, timestamped: false, icpBrasilConformant: false };
  }

  const result = await timestampPdf({
    pdf,
    tsa: {
      url: config.tsaUrl,
      ...(config.headers ? { headers: config.headers } : {}),
      ...(config.timeoutMs !== undefined ? { timeout: config.timeoutMs } : {}),
    },
    reason: config.reason,
    location: config.location,
  });

  return {
    pdf: result.pdf,
    timestamped: true,
    icpBrasilConformant: config.icpBrasilConformant ?? false,
  };
}
