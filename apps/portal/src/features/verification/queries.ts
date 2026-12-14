import { t } from "@lingui/core/macro";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import {
  signatureVerificationResponseSchema,
  verificationDownloadResponseSchema,
  verificationMatchResponseSchema,
  verificationResponseSchema,
  type SignatureVerdictResponse,
  type SignatureVerificationResponse,
  type VerificationMatchResponse,
  type VerificationResponse,
} from "@calibra-facil/contracts/portal-client";

import { fetchPortalResponse, readPortalJsonResult } from "@/lib/api-fetch";
import { portalPublicKeys } from "@/lib/portal-keys";

export type VerificationData = VerificationResponse;

class CertificateNotFoundError extends Error {
  constructor() {
    super(t`Certificado não encontrado ou inválido.`);
    this.name = "CertificateNotFoundError";
  }
}

export function isCertificateNotFound(error: unknown): boolean {
  return error instanceof CertificateNotFoundError;
}

const explicitlyInvalidSchema = z.object({ valid: z.literal(false) });

async function fetchVerification(token: string): Promise<VerificationData> {
  const response = await fetchPortalResponse(`/api/verify/${token}`, {
    credentials: "omit",
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 400) {
      throw new CertificateNotFoundError();
    }
    throw new Error(t`Erro ao verificar certificado.`);
  }

  const parsed = await readPortalJsonResult(
    response.clone(),
    verificationResponseSchema,
  );
  if (!parsed.success) {
    const explicit = await readPortalJsonResult(
      response,
      explicitlyInvalidSchema,
    );
    if (explicit.success) throw new CertificateNotFoundError();
    throw new Error(t`Resposta de verificação inesperada.`);
  }

  return parsed.data;
}

export function useVerification(token: string) {
  return useQuery({
    queryKey: portalPublicKeys.verification(token),
    queryFn: () => fetchVerification(token),
    retry: false,
  });
}

type SignatureVerdict = SignatureVerdictResponse;
export type SignatureVerdictOverall = SignatureVerdict["overall"];
export type SignatureVerification = SignatureVerificationResponse;

async function fetchSignatureVerification(
  token: string,
): Promise<SignatureVerification> {
  const response = await fetchPortalResponse(`/api/verify/${token}/signature`, {
    credentials: "omit",
  });
  if (!response.ok) {
    throw new Error(t`Erro ao verificar a assinatura.`);
  }
  const parsed = await readPortalJsonResult(
    response,
    signatureVerificationResponseSchema,
  );
  if (!parsed.success) {
    throw new Error(t`Resposta de verificação inválida.`);
  }
  return parsed.data;
}

export function useSignatureVerdict(token: string, enabled: boolean) {
  return useQuery({
    queryKey: portalPublicKeys.verificationSignature(token),
    queryFn: () => fetchSignatureVerification(token),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export type CertificateMatchResult = VerificationMatchResponse;

export async function matchCertificateUpload(
  token: string,
  file: File,
): Promise<CertificateMatchResult> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetchPortalResponse(`/api/verify/${token}/match`, {
    credentials: "omit",
    init: { method: "POST", body },
  });
  if (!response.ok) {
    throw new Error(t`Não foi possível conferir o arquivo.`);
  }
  const parsed = await readPortalJsonResult(
    response,
    verificationMatchResponseSchema,
  );
  if (!parsed.success) {
    throw new Error(t`Resposta de conferência inválida.`);
  }
  return parsed.data;
}

export async function fetchCertificateDownloadUrl(
  token: string,
): Promise<string> {
  const response = await fetchPortalResponse(`/api/verify/${token}/download`, {
    credentials: "omit",
  });
  if (!response.ok) {
    throw new Error(t`Erro ao baixar certificado`);
  }
  const parsed = await readPortalJsonResult(
    response,
    verificationDownloadResponseSchema,
  );
  if (!parsed.success) {
    throw new Error(t`Erro ao baixar certificado`);
  }
  return parsed.data.url;
}
