// NFS-e (Brazilian service invoice): the laboratory's fiscal settings, the
// fiscal codes of each service and the vocabulary of an NFS-e record.
//
// The codes here are the lab accountant's decisions. Nothing in this module
// derives a fiscal code from a service's name, a method or another laboratory:
// a field the accountant did not fill stays empty and blocks the invoice
// (`evaluateNfseProfile`, `evaluateServiceFiscalCode`).
//
// The values map onto the DPS of the national layout (Anexo I, v1.02); the
// mapping to its numeric codes lives in @calibra-facil/nfse. See
// docs/integrations/nfse-research.md for the sources.
import { isValidCnpj, normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { uiText, uiTextRecord } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Vocabularies
// ---------------------------------------------------------------------------

/**
 * Where a DPS is sent. Produção restrita is the national test environment
 * (no fiscal value) and the default; production is an explicit switch.
 */
export const NFSE_ENVIRONMENTS = [
  "restricted_production",
  "production",
] as const;
export type NfseEnvironment = (typeof NFSE_ENVIRONMENTS)[number];

/** `opSimpNac`: the provider's situation before the Simples Nacional. */
export const NFSE_SIMPLES_OPTIONS = ["not_optant", "mei", "me_epp"] as const;
export type NfseSimplesOption = (typeof NFSE_SIMPLES_OPTIONS)[number];

/**
 * `regApTribSN`, asked only of an ME/EPP: which taxes are computed inside the
 * Simples Nacional.
 */
export const NFSE_SIMPLES_TAX_REGIMES = [
  "all_inside_simples",
  "federal_inside_iss_outside",
  "all_outside_simples",
] as const;
export type NfseSimplesTaxRegime = (typeof NFSE_SIMPLES_TAX_REGIMES)[number];

/** `regEspTrib`: the municipal special taxation regime. */
export const NFSE_SPECIAL_TAX_REGIMES = [
  "none",
  "cooperative",
  "estimate",
  "municipal_microenterprise",
  "notary",
  "autonomous_professional",
  "professional_society",
  "other",
] as const;
export type NfseSpecialTaxRegime = (typeof NFSE_SPECIAL_TAX_REGIMES)[number];

/**
 * `tpRetISSQN`: who collects the ISS. Retention by an intermediary (3) is not
 * offered: the laboratory issues as the provider, with no intermediary.
 */
export const NFSE_ISS_RETENTIONS = [
  "not_retained",
  "retained_by_customer",
] as const;
export type NfseIssRetention = (typeof NFSE_ISS_RETENTIONS)[number];

export const NFSE_ENVIRONMENT_LABELS: Record<NfseEnvironment, string> =
  uiTextRecord({
    restricted_production: uiText("Produção restrita (testes)"),
    production: uiText("Produção"),
  });

export const NFSE_SIMPLES_OPTION_LABELS: Record<NfseSimplesOption, string> =
  uiTextRecord({
    not_optant: uiText("Não optante pelo Simples Nacional"),
    mei: uiText("Optante: Microempreendedor Individual (MEI)"),
    me_epp: uiText(
      "Optante: Microempresa ou Empresa de Pequeno Porte (ME/EPP)",
    ),
  });

export const NFSE_SIMPLES_TAX_REGIME_LABELS: Record<
  NfseSimplesTaxRegime,
  string
> = uiTextRecord({
  all_inside_simples: uiText(
    "Tributos federais e ISS apurados pelo Simples Nacional",
  ),
  federal_inside_iss_outside: uiText(
    "Tributos federais pelo Simples Nacional e ISS pela NFS-e (sublimite)",
  ),
  all_outside_simples: uiText("Tributos federais e ISS apurados pela NFS-e"),
});

export const NFSE_SPECIAL_TAX_REGIME_LABELS: Record<
  NfseSpecialTaxRegime,
  string
> = uiTextRecord({
  none: uiText("Nenhum"),
  cooperative: uiText("Ato cooperado (cooperativa)"),
  estimate: uiText("Estimativa"),
  municipal_microenterprise: uiText("Microempresa municipal"),
  notary: uiText("Notário ou registrador"),
  autonomous_professional: uiText("Profissional autônomo"),
  professional_society: uiText("Sociedade de profissionais"),
  other: uiText("Outros"),
});

export const NFSE_ISS_RETENTION_LABELS: Record<NfseIssRetention, string> =
  uiTextRecord({
    not_retained: uiText("Não retido: o laboratório recolhe o ISS"),
    retained_by_customer: uiText("Retido pelo tomador"),
  });

// ---------------------------------------------------------------------------
// Field formats (Anexo I, v1.02)
// ---------------------------------------------------------------------------

/** `cTribNac`: item (2) + subitem (2) + national breakdown (2) of the LC 116 list. */
export const NFSE_NATIONAL_TAX_CODE = /^\d{6}$/;
/** `cTribMun`: the municipality's own complementary code. */
export const NFSE_MUNICIPAL_TAX_CODE = /^\d{3}$/;
/** `cNBS`: Nomenclatura Brasileira de Serviços, digits only. */
export const NFSE_NBS_CODE = /^\d{9}$/;
/** `cLocEmi`: the IBGE code of a municipality. */
export const NFSE_MUNICIPALITY_CODE = /^\d{7}$/;

/** The DPS series an application may use (70000+ belongs to the web emitter). */
export const NFSE_DPS_SERIES_MIN = 1;
export const NFSE_DPS_SERIES_MAX = 49999;

/** LC 116/2003 art. 8, II: the ISS rate never exceeds 5%. Basis points. */
export const NFSE_ISS_RATE_MAX_BPS = 500;

/**
 * The LC 116 item a national tax code belongs to: its first four digits,
 * written as the list writes them (`170901` is item `17.09`). This is the
 * code's own structure, not a guess.
 */
export function lc116ItemOf(nationalTaxCode: string): string | null {
  if (!NFSE_NATIONAL_TAX_CODE.test(nationalTaxCode)) return null;
  return `${nationalTaxCode.slice(0, 2)}.${nationalTaxCode.slice(2, 4)}`;
}

const optionalDigits = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value.replace(/[.\s-]/g, "") : null))
    .refine((value) => value === null || pattern.test(value), message);

// ---------------------------------------------------------------------------
// Fiscal settings of a unit
// ---------------------------------------------------------------------------

export const NfseFiscalProfileInputSchema = z
  .object({
    /** Inscrição municipal (`IM`, up to 15 characters). Optional in the layout. */
    municipalRegistration: z
      .string()
      .trim()
      .max(15, uiText("A inscrição municipal tem até 15 caracteres"))
      .nullish()
      .transform((value) => value || null),
    municipalityCode: z
      .string()
      .trim()
      .regex(
        NFSE_MUNICIPALITY_CODE,
        uiText("Informe o código IBGE do município, com 7 dígitos"),
      ),
    simplesOption: z.enum(NFSE_SIMPLES_OPTIONS),
    simplesTaxRegime: z.enum(NFSE_SIMPLES_TAX_REGIMES).nullish(),
    specialTaxRegime: z.enum(NFSE_SPECIAL_TAX_REGIMES),
    signingCertificateId: z.number().int().positive().nullish(),
    environment: z.enum(NFSE_ENVIRONMENTS),
    /**
     * Must be `true` to move to production. The server refuses the change
     * without it, so no client reaches production by sending the form as it is.
     */
    confirmProduction: z.boolean().optional(),
    dpsSeries: z
      .number()
      .int()
      .min(
        NFSE_DPS_SERIES_MIN,
        uiText("A série da DPS vai de 1 a 49999 para emissão por aplicativo"),
      )
      .max(
        NFSE_DPS_SERIES_MAX,
        uiText("A série da DPS vai de 1 a 49999 para emissão por aplicativo"),
      ),
    /** The number the next DPS takes. Left out, the stored value stays. */
    nextDpsNumber: z.number().int().positive().optional(),
    /**
     * `pTotTribSN` / `pTotTrib`, in basis points: the approximate tax share
     * (Lei 12.741/2012). Null declares nothing (`indTotTrib = 0`).
     */
    approximateTaxBps: z.number().int().min(0).max(9999).nullish(),
    /**
     * The service whose fiscal codes apply to billing lines that have no
     * catalog service (quote items, the evaluation fee). Null refuses them.
     */
    fallbackServiceId: z.number().int().positive().nullish(),
  })
  .superRefine((value, context) => {
    if (value.simplesOption === "me_epp" && !value.simplesTaxRegime) {
      context.addIssue({
        code: "custom",
        path: ["simplesTaxRegime"],
        message: uiText(
          "Informe o regime de apuração do Simples Nacional (ME/EPP)",
        ),
      });
    }
    if (value.simplesOption !== "me_epp" && value.simplesTaxRegime) {
      context.addIssue({
        code: "custom",
        path: ["simplesTaxRegime"],
        message: uiText(
          "O regime de apuração do Simples Nacional só se aplica a ME/EPP",
        ),
      });
    }
  });
export type NfseFiscalProfileInput = z.infer<
  typeof NfseFiscalProfileInputSchema
>;

// ---------------------------------------------------------------------------
// Fiscal codes of a service
// ---------------------------------------------------------------------------

export const ServiceFiscalCodeInputSchema = z.object({
  nationalTaxCode: z
    .string()
    .trim()
    .transform((value) => value.replace(/[.\s-]/g, ""))
    .refine(
      (value) => NFSE_NATIONAL_TAX_CODE.test(value),
      uiText("O código de tributação nacional tem 6 dígitos (ex.: 17.09.01)"),
    ),
  municipalTaxCode: optionalDigits(
    NFSE_MUNICIPAL_TAX_CODE,
    uiText("O código de tributação municipal tem 3 dígitos"),
  ),
  nbsCode: optionalDigits(
    NFSE_NBS_CODE,
    uiText("O código NBS tem 9 dígitos (ex.: 1.1404.42.00)"),
  ),
  /** The ISS rate in basis points (500 = 5%). Null when the regime shows none. */
  issRateBps: z
    .number()
    .int()
    .min(0)
    .max(NFSE_ISS_RATE_MAX_BPS, uiText("A alíquota do ISS vai de 0% a 5%"))
    .nullish()
    .transform((value) => value ?? null),
  issRetention: z.enum(NFSE_ISS_RETENTIONS),
});
export type ServiceFiscalCodeInput = z.infer<
  typeof ServiceFiscalCodeInputSchema
>;

// ---------------------------------------------------------------------------
// The certificate that signs and connects
// ---------------------------------------------------------------------------

export const NFSE_CERTIFICATE_REFUSALS = [
  "emitter_cnpj_missing",
  "certificate_revoked",
  "certificate_expired",
  "certificate_not_yet_valid",
  "certificate_without_holder_id",
  "certificate_is_ecpf",
  "certificate_of_another_company",
  "certificate_key_usage",
] as const;
export type NfseCertificateRefusal = (typeof NFSE_CERTIFICATE_REFUSALS)[number];

export const NFSE_CERTIFICATE_REFUSAL_MESSAGES: Record<
  NfseCertificateRefusal,
  string
> = {
  emitter_cnpj_missing: uiText(
    "Informe o CNPJ do laboratório (ou da unidade) antes de escolher o certificado da NFS-e.",
  ),
  certificate_revoked: uiText("Este certificado foi revogado no sistema."),
  certificate_expired: uiText("Este certificado está vencido."),
  certificate_not_yet_valid: uiText(
    "A validade deste certificado ainda não começou.",
  ),
  certificate_without_holder_id: uiText(
    "Este certificado não traz o CNPJ do titular na extensão ICP-Brasil, e a NFS-e exige um e-CNPJ do laboratório.",
  ),
  certificate_is_ecpf: uiText(
    "Este certificado é um e-CPF, de uma pessoa. Para emitir NFS-e use o e-CNPJ do laboratório: a API nacional recusa a assinatura de quem não é o emitente da nota.",
  ),
  certificate_of_another_company: uiText(
    "Este e-CNPJ é de outra empresa: a raiz do CNPJ do certificado difere da raiz do CNPJ emitente.",
  ),
  certificate_key_usage: uiText(
    "Este certificado não permite assinatura digital, não repúdio e autenticação de cliente, que a API nacional da NFS-e exige.",
  ),
};

export type NfseCertificateCheck =
  | { ok: true }
  | { ok: false; code: NfseCertificateRefusal; message: string };

function refuse(code: NfseCertificateRefusal): NfseCertificateCheck {
  return { ok: false, code, message: NFSE_CERTIFICATE_REFUSAL_MESSAGES[code] };
}

/** Digits and letters of a CPF/CNPJ, without punctuation. */
function holderId(value: string | null | undefined): string {
  return (value ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

/**
 * The holder of a wallet certificate as its stored row tells it: the recorded
 * CPF/CNPJ, else the id that closes an ICP-Brasil common name
 * (`RAZAO SOCIAL:12345678000195`, `NOME:12345678909`). The wallet records the
 * first only when the subject spells it out, so most real certificates are
 * read from the name. This is what the settings list shows; the certificate
 * itself is inspected when it is chosen (`inspectNfseCertificate`).
 */
export function storedCertificateHolderId(input: {
  subjectCpfCnpj: string | null | undefined;
  subjectCn: string | null | undefined;
}): string {
  const recorded = holderId(input.subjectCpfCnpj);
  if (recorded.length === 11 || recorded.length === 14) return recorded;
  const named = /:\s*([0-9A-Za-z]{14}|[0-9]{11})\s*$/.exec(
    input.subjectCn ?? "",
  );
  return named?.[1]?.toUpperCase() ?? "";
}

/**
 * Whether a certificate may sign and transmit the laboratory's NFS-e.
 *
 * Only the laboratory's own e-CNPJ is accepted: the holder's CNPJ must share
 * the 8-character root of the emitter's CNPJ (the national rule lets a head
 * office sign for a branch and the reverse). An e-CPF is refused, even though
 * the national system would accept the legal representative's or one with an
 * electronic procuração: this version does not check either relation, and a
 * note signed by the wrong person is rejected with E0718.
 *
 * `holderId` is the CPF (11) or CNPJ (14) of the holder, from the
 * certificate's ICP-Brasil extension or from its stored row.
 */
export function checkNfseCertificate(input: {
  holderId: string | null | undefined;
  emitterCnpj: string | null | undefined;
  validFrom: Date;
  validUntil: Date;
  revoked: boolean;
  now?: Date;
}): NfseCertificateCheck {
  const now = input.now ?? new Date();
  const emitter = normalizeCnpj(input.emitterCnpj);
  if (!emitter || !isValidCnpj(emitter)) return refuse("emitter_cnpj_missing");
  if (input.revoked) return refuse("certificate_revoked");
  if (input.validUntil.getTime() < now.getTime()) {
    return refuse("certificate_expired");
  }
  if (input.validFrom.getTime() > now.getTime()) {
    return refuse("certificate_not_yet_valid");
  }
  const holder = holderId(input.holderId);
  if (!holder) return refuse("certificate_without_holder_id");
  if (holder.length === 11) return refuse("certificate_is_ecpf");
  if (holder.length !== 14) return refuse("certificate_without_holder_id");
  if (holder.slice(0, 8) !== emitter.slice(0, 8)) {
    return refuse("certificate_of_another_company");
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Readiness: what is missing before a note can be issued
// ---------------------------------------------------------------------------

export const NFSE_PROFILE_BLOCKERS = [
  "profile_missing",
  "emitter_cnpj_missing",
  "certificate_missing",
  "certificate_refused",
] as const;
export type NfseProfileBlockerCode = (typeof NFSE_PROFILE_BLOCKERS)[number];

export type NfseProfileBlocker = {
  code: NfseProfileBlockerCode;
  message: string;
};

const PROFILE_BLOCKER_MESSAGES = {
  profile_missing: uiText(
    "As configurações fiscais da NFS-e ainda não foram preenchidas para esta unidade.",
  ),
  emitter_cnpj_missing: uiText(
    "O CNPJ do laboratório (ou da unidade) está em branco ou é inválido.",
  ),
  certificate_missing: uiText(
    "Nenhum certificado foi escolhido para assinar e transmitir a NFS-e.",
  ),
} satisfies Partial<Record<NfseProfileBlockerCode, string>>;

/** What stops the unit from issuing, in the order a person fixes it. */
export function evaluateNfseProfile(input: {
  hasProfile: boolean;
  emitterCnpj: string | null | undefined;
  /** The check of the chosen certificate; null when none is chosen. */
  certificate: NfseCertificateCheck | null;
}): NfseProfileBlocker[] {
  const blockers: NfseProfileBlocker[] = [];
  const emitter = normalizeCnpj(input.emitterCnpj);
  if (!emitter || !isValidCnpj(emitter)) {
    blockers.push({
      code: "emitter_cnpj_missing",
      message: PROFILE_BLOCKER_MESSAGES.emitter_cnpj_missing,
    });
  }
  if (!input.hasProfile) {
    blockers.push({
      code: "profile_missing",
      message: PROFILE_BLOCKER_MESSAGES.profile_missing,
    });
    return blockers;
  }
  if (!input.certificate) {
    blockers.push({
      code: "certificate_missing",
      message: PROFILE_BLOCKER_MESSAGES.certificate_missing,
    });
  } else if (
    !input.certificate.ok &&
    input.certificate.code !== "emitter_cnpj_missing"
  ) {
    blockers.push({
      code: "certificate_refused",
      message: input.certificate.message,
    });
  }
  return blockers;
}

/** Said wherever a service has no fiscal codes: the software never fills them. */
export const NFSE_SERVICE_WITHOUT_CODES_MESSAGE = uiText(
  "Este serviço não tem códigos fiscais. Sem eles não é possível emitir NFS-e: peça os códigos ao contador do laboratório e preencha em Configurações → NFS-e.",
);

/** A stored fiscal code row, as the checks read it. */
export type ServiceFiscalCodeFields = {
  nationalTaxCode: string;
  municipalTaxCode: string | null;
  nbsCode: string | null;
  issRateBps: number | null;
  issRetention: NfseIssRetention;
};

/**
 * Whether a service can be invoiced: it needs the accountant's national tax
 * code and retention rule. Absent codes are never defaulted.
 */
export function serviceCanBeInvoiced(
  code: ServiceFiscalCodeFields | null | undefined,
): code is ServiceFiscalCodeFields {
  return Boolean(code && NFSE_NATIONAL_TAX_CODE.test(code.nationalTaxCode));
}

// ---------------------------------------------------------------------------
// The NFS-e record
// ---------------------------------------------------------------------------

/** `nfse_document.status`; the moves are NFSE_DOCUMENT_MACHINE (machines/nfse.ts). */
export const NFSE_DOCUMENT_STATUSES = [
  "DRAFT",
  "SENT",
  "AUTHORIZED",
  "REJECTED",
  "CANCELED",
  "SUBSTITUTED",
] as const;
export type NfseDocumentStatus = (typeof NFSE_DOCUMENT_STATUSES)[number];

/** A record that still stands for its billing lines (they cannot be invoiced again). */
export const LIVE_NFSE_DOCUMENT_STATUSES = [
  "DRAFT",
  "SENT",
  "AUTHORIZED",
] as const satisfies readonly NfseDocumentStatus[];

export const NFSE_DOCUMENT_STATUS = defineStatusVocabulary(
  NFSE_DOCUMENT_STATUSES,
  {
    DRAFT: { label: uiText("Rascunho"), tone: "neutral" },
    SENT: { label: uiText("Enviada"), tone: "info" },
    AUTHORIZED: { label: uiText("Autorizada"), tone: "ok" },
    REJECTED: { label: uiText("Rejeitada"), tone: "critical" },
    CANCELED: { label: uiText("Cancelada"), tone: "neutral" },
    SUBSTITUTED: { label: uiText("Substituída"), tone: "neutral" },
  },
);

/**
 * The shape of an access key (`chave de acesso`), 50 characters, from the
 * official schema (`TSChaveNFSe`, v1.02). Its check digit is not verified
 * here; see `parseNfseAccessKey` in @calibra-facil/nfse.
 */
export const NFSE_ACCESS_KEY_PATTERN =
  /^[0-9]{9}[0-9A-Z]{14}[0-9]{22}[0-9A-Z]{4}[0-9]$/;

/** The key as typed or pasted: spaces, dots and a leading "NFS" removed. */
export function normalizeNfseAccessKey(input: string): string {
  const compact = input.replace(/[\s.\-/]/g, "").toUpperCase();
  return compact.startsWith("NFS") ? compact.slice(3) : compact;
}

export function isNfseAccessKey(value: string): boolean {
  return NFSE_ACCESS_KEY_PATTERN.test(value);
}

/** Where a record came from: issued here, or issued elsewhere and linked. */
export const NFSE_DOCUMENT_SOURCES = ["issued", "linked"] as const;
export type NfseDocumentSource = (typeof NFSE_DOCUMENT_SOURCES)[number];

const base64File = (maxBytes: number, message: string) =>
  z
    .string()
    .min(1)
    // Base64 carries 3 bytes in 4 characters.
    .max(Math.ceil((maxBytes * 4) / 3) + 4, message);

/** The XML of a fiscal note is a few kilobytes. */
export const NFSE_XML_UPLOAD_MAX_BYTES = 512 * 1024;
/** A DANFSe is one or two pages. */
export const NFSE_PDF_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Linking a note issued elsewhere (the national web emitter, the accountant):
 * its access key, its XML, or both. With an XML the key is read from it.
 */
export const LinkNfseInputSchema = z
  .object({
    billingDocumentId: z.number().int().positive(),
    accessKey: z
      .string()
      .trim()
      .max(80)
      .nullish()
      .transform((value) => value || null),
    xmlBase64: base64File(
      NFSE_XML_UPLOAD_MAX_BYTES,
      uiText("O XML da NFS-e tem no máximo 512 KB"),
    ).nullish(),
    pdfBase64: base64File(
      NFSE_PDF_UPLOAD_MAX_BYTES,
      uiText("O PDF do DANFSe tem no máximo 2 MB"),
    ).nullish(),
  })
  .refine((value) => Boolean(value.accessKey) || Boolean(value.xmlBase64), {
    path: ["accessKey"],
    message: uiText("Informe a chave de acesso ou envie o XML da NFS-e"),
  });
export type LinkNfseInput = z.infer<typeof LinkNfseInputSchema>;

// ---------------------------------------------------------------------------
// Issuing: the draft a person confirms, and the cancellation
// ---------------------------------------------------------------------------

/**
 * Where the service was rendered (`cLocPrestacao`): at the laboratory, or at
 * the customer's site. It is a fact of the job, asked of the person on every
 * note; it is never assumed.
 */
export const NFSE_SERVICE_PLACES = ["provider", "customer"] as const;
export type NfseServicePlace = (typeof NFSE_SERVICE_PLACES)[number];

export const NFSE_SERVICE_PLACE_LABELS: Record<NfseServicePlace, string> =
  uiTextRecord({
    provider: uiText("No laboratório"),
    customer: uiText("Nas instalações do cliente"),
  });

const calendarDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data no formato AAAA-MM-DD");

/** What a person states to prepare the NFS-e of a billing document. */
export const PrepareNfseInputSchema = z.object({
  billingDocumentId: z.number().int().positive(),
  servicePlace: z.enum(NFSE_SERVICE_PLACES),
  /** `dCompet`: the day the service was concluded. */
  competenceDate: calendarDay,
});
export type PrepareNfseInput = z.infer<typeof PrepareNfseInputSchema>;

/**
 * The DPS of a draft, frozen when it is prepared: everything the declaration
 * will say except its number and its issue instant, which it gets when the
 * person confirms. What is confirmed is what was shown.
 */
export type NfseDpsDraft = {
  environment: NfseEnvironment;
  /** `AAAA-MM-DD`. */
  competenceDate: string;
  servicePlace: NfseServicePlace;
  provider: {
    cnpj: string;
    legalName: string | null;
    municipalityCode: string;
    municipalityName: string | null;
    municipalRegistration: string | null;
    simplesOption: NfseSimplesOption;
    simplesTaxRegime: NfseSimplesTaxRegime | null;
    specialTaxRegime: NfseSpecialTaxRegime;
    phone: string | null;
    email: string | null;
  };
  customer: {
    taxId: string;
    name: string;
    address: {
      municipalityCode: string;
      municipalityName: string | null;
      cep: string;
      street: string;
      number: string;
      complement: string | null;
      neighbourhood: string;
    } | null;
    email: string | null;
  };
  service: {
    placeMunicipalityCode: string;
    placeMunicipalityName: string | null;
    nationalTaxCode: string;
    municipalTaxCode: string | null;
    nbsCode: string | null;
    description: string;
  };
  amounts: { serviceCents: number; unconditionalDiscountCents: number };
  iss: { retention: NfseIssRetention; rateBps: number | null };
  approximateTaxBps: number | null;
};

/**
 * The schema of {@link NfseDpsDraft}. Annotated with the named type on
 * purpose: it is part of the NFS-e record on every endpoint that returns one,
 * and an inferred type of this size, repeated there, is more than the
 * compiler will write out for the endpoint registry.
 */
export const NfseDpsDraftSchema: z.ZodType<NfseDpsDraft> = z.object({
  environment: z.enum(NFSE_ENVIRONMENTS),
  competenceDate: calendarDay,
  servicePlace: z.enum(NFSE_SERVICE_PLACES),
  provider: z.object({
    cnpj: z.string(),
    legalName: z.string().nullable(),
    municipalityCode: z.string(),
    municipalityName: z.string().nullable(),
    municipalRegistration: z.string().nullable(),
    simplesOption: z.enum(NFSE_SIMPLES_OPTIONS),
    simplesTaxRegime: z.enum(NFSE_SIMPLES_TAX_REGIMES).nullable(),
    specialTaxRegime: z.enum(NFSE_SPECIAL_TAX_REGIMES),
    phone: z.string().nullable(),
    email: z.string().nullable(),
  }),
  customer: z.object({
    taxId: z.string(),
    name: z.string(),
    address: z
      .object({
        municipalityCode: z.string(),
        municipalityName: z.string().nullable(),
        cep: z.string(),
        street: z.string(),
        number: z.string(),
        complement: z.string().nullable(),
        neighbourhood: z.string(),
      })
      .nullable(),
    email: z.string().nullable(),
  }),
  service: z.object({
    placeMunicipalityCode: z.string(),
    placeMunicipalityName: z.string().nullable(),
    nationalTaxCode: z.string(),
    municipalTaxCode: z.string().nullable(),
    nbsCode: z.string().nullable(),
    description: z.string(),
  }),
  amounts: z.object({
    serviceCents: z.number().int(),
    unconditionalDiscountCents: z.number().int(),
  }),
  iss: z.object({
    retention: z.enum(NFSE_ISS_RETENTIONS),
    rateBps: z.number().int().nullable(),
  }),
  approximateTaxBps: z.number().int().nullable(),
});

/** `cMotivo` of a cancellation: the three reasons the layout has. */
export const NFSE_CANCEL_REASONS = [
  "issuance_error",
  "service_not_rendered",
  "other",
] as const;
export type NfseCancelReason = (typeof NFSE_CANCEL_REASONS)[number];

export const NFSE_CANCEL_REASON_LABELS: Record<NfseCancelReason, string> =
  uiTextRecord({
    issuance_error: uiText("Erro na emissão"),
    service_not_rendered: uiText("Serviço não prestado"),
    other: uiText("Outros"),
  });

/** The explanation of a cancellation (`xMotivo`) has 15 to 255 characters. */
export const NFSE_CANCEL_TEXT_MIN = 15;
export const NFSE_CANCEL_TEXT_MAX = 255;

export const CancelNfseInputSchema = z.object({
  reason: z.enum(NFSE_CANCEL_REASONS),
  text: z
    .string()
    .trim()
    .min(
      NFSE_CANCEL_TEXT_MIN,
      "Explique o motivo do cancelamento com pelo menos 15 caracteres",
    )
    .max(
      NFSE_CANCEL_TEXT_MAX,
      "A explicação do cancelamento tem no máximo 255 caracteres",
    ),
});
export type CancelNfseInput = z.infer<typeof CancelNfseInputSchema>;
