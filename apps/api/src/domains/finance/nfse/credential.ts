import type { OrgDb } from "@calibra-facil/db/for-org";
import { organizationSigningCertificate } from "@calibra-facil/db/schema";
import {
  inspectNfseCertificate,
  keyUsageAllowsNfse,
  openNfseCredential,
  type NfseCredential,
} from "@calibra-facil/nfse";
import {
  NFSE_CERTIFICATE_REFUSAL_MESSAGES,
  checkNfseCertificate,
} from "@calibra-facil/schemas";
import {
  openSigningCredential,
  signingKeyringFromEnv,
} from "@calibra-facil/signing";
import { and, eq } from "drizzle-orm";
import {
  DomainError,
  conflict,
  unprocessable,
} from "../../../lib/domain-errors";
import { loadNfseSettings, type NfseSettingsView } from "./fiscal-settings";

/** The key ring settings a route or a job hands over. */
export type NfseSigningEnv = {
  SIGNING_MASTER_KEY?: string;
  SIGNING_MASTER_KEY_ID?: string;
  SIGNING_MASTER_KEY_PREVIOUS?: string;
};

function signingNotConfigured() {
  return new DomainError({
    code: "signing_not_configured",
    status: 500,
    message: "Assinatura digital não configurada no servidor",
  });
}

/** The wallet row of a certificate of the unit, opened. */
export async function openWalletCertificate(
  o: Pick<OrgDb, "select">,
  env: NfseSigningEnv,
  organizationId: string,
  unitId: number,
  certificateId: number,
) {
  const [certificate] = await o
    .select()
    .from(organizationSigningCertificate)
    .where(
      and(
        eq(organizationSigningCertificate.id, certificateId),
        eq(organizationSigningCertificate.organizationId, organizationId),
        eq(organizationSigningCertificate.unitId, unitId),
      ),
    )
    .limit(1);
  if (!certificate) return null;

  const keyring = env.SIGNING_MASTER_KEY ? signingKeyringFromEnv(env) : null;
  if (!keyring) throw signingNotConfigured();
  const opened = openSigningCredential(
    {
      encryptedP12: certificate.encryptedP12,
      encryptedPassword: certificate.encryptedPassword,
      passwordIv: certificate.passwordIv,
      kekId: certificate.kekId,
      formatVersion: certificate.custodyFormatVersion,
    },
    { organizationId, unitId, serialNumber: certificate.serialNumber },
    keyring,
  );
  return { certificate, p12: opened.p12, password: opened.password };
}

/**
 * Checks an opened wallet certificate in full: it is valid, an e-CNPJ of the
 * emitter (an e-CPF is refused) and its key usages are the ones the national
 * API requires. The holder comes from the certificate's own ICP-Brasil
 * extension, which is what the national system reads.
 */
export function checkOpenedCertificate(
  opened: NonNullable<Awaited<ReturnType<typeof openWalletCertificate>>>,
  emitterCnpj: string | null,
) {
  const inspection = inspectNfseCertificate(opened.p12, opened.password);
  const check = checkNfseCertificate({
    holderId: inspection.holder.cnpj ?? inspection.holder.cpf,
    emitterCnpj,
    validFrom: opened.certificate.validFrom,
    validUntil: opened.certificate.validUntil,
    revoked:
      !opened.certificate.isActive || opened.certificate.revokedAt !== null,
  });
  if (!check.ok) return check;
  if (!keyUsageAllowsNfse(inspection.keyUsage)) {
    return {
      ok: false as const,
      code: "certificate_key_usage" as const,
      message: NFSE_CERTIFICATE_REFUSAL_MESSAGES.certificate_key_usage,
    };
  }
  return check;
}

export type UnitNfseCredential = {
  credential: NfseCredential;
  settings: NfseSettingsView & {
    profile: NonNullable<NfseSettingsView["profile"]>;
    emitter: NonNullable<NfseSettingsView["emitter"]>;
  };
};

/**
 * The unit's fiscal settings and its NFS-e certificate, opened and checked,
 * or a refusal that says what to fix in Configurações → NFS-e. Every call to
 * the national system starts here.
 */
export async function loadUnitNfseCredential(
  o: Pick<OrgDb, "select">,
  env: NfseSigningEnv,
  organizationId: string,
  unitId: number,
): Promise<UnitNfseCredential> {
  const settings = await loadNfseSettings(o, organizationId, unitId);
  const { profile, emitter } = settings;
  if (
    !profile ||
    !emitter ||
    settings.blockers.length > 0 ||
    profile.signingCertificateId === null
  ) {
    const reasons = settings.blockers.map((blocker) => blocker.message);
    throw conflict(
      "nfse_settings_incomplete",
      [
        "As configurações da NFS-e desta unidade estão incompletas.",
        ...reasons,
      ].join(" "),
    );
  }
  const opened = await openWalletCertificate(
    o,
    env,
    organizationId,
    unitId,
    profile.signingCertificateId,
  );
  if (!opened) {
    throw conflict(
      "nfse_settings_incomplete",
      "O certificado escolhido para a NFS-e não está mais na carteira desta unidade.",
    );
  }
  const check = checkOpenedCertificate(opened, emitter.cnpj);
  if (!check.ok) {
    throw unprocessable("nfse_certificate_refused", check.message);
  }
  return {
    credential: openNfseCredential(opened.p12, opened.password),
    settings: { ...settings, profile, emitter },
  };
}
