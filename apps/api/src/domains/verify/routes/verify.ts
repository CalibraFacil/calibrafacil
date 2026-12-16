import { createRouter } from "../../../server/router";
import { createHash } from "node:crypto";
import {
  issuedSealOf,
  publicAccreditationOf,
  publicSigningOf,
  loadCertificateLifecycles,
  withdrawalOf,
} from "../../jobs";
import { orgDb } from "../../../lib/org-db";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import {
  verifyPdf,
  trustAnchorsFor,
  trustListAnchorsFor,
  type VerifyPdfResult,
  createCrlFetcher,
} from "@calibra-facil/signing";
import {
  isSigningProfile,
  SIGNING_PROFILE_TRAITS,
} from "@calibra-facil/shared/signing-profile";
import { isRecord } from "@calibra-facil/shared/record";
import {
  createR2Client,
  generatePresignedUrl,
  extractKeyFromUrl,
  downloadFromR2,
  type R2Env,
} from "../../../lib/storage";
import {
  findCertificateByVerificationToken,
  findCertificateDownloadByToken,
  findCertificateIntegrityByToken,
  findCertificateSignatureByToken,
  findPublicAmendmentLink,
} from "../public-certificate-verification";

import { publicSubjectIdentifier, withPublicSigner } from "../public-tax-id";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LIVE_VERDICT_TTL_MS = 10 * 60 * 1000;
const crlFetcher = createCrlFetcher();

const liveVerdictCache = new Map<
  string,
  { verdict: VerifyPdfResult; expiresAt: number }
>();

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function signatureProfileOf(metadata: unknown) {
  if (!isRecord(metadata)) return null;
  const profile = metadata.profile;
  return isSigningProfile(profile) ? profile : "icp_brasil";
}

function trustForSignature(metadata: unknown, country: string | null) {
  const profile = isRecord(metadata) ? metadata.profile : undefined;
  const framework =
    (isSigningProfile(profile)
      ? SIGNING_PROFILE_TRAITS[profile].trustFramework
      : null) ?? "icp_brasil";
  return {
    trustAnchors: trustAnchorsFor(framework, {}, { country }),
    trustListAnchors: trustListAnchorsFor(framework, { country }),
  };
}

export const verifyRouter = createRouter<{ Bindings: R2Env }>()
  .get("/:token", async (c) => {
    const token = c.req.param("token");

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(token)) {
      throw invalid("invalid_verification_token", "Token invalido");
    }

    const job = await findCertificateByVerificationToken(token);

    if (!job) {
      throw notFound("certificate_not_found", "Certificado nao encontrado");
    }

    const lifecycle = (
      await orgDb(job.organizationId).transaction((o) =>
        loadCertificateLifecycles(o, [
          { id: job.id, supersededById: job.supersededById },
        ]),
      )
    ).get(job.id);
    const certificateStatus = lifecycle?.status ?? "ISSUED";
    const withdrawal = withdrawalOf(lifecycle);

    let supersededByInfo = null;
    if (job.supersededById) {
      const replacement = await findPublicAmendmentLink(
        job.organizationId,
        job.supersededById,
      );

      if (replacement) {
        supersededByInfo = {
          id: replacement.id,
          jobId: replacement.jobId,
          verificationToken: replacement.verificationToken,
        };
      }
    }

    let supersedesInfo = null;
    if (job.supersedesId) {
      const original = await findPublicAmendmentLink(
        job.organizationId,
        job.supersedesId,
      );

      if (original) {
        supersedesInfo = {
          id: original.id,
          jobId: original.jobId,
          verificationToken: original.verificationToken,
        };
      }
    }

    const seal = issuedSealOf({
      frozenSeal: job.frozenSeal,
      frozenAccreditationNumber: job.frozenAccreditationNumber,
      frozenAccreditationBody: job.frozenAccreditationBody,
      legacy: {
        lab: {
          accreditationActive: job.labAccreditationActive,
          accreditationNumber: job.labAccreditationNumber,
          accreditationValidFrom: job.labAccreditationValidFrom,
          accreditationValidUntil: job.labAccreditationValidUntil,
        },
        methodAccreditedScope:
          job.methodSnapshot?.accreditedScope ??
          job.serviceMethodAccreditedScope ??
          false,
        scopeOverrideJustification: job.scopeOverrideJustification,
        ...(job.approvedAt ? { atDate: job.approvedAt } : {}),
      },
    });

    return c.json({
      valid: certificateStatus !== "WITHDRAWN",
      certificateStatus,
      withdrawnAt: withdrawal ? withdrawal.withdrawnAt.toISOString() : null,
      jobId: job.jobId,
      status: job.status,
      hasDocument: !!job.certificateUrl,
      lab: job.labName,
      accreditation: publicAccreditationOf(seal),
      customer: job.customerName,
      certificateLanguage: job.certificateLanguage,
      asset: {
        name: job.assetName,
        tag: job.assetTag,
      },
      service: job.serviceName,
      performedAt: job.performedAt,
      approvedAt: job.approvedAt,
      digitalSignature: job.signatureMetadata
        ? {
            signed: true,
            signedAt: job.signatureMetadata.signedAt,
            signerName: job.signatureMetadata.signerName,
            signerIdentifier: publicSubjectIdentifier(
              job.signatureMetadata.subjectIdentifier,
            ),
            certificateSerial: job.signatureMetadata.signerCertificateSerial,
            pdfHash: job.signatureMetadata.pdfHash,
            ltvEnabled: job.signatureMetadata.ltvEnabled,
          }
        : { signed: false },
      signing: publicSigningOf(job.issuedSigning, job.signatureMetadata),
      isSuperseded: !!job.supersededById || certificateStatus === "SUPERSEDED",
      isAmendment: !!job.supersedesId,
      amendmentNumber: job.amendmentNumber,
      amendmentReason: job.amendmentReason,
      supersededAt: job.supersededAt,
      supersededBy: supersededByInfo,
      supersedes: supersedesInfo,
    });
  })

  .get("/:token/signature", async (c) => {
    const token = c.req.param("token");
    if (!UUID_REGEX.test(token)) {
      throw invalid("invalid_verification_token", "Token invalido");
    }

    const job = await findCertificateSignatureByToken(token);

    if (!job) {
      throw notFound("certificate_not_found", "Certificado nao encontrado");
    }

    if (!job.signatureMetadata) {
      return c.json({
        signed: false,
        source: null,
        computedAt: null,
        verdict: null,
      });
    }

    const recheck = c.req.query("recheck") === "1";

    if (job.signatureVerdict && !recheck) {
      const { computedAt, ...verdict } = job.signatureVerdict;
      return c.json({
        signed: true,
        profile: signatureProfileOf(job.signatureMetadata),
        source: "issue",
        computedAt,
        verdict: withPublicSigner(verdict),
      });
    }

    const pdfHash = job.signatureMetadata.pdfHash;
    const nowMs = Date.now();
    const cached = liveVerdictCache.get(pdfHash);
    if (cached && cached.expiresAt > nowMs) {
      c.header("Cache-Control", "public, max-age=300");
      return c.json({
        signed: true,
        profile: signatureProfileOf(job.signatureMetadata),
        source: "live",
        computedAt: new Date(nowMs).toISOString(),
        verdict: withPublicSigner(cached.verdict),
      });
    }

    try {
      if (!job.certificateUrl) {
        throw new Error("Documento ainda nao disponivel");
      }
      const env = c.env;
      const key = extractKeyFromUrl(job.certificateUrl);
      const client = createR2Client(env);
      const bytes = await downloadFromR2(client, env.R2_BUCKET_NAME, key);
      const verdict = await verifyPdf(bytes, {
        expectedSha256: pdfHash,
        ...trustForSignature(job.signatureMetadata, job.labCountry),
        checkDate: new Date(),
        fetchCrl: crlFetcher,
      });

      if (liveVerdictCache.size > 1000) liveVerdictCache.clear();
      liveVerdictCache.set(pdfHash, {
        verdict,
        expiresAt: nowMs + LIVE_VERDICT_TTL_MS,
      });

      c.header("Cache-Control", "public, max-age=300");
      return c.json({
        signed: true,
        profile: signatureProfileOf(job.signatureMetadata),
        source: "live",
        computedAt: new Date(nowMs).toISOString(),
        verdict: withPublicSigner(verdict),
      });
    } catch {
      if (job.signatureVerdict) {
        const { computedAt, ...verdict } = job.signatureVerdict;
        return c.json({
          signed: true,
          profile: signatureProfileOf(job.signatureMetadata),
          source: "issue",
          computedAt,
          verdict: withPublicSigner(verdict),
        });
      }
      const verdict: VerifyPdfResult = {
        hashMatch: null,
        signatureCryptographicallyValid: false,
        chainValid: false,
        signerChainsToIcpRoot: false,
        certNotExpiredAtCheckDate: false,
        signaturePresent: true,
        timestampPresent: job.signatureMetadata.timestamped === true,
        timestamp: null,
        revocationChecked: false,
        certificateRevoked: null,
        revocationTime: null,
        signer: {
          commonName: job.signatureMetadata.signerName,
          identifier: publicSubjectIdentifier(
            job.signatureMetadata.subjectIdentifier,
          ),
          certificateSerial: job.signatureMetadata.signerCertificateSerial,
        },
        overall: "UNVERIFIABLE",
        details: ["Não foi possível verificar a assinatura no momento."],
      };
      return c.json({
        signed: true,
        profile: signatureProfileOf(job.signatureMetadata),
        source: null,
        computedAt: null,
        verdict: withPublicSigner(verdict),
      });
    }
  })

  .post("/:token/match", async (c) => {
    const token = c.req.param("token");
    if (!UUID_REGEX.test(token)) {
      throw invalid("invalid_verification_token", "Token invalido");
    }

    const job = await findCertificateIntegrityByToken(token);

    if (!job) {
      throw notFound("certificate_not_found", "Certificado nao encontrado");
    }

    const expectedSha256 =
      job.pdfSha256 ?? job.signatureMetadata?.pdfHash ?? null;
    if (!expectedSha256) {
      throw conflict(
        "certificate_integrity_record_missing",
        "Certificado sem registro de integridade",
      );
    }

    let file: FormDataEntryValue | null;
    try {
      file = (await c.req.formData()).get("file");
    } catch {
      throw invalid("invalid_request", "Envio invalido");
    }
    if (!(file instanceof File)) {
      throw invalid("invalid_request", "Arquivo nao enviado");
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      throw invalid(
        "invalid_request",
        `Arquivo invalido ou maior que ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB.`,
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const uploadedSha256 = createHash("sha256").update(bytes).digest("hex");
    const match = uploadedSha256.toLowerCase() === expectedSha256.toLowerCase();

    const uploadedVerdict = await verifyPdf(bytes, {
      expectedSha256,
      ...trustForSignature(job.signatureMetadata, job.labCountry),
      checkDate: new Date(),
      fetchCrl: crlFetcher,
    });

    return c.json({
      match,
      expectedSha256,
      uploadedSha256,
      uploadedVerdict: withPublicSigner(uploadedVerdict),
    });
  })

  .get("/:token/download", async (c) => {
    const token = c.req.param("token");

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(token)) {
      throw invalid("invalid_verification_token", "Token invalido");
    }

    const job = await findCertificateDownloadByToken(token);

    if (!job) {
      throw notFound("certificate_not_found", "Certificado nao encontrado");
    }

    if (!job.certificateUrl) {
      throw invalid("certificate_not_ready", "Documento ainda nao disponivel");
    }

    const env = c.env;
    const key = extractKeyFromUrl(job.certificateUrl);
    const client = createR2Client(env);
    const url = await generatePresignedUrl(client, env.R2_BUCKET_NAME, key);

    return c.json({ url });
  });
