import {
  certificateInputSha256,
  isCertificateInput,
  type CertificateInput,
} from "@calibra-facil/certificate-data";

export function redatedCertificateInput(
  frozen: unknown,
  decidedAt: Date,
): { input: CertificateInput; sha256: string } | null {
  if (!isCertificateInput(frozen)) return null;
  const decided = decidedAt.toISOString();
  const traceability = frozen.job.traceability;
  const signature = frozen.signing?.electronicSignature;
  const input: CertificateInput = {
    ...frozen,
    ...(frozen.signing && signature
      ? {
          signing: {
            ...frozen.signing,
            electronicSignature: { ...signature, signedAt: decided },
          },
        }
      : {}),
    seal: { ...frozen.seal, evaluatedAt: decided },
    job: {
      ...frozen.job,
      approvedAt: decided,
      ...(traceability
        ? { traceability: { ...traceability, evaluatedAt: decided } }
        : {}),
    },
  };
  return { input, sha256: certificateInputSha256(input) };
}
