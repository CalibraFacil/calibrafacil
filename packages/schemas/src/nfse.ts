import { isValidCnpj, normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { uiText, uiTextRecord } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

export const NFSE_ENVIRONMENTS = [
  "restricted_production",
  "production",
] as const;
export type NfseEnvironment = (typeof NFSE_ENVIRONMENTS)[number];

export const NFSE_SIMPLES_OPTIONS = ["not_optant", "mei", "me_epp"] as const;
export type NfseSimplesOption = (typeof NFSE_SIMPLES_OPTIONS)[number];

export const NFSE_SIMPLES_TAX_REGIMES = [
  "all_inside_simples",
  "federal_inside_iss_outside",
  "all_outside_simples",
] as const;
export type NfseSimplesTaxRegime = (typeof NFSE_SIMPLES_TAX_REGIMES)[number];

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

export const NFSE_IBSCBS_SIMPLES_REGIMES = [
  "inside_simples",
  "cbs_inside_ibs_regular",
  "outside_simples",
] as const;
export type NfseIbsCbsSimplesRegime =
  (typeof NFSE_IBSCBS_SIMPLES_REGIMES)[number];

export const NFSE_IBSCBS_SIMPLES_REGIME_LABELS: Record<
  NfseIbsCbsSimplesRegime,
  string
> = uiTextRecord({
  inside_simples: uiText("IBS e CBS pagos dentro do Simples Nacional"),
  cbs_inside_ibs_regular: uiText(
    "CBS dentro do Simples Nacional e IBS fora dele (sublimite ultrapassado)",
  ),
  outside_simples: uiText("IBS e CBS pagos fora do Simples Nacional"),
});

export const NFSE_IBSCBS_SIMPLES_REGIME_HINTS: Record<
  NfseIbsCbsSimplesRegime,
  string
> = uiTextRecord({
  inside_simples: uiText(
    "O IBS e a CBS entram na guia única do Simples. O total da nota continua igual ao valor cobrado. É o caso da maioria dos laboratórios pequenos.",
  ),
  cbs_inside_ibs_regular: uiText(
    "Para quem passou do sublimite estadual do Simples: a CBS continua na guia única e o IBS é calculado à parte. A partir de 2027 o IBS soma-se ao total da nota.",
  ),
  outside_simples: uiText(
    "Escolha feita com o contador para que o cliente aproveite o crédito cheio. A partir de 2027 o IBS e a CBS somam-se ao total da nota, que passa a ser maior que o valor cobrado.",
  ),
});

export function nfseIbsCbsAddsToTotal(
  regime: NfseIbsCbsSimplesRegime | null | undefined,
): boolean {
  return regime === "cbs_inside_ibs_regular" || regime === "outside_simples";
}

export const NFSE_SIMPLES_ACTIVITIES = [
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
  "13",
  "14",
  "90",
] as const;
export type NfseSimplesActivity = (typeof NFSE_SIMPLES_ACTIVITIES)[number];

export const NFSE_SIMPLES_ACTIVITY_LABELS: Record<NfseSimplesActivity, string> =
  uiTextRecord({
    "07": uiText("Serviços com ISS tributados só pelo Anexo III"),
    "08": uiText("Serviços contábeis com ISS em valor fixo (Anexo III)"),
    "09": uiText("Serviços sujeitos ao fator R (Anexo III ou V)"),
    "10": uiText("Transporte municipal de passageiros (Anexo III)"),
    "11": uiText("Locação de bens móveis e operações sem ISS (Anexo III)"),
    "12": uiText("Construção civil, Anexo III"),
    "13": uiText("Construção civil, Anexo IV"),
    "14": uiText("Serviços do Anexo IV"),
    "90": uiText("Operações não tributadas"),
  });

export const NFSE_IBSCBS_OPERATION_CODE = /^\d{6}$/;
export const NFSE_IBSCBS_CST = /^\d{3}$/;
export const NFSE_IBSCBS_CLASS_CODE = /^\d{6}$/;

export const NFSE_NATIONAL_TAX_CODE = /^\d{6}$/;
export const NFSE_MUNICIPAL_TAX_CODE = /^\d{3}$/;
export const NFSE_NBS_CODE = /^\d{9}$/;
export const NFSE_MUNICIPALITY_CODE = /^\d{7}$/;

export const NFSE_DPS_SERIES_MIN = 1;
export const NFSE_DPS_SERIES_MAX = 49999;

export const NFSE_ISS_RATE_MAX_BPS = 500;

export const NFSE_IBSCBS_REQUIRED_FROM = "2027-01-01";

export function nfseCompetenceRequiresIbsCbs(competenceDate: string): boolean {
  return competenceDate >= NFSE_IBSCBS_REQUIRED_FROM;
}

export function lc116ItemOf(nationalTaxCode: string): string | null {
  if (!NFSE_NATIONAL_TAX_CODE.test(nationalTaxCode)) return null;
  return `${nationalTaxCode.slice(0, 2)}.${nationalTaxCode.slice(2, 4)}`;
}

const keptDigits = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((value) =>
      value === undefined
        ? undefined
        : value
          ? value.replace(/[.\s-]/g, "")
          : null,
    )
    .refine(
      (value) => value === undefined || value === null || pattern.test(value),
      message,
    );

const optionalDigits = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value.replace(/[.\s-]/g, "") : null))
    .refine((value) => value === null || pattern.test(value), message);

export const NfseFiscalProfileInputSchema = z
  .object({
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
    ibsCbsSimplesRegime: z.enum(NFSE_IBSCBS_SIMPLES_REGIMES).nullish(),
    specialTaxRegime: z.enum(NFSE_SPECIAL_TAX_REGIMES),
    signingCertificateId: z.number().int().positive().nullish(),
    environment: z.enum(NFSE_ENVIRONMENTS),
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
    nextDpsNumber: z.number().int().positive().optional(),
    approximateTaxBps: z.number().int().min(0).max(9999).nullish(),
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
    if (value.simplesOption !== "me_epp" && value.ibsCbsSimplesRegime) {
      context.addIssue({
        code: "custom",
        path: ["ibsCbsSimplesRegime"],
        message: uiText(
          "A forma de pagar o IBS e a CBS no Simples Nacional só se aplica a ME/EPP",
        ),
      });
    }
  });
export type NfseFiscalProfileInput = z.infer<
  typeof NfseFiscalProfileInputSchema
>;

const SIMPLES_ACTIVITY_ITEMS: ReadonlyArray<{
  activities: readonly NfseSimplesActivity[];
  matches: (nationalTaxCode: string) => boolean;
  message: string;
}> = [
  {
    activities: ["10"],
    matches: (code) => code.startsWith("1601"),
    message: uiText(
      "A atividade 10 do Simples é a do transporte municipal de passageiros, e só vale para ele",
    ),
  },
  {
    activities: ["11"],
    matches: (code) => code === "990401",
    message: uiText(
      "A atividade 11 do Simples é a da locação de bens móveis (99.04.01), e só vale para ela",
    ),
  },
  {
    activities: ["12", "13"],
    matches: (code) => code.startsWith("0702") || code.startsWith("0705"),
    message: uiText(
      "As atividades 12 e 13 do Simples são as da construção civil (7.02 e 7.05), e só valem para elas",
    ),
  },
];

export function simplesActivityMismatch(
  nationalTaxCode: string,
  activity: NfseSimplesActivity | null,
): string | null {
  for (const rule of SIMPLES_ACTIVITY_ITEMS) {
    const chosen = activity !== null && rule.activities.includes(activity);
    if (chosen !== rule.matches(nationalTaxCode)) {
      return activity === null ? null : rule.message;
    }
  }
  return null;
}

export const ServiceFiscalCodeInputSchema = z
  .object({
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
    nbsCode: z
      .string()
      .trim()
      .transform((value) => value.replace(/[.\s-]/g, ""))
      .refine(
        (value) => NFSE_NBS_CODE.test(value),
        uiText("O código NBS tem 9 dígitos (ex.: 1.1404.42.00)"),
      ),
    issRateBps: z
      .number()
      .int()
      .min(0)
      .max(NFSE_ISS_RATE_MAX_BPS, uiText("A alíquota do ISS vai de 0% a 5%"))
      .nullish()
      .transform((value) => value ?? null),
    issRetention: z.enum(NFSE_ISS_RETENTIONS),
    simplesActivityCode: z.enum(NFSE_SIMPLES_ACTIVITIES).nullable().optional(),
    ibsCbsOperationAtLab: keptDigits(
      NFSE_IBSCBS_OPERATION_CODE,
      uiText("O indicador da operação tem 6 dígitos (ex.: 050101)"),
    ),
    ibsCbsOperationOnSite: keptDigits(
      NFSE_IBSCBS_OPERATION_CODE,
      uiText("O indicador da operação tem 6 dígitos (ex.: 050102)"),
    ),
    ibsCbsCst: keptDigits(
      NFSE_IBSCBS_CST,
      uiText("A situação tributária do IBS e da CBS tem 3 dígitos (ex.: 000)"),
    ),
    ibsCbsClassCode: keptDigits(
      NFSE_IBSCBS_CLASS_CODE,
      uiText("A classificação tributária tem 6 dígitos (ex.: 000001)"),
    ),
  })
  .superRefine((value, context) => {
    const both =
      value.ibsCbsCst !== undefined && value.ibsCbsClassCode !== undefined;
    if (
      both &&
      (value.ibsCbsCst === null) !== (value.ibsCbsClassCode === null)
    ) {
      context.addIssue({
        code: "custom",
        path: [value.ibsCbsCst === null ? "ibsCbsCst" : "ibsCbsClassCode"],
        message: uiText(
          "Informe a situação tributária e a classificação tributária juntas",
        ),
      });
    } else if (
      typeof value.ibsCbsCst === "string" &&
      typeof value.ibsCbsClassCode === "string" &&
      !value.ibsCbsClassCode.startsWith(value.ibsCbsCst)
    ) {
      context.addIssue({
        code: "custom",
        path: ["ibsCbsClassCode"],
        message: uiText(
          "A classificação tributária começa pelos 3 dígitos da situação tributária",
        ),
      });
    }
    const activity = simplesActivityMismatch(
      value.nationalTaxCode,
      value.simplesActivityCode ?? null,
    );
    if (activity) {
      context.addIssue({
        code: "custom",
        path: ["simplesActivityCode"],
        message: activity,
      });
    }
  });
export type ServiceFiscalCodeInput = z.infer<
  typeof ServiceFiscalCodeInputSchema
>;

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

function holderId(value: string | null | undefined): string {
  return (value ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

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

export function evaluateNfseProfile(input: {
  hasProfile: boolean;
  emitterCnpj: string | null | undefined;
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

export const NFSE_SERVICE_WITHOUT_CODES_MESSAGE = uiText(
  "Este serviço não tem códigos fiscais. Sem eles não é possível emitir NFS-e: peça os códigos ao contador do laboratório e preencha em Configurações → NFS-e.",
);

export type ServiceFiscalCodeFields = {
  nationalTaxCode: string;
  municipalTaxCode: string | null;
  nbsCode: string | null;
  issRateBps: number | null;
  issRetention: NfseIssRetention;
};

export type NfseIbsCbsServiceCodes = {
  nbsCode: string | null;
  simplesActivityCode: NfseSimplesActivity | null;
  ibsCbsOperationAtLab: string | null;
  ibsCbsOperationOnSite: string | null;
  ibsCbsCst: string | null;
  ibsCbsClassCode: string | null;
};

export const NFSE_IBSCBS_GAPS = [
  "simples_regime",
  "simples_activity",
  "nbs",
  "operation",
  "classification",
] as const;
export type NfseIbsCbsGap = (typeof NFSE_IBSCBS_GAPS)[number];

export const NFSE_IBSCBS_GAP_LABELS: Record<NfseIbsCbsGap, string> =
  uiTextRecord({
    simples_regime: uiText(
      "a forma de pagar o IBS e a CBS no Simples Nacional, nas configurações da unidade",
    ),
    simples_activity: uiText(
      "a atividade do Simples Nacional, nos códigos fiscais do serviço",
    ),
    nbs: uiText("o código NBS, nos códigos fiscais do serviço"),
    operation: uiText(
      "o indicador da operação para o local do serviço, nos códigos fiscais do serviço",
    ),
    classification: uiText(
      "a situação e a classificação tributária do IBS e da CBS, nos códigos fiscais do serviço",
    ),
  });

export function nfseIbsCbsOperationFor(
  codes: Pick<
    NfseIbsCbsServiceCodes,
    "ibsCbsOperationAtLab" | "ibsCbsOperationOnSite"
  >,
  servicePlace: NfseServicePlace,
): string | null {
  return servicePlace === "provider"
    ? codes.ibsCbsOperationAtLab
    : codes.ibsCbsOperationOnSite;
}

export function nfseIbsCbsGaps(input: {
  simplesOption: NfseSimplesOption;
  ibsCbsSimplesRegime: NfseIbsCbsSimplesRegime | null;
  codes: NfseIbsCbsServiceCodes;
  servicePlace: NfseServicePlace;
  declaresGroup: boolean;
  declaresSimplesFields: boolean;
}): NfseIbsCbsGap[] {
  const gaps: NfseIbsCbsGap[] = [];
  const mePp = input.simplesOption === "me_epp";
  if (mePp && input.declaresSimplesFields) {
    if (!input.ibsCbsSimplesRegime) gaps.push("simples_regime");
    if (!input.codes.simplesActivityCode) gaps.push("simples_activity");
  }
  if (input.declaresGroup) {
    if (!input.codes.nbsCode) gaps.push("nbs");
    if (!nfseIbsCbsOperationFor(input.codes, input.servicePlace)) {
      gaps.push("operation");
    }
    if (!input.codes.ibsCbsCst || !input.codes.ibsCbsClassCode) {
      gaps.push("classification");
    }
  }
  return gaps;
}

export function serviceCanBeInvoiced(
  code: ServiceFiscalCodeFields | null | undefined,
): code is ServiceFiscalCodeFields {
  return Boolean(code && NFSE_NATIONAL_TAX_CODE.test(code.nationalTaxCode));
}

export const NFSE_DOCUMENT_STATUSES = [
  "DRAFT",
  "SENT",
  "AUTHORIZED",
  "REJECTED",
  "CANCELED",
  "SUBSTITUTED",
] as const;
export type NfseDocumentStatus = (typeof NFSE_DOCUMENT_STATUSES)[number];

export const LIVE_NFSE_DOCUMENT_STATUSES = [
  "DRAFT",
  "SENT",
  "AUTHORIZED",
] as const satisfies readonly NfseDocumentStatus[];

export const NFSE_DOCUMENT_STATUS = defineStatusVocabulary(
  NFSE_DOCUMENT_STATUSES,
  {
    DRAFT: { label: uiText("Rascunho"), tone: "neutral", glyph: "planned" },
    SENT: { label: uiText("Enviada"), tone: "info", glyph: "waiting" },
    AUTHORIZED: { label: uiText("Autorizada"), tone: "ok", glyph: "done" },
    REJECTED: {
      label: uiText("Rejeitada"),
      tone: "critical",
      glyph: "refused",
    },
    CANCELED: {
      label: uiText("Cancelada"),
      tone: "neutral",
      glyph: "canceled",
    },
    SUBSTITUTED: {
      label: uiText("Substituída"),
      tone: "neutral",
      glyph: "returned",
    },
  },
);

export const NFSE_ACCESS_KEY_PATTERN =
  /^[0-9]{9}[0-9A-Z]{14}[0-9]{22}[0-9A-Z]{4}[0-9]$/;

export function normalizeNfseAccessKey(input: string): string {
  const compact = input.replace(/[\s.\-/]/g, "").toUpperCase();
  return compact.startsWith("NFS") ? compact.slice(3) : compact;
}

export function isNfseAccessKey(value: string): boolean {
  return NFSE_ACCESS_KEY_PATTERN.test(value);
}

export const NFSE_DOCUMENT_SOURCES = ["issued", "linked"] as const;
export type NfseDocumentSource = (typeof NFSE_DOCUMENT_SOURCES)[number];

const base64File = (maxBytes: number, message: string) =>
  z
    .string()
    .min(1)
    .max(Math.ceil((maxBytes * 4) / 3) + 4, message);

export const NFSE_XML_UPLOAD_MAX_BYTES = 512 * 1024;
export const NFSE_PDF_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;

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

export const PrepareNfseInputSchema = z.object({
  billingDocumentId: z.number().int().positive(),
  servicePlace: z.enum(NFSE_SERVICE_PLACES),
  competenceDate: calendarDay,
});
export type PrepareNfseInput = z.infer<typeof PrepareNfseInputSchema>;

export type NfseDpsDraft = {
  environment: NfseEnvironment;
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
    ibsCbsSimplesRegime: NfseIbsCbsSimplesRegime | null;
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
    simplesActivityCode: NfseSimplesActivity | null;
    description: string;
  };
  amounts: { serviceCents: number; unconditionalDiscountCents: number };
  iss: { retention: NfseIssRetention; rateBps: number | null };
  approximateTaxBps: number | null;
  ibsCbs: NfseDpsIbsCbs | null;
};

export type NfseDpsIbsCbs = {
  operationCode: string;
  cst: string;
  classCode: string;
};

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
    ibsCbsSimplesRegime: z
      .enum(NFSE_IBSCBS_SIMPLES_REGIMES)
      .nullable()
      .default(null),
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
    simplesActivityCode: z
      .enum(NFSE_SIMPLES_ACTIVITIES)
      .nullable()
      .default(null),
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
  ibsCbs: z
    .object({
      operationCode: z.string().regex(NFSE_IBSCBS_OPERATION_CODE),
      cst: z.string().regex(NFSE_IBSCBS_CST),
      classCode: z.string().regex(NFSE_IBSCBS_CLASS_CODE),
    })
    .nullable()
    .default(null),
});

export const ConfirmNfseInputSchema = z.object({
  acceptIbsCbsOnTop: z.boolean().optional(),
});
export type ConfirmNfseInput = z.infer<typeof ConfirmNfseInputSchema>;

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

export const NFSE_CLOSE_HELD_REASON_MIN = 15;
export const NFSE_CLOSE_HELD_REASON_MAX = 500;

export const CloseHeldNfseInputSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(
      NFSE_CLOSE_HELD_REASON_MIN,
      "Explique por que o registro está sendo encerrado com pelo menos 15 caracteres",
    )
    .max(
      NFSE_CLOSE_HELD_REASON_MAX,
      "A explicação do encerramento tem no máximo 500 caracteres",
    ),
});
export type CloseHeldNfseInput = z.infer<typeof CloseHeldNfseInputSchema>;
