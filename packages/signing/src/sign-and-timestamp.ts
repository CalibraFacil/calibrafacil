import { createHash } from "node:crypto";

import { signPdf } from "./signer.js";
import { addRfc3161Timestamp } from "./timestamp.js";
import type { TimestampConfig } from "./timestamp.js";
import { SigningError } from "./types.js";
import type { SigningOptions, SigningResult } from "./types.js";
import { errorMessage } from "@calibra-facil/shared/telemetry";

export interface SignAndTimestampOptions extends SigningOptions {
  timestamp?: TimestampConfig | null;
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function signAndTimestampPdf(
  pdf: Buffer,
  options: SignAndTimestampOptions,
): Promise<SigningResult> {
  const { timestamp, ...signOptions } = options;
  const signed = await signPdf(pdf, signOptions);

  if (!timestamp?.tsaUrl) {
    return signed;
  }

  let outcome;
  try {
    outcome = await addRfc3161Timestamp(signed.signedPdf, timestamp);
  } catch (error) {
    const detail = errorMessage(error);
    throw new SigningError(
      `Falha ao obter carimbo do tempo RFC 3161 da TSA configurada: ${detail}`,
      "TIMESTAMP_FAILED",
    );
  }

  if (!outcome.timestamped) {
    throw new SigningError(
      "TSA configurada mas nenhum carimbo do tempo foi embutido.",
      "TIMESTAMP_FAILED",
    );
  }

  return {
    signedPdf: outcome.pdf,
    metadata: {
      ...signed.metadata,
      pdfHash: sha256Hex(outcome.pdf),
      timestamped: true,
      timestampIcpBrasilConformant: outcome.icpBrasilConformant,
    },
  };
}
