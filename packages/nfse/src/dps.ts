import {
  nfseCompetenceRequiresIbsCbs,
  simplesActivityMismatch,
  type NfseDpsIbsCbs,
  type NfseEnvironment,
  type NfseIbsCbsSimplesRegime,
  type NfseIssRetention,
  type NfseSimplesActivity,
  type NfseSimplesOption,
  type NfseSimplesTaxRegime,
  type NfseSpecialTaxRegime,
} from "@calibra-facil/schemas";
import { isValidCnpj, normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { bpsToPercent, centsToDecimal } from "./money";
import { findMunicipalityByCode } from "./municipalities";
import { NFSE_NAMESPACE } from "./nfse-xml";
import type { NfseCredential } from "./credential";
import { DPS_READINGS_BEFORE_RELEASE, type DpsReadings } from "./dps-readings";
import {
  DPS_SIGNATURE_PROFILE,
  signEnveloped,
  verifyEnveloped,
  type SignatureProfile,
} from "./signature";
import { el, field, type XmlElement } from "./xml";

export const DPS_LAYOUT_VERSION = "1.02";

export const DPS_APPLICATION_VERSION = "CalibraFacil-1";

export type DpsCustomerAddress = {
  municipalityCode: string;
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  neighbourhood: string;
};

export type DpsInput = {
  environment: NfseEnvironment;
  issuedAt: Date;
  series: number;
  number: number;
  competenceDate: string;
  provider: {
    cnpj: string;
    municipalityCode: string;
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
    address: DpsCustomerAddress | null;
    email: string | null;
  };
  service: {
    placeMunicipalityCode: string;
    nationalTaxCode: string;
    municipalTaxCode: string | null;
    nbsCode: string | null;
    simplesActivityCode: NfseSimplesActivity | null;
    description: string;
  };
  amounts: {
    serviceCents: number;
    unconditionalDiscountCents: number;
  };
  iss: {
    retention: NfseIssRetention;
    rateBps: number | null;
  };
  approximateTaxBps: number | null;
  ibsCbs: NfseDpsIbsCbs | null;
  readings?: DpsReadings;
};

export const DPS_PROBLEMS = [
  "provider_cnpj_invalid",
  "provider_not_in_simples",
  "provider_municipality_unknown",
  "simples_regime_missing",
  "series_out_of_range",
  "number_invalid",
  "competence_date_invalid",
  "competence_after_issue",
  "competence_requires_ibscbs",
  "nbs_required_with_ibscbs",
  "ibscbs_operation_invalid",
  "ibscbs_classification_invalid",
  "ibscbs_simples_regime_missing",
  "simples_activity_missing",
  "simples_activity_mismatch",
  "customer_tax_id_invalid",
  "customer_name_missing",
  "customer_address_incomplete",
  "customer_address_required_for_retention",
  "place_municipality_unknown",
  "national_tax_code_invalid",
  "description_missing",
  "amount_not_positive",
  "discount_exceeds_amount",
  "retention_rate_missing",
  "retention_not_allowed_for_mei",
  "retention_outside_incidence",
] as const;
export type DpsProblem = (typeof DPS_PROBLEMS)[number];

export const DPS_PROBLEM_MESSAGES: Record<DpsProblem, string> = {
  provider_cnpj_invalid: "O CNPJ do laboratório (emitente) é inválido.",
  provider_not_in_simples:
    "Esta versão emite NFS-e apenas para prestadores do Simples Nacional (MEI ou ME/EPP). Um prestador não optante precisa destacar IBS e CBS na nota, o que ainda não é feito aqui: emita pelo emissor nacional e vincule a nota.",
  provider_municipality_unknown:
    "O código IBGE do município do laboratório não existe na tabela nacional.",
  simples_regime_missing:
    "Falta o regime de apuração do Simples Nacional (ME/EPP) nas configurações da NFS-e.",
  series_out_of_range: "A série da DPS deve ficar entre 1 e 49999.",
  number_invalid: "O número da DPS é inválido.",
  competence_date_invalid: "A data de competência é inválida.",
  competence_after_issue:
    "A data de competência não pode ser posterior à data de emissão.",
  competence_requires_ibscbs:
    "A partir da data de competência 01/01/2027, a NFS-e de um optante do Simples Nacional precisa declarar IBS e CBS, e faltam dados para isso. Complete os campos de IBS e CBS em Configurações → NFS-e, ou emita esta nota pelo Emissor Nacional e depois use \"Vincular NFS-e\" neste documento.",
  nbs_required_with_ibscbs:
    "Uma nota que declara IBS e CBS precisa do código NBS do serviço. Informe-o nos códigos fiscais do serviço, em Configurações → NFS-e.",
  ibscbs_operation_invalid:
    "O indicador da operação do IBS e da CBS tem 6 dígitos. Confira os códigos fiscais do serviço.",
  ibscbs_classification_invalid:
    "A situação tributária do IBS e da CBS tem 3 dígitos e a classificação tributária tem 6, começando pelos 3 da situação. Confira os códigos fiscais do serviço.",
  ibscbs_simples_regime_missing:
    "Falta a forma de pagar o IBS e a CBS no Simples Nacional (ME/EPP), que o sistema nacional passa a exigir. Escolha-a com o contador em Configurações → NFS-e.",
  simples_activity_missing:
    "Falta a atividade do Simples Nacional do serviço (ME/EPP), que o sistema nacional passa a exigir. Informe-a nos códigos fiscais do serviço, em Configurações → NFS-e.",
  simples_activity_mismatch:
    "A atividade do Simples Nacional não combina com o código de tributação nacional do serviço. Confira os códigos fiscais do serviço com o contador.",
  customer_tax_id_invalid:
    "O CNPJ ou CPF do cliente está em branco ou é inválido.",
  customer_name_missing:
    "A razão social (ou o nome) do cliente está em branco.",
  customer_address_incomplete:
    "O endereço do cliente está incompleto: são necessários CEP, logradouro, número, bairro e um município reconhecido.",
  customer_address_required_for_retention:
    "Com retenção do ISS pelo tomador, o endereço completo do cliente é obrigatório na nota.",
  place_municipality_unknown:
    "O município do local da prestação não existe na tabela nacional.",
  national_tax_code_invalid:
    "O código de tributação nacional do serviço é inválido.",
  description_missing: "A descrição do serviço está em branco.",
  amount_not_positive: "O valor do serviço deve ser maior que zero.",
  discount_exceeds_amount:
    "O desconto não pode ser maior ou igual ao valor do serviço.",
  retention_rate_missing:
    "Com retenção do ISS pelo tomador, a alíquota do ISS do serviço é obrigatória (a alíquota efetiva do prestador do Simples Nacional).",
  retention_not_allowed_for_mei:
    "O MEI não informa retenção nem alíquota do ISS na nota.",
  retention_outside_incidence:
    "O ISS deste serviço é devido no município do laboratório, e o cliente fica em outro município. O sistema nacional recusa a retenção pelo tomador nesse caso: nos códigos fiscais do serviço, use ISS não retido, ou confirme a classificação com o contador.",
};

export const PROVIDER_INCIDENCE_TAX_CODES: readonly string[] = [
  "080201",
  "140101",
  "140201",
  "170901",
];

const SIMPLES_OPTION_CODE: Record<NfseSimplesOption, string> = {
  not_optant: "1",
  mei: "2",
  me_epp: "3",
};

const SIMPLES_TAX_REGIME_CODE: Record<NfseSimplesTaxRegime, string> = {
  all_inside_simples: "1",
  federal_inside_iss_outside: "2",
  all_outside_simples: "3",
};

const SPECIAL_TAX_REGIME_CODE: Record<NfseSpecialTaxRegime, string> = {
  none: "0",
  cooperative: "1",
  estimate: "2",
  municipal_microenterprise: "3",
  notary: "4",
  autonomous_professional: "5",
  professional_society: "6",
  other: "9",
};

const TAXED_IN_FULL_CST = "000";

const IBSCBS_SIMPLES_REGIME_CODE: Record<NfseIbsCbsSimplesRegime, string> = {
  inside_simples: "1",
  cbs_inside_ibs_regular: "2",
  outside_simples: "3",
};

const ISS_RETENTION_CODE: Record<NfseIssRetention, string> = {
  not_retained: "1",
  retained_by_customer: "2",
};

function digits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

function isValidCpf(value: string): boolean {
  if (!/^\d{11}$/.test(value) || /^(\d)\1{10}$/.test(value)) return false;
  const check = (length: number) => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(value[index]) * (length + 1 - index);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(value[9]) && check(10) === Number(value[10]);
}

export function customerRegistration(
  taxId: string | null | undefined,
): { kind: "CNPJ" | "CPF"; value: string } | null {
  const cnpj = normalizeCnpj(taxId);
  if (cnpj.length === 14 && isValidCnpj(cnpj)) {
    return { kind: "CNPJ", value: cnpj };
  }
  const cpf = digits(taxId);
  if (isValidCpf(cpf)) return { kind: "CPF", value: cpf };
  return null;
}

function phoneOrNull(value: string | null): string | null {
  const phone = digits(value);
  return phone.length >= 6 && phone.length <= 20 ? phone : null;
}

function emailOrNull(value: string | null): string | null {
  const email = (value ?? "").trim();
  return /^[^\s@]+@[^\s@]+$/.test(email) && email.length <= 80 ? email : null;
}

function addressIsComplete(address: DpsCustomerAddress): boolean {
  return (
    findMunicipalityByCode(address.municipalityCode) !== null &&
    /^\d{8}$/.test(digits(address.cep)) &&
    address.street.trim() !== "" &&
    address.number.trim() !== "" &&
    address.neighbourhood.trim() !== ""
  );
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function findDpsProblems(input: DpsInput): DpsProblem[] {
  const problems: DpsProblem[] = [];
  const { provider, customer, service, amounts, iss } = input;

  if (!isValidCnpj(provider.cnpj)) problems.push("provider_cnpj_invalid");
  if (provider.simplesOption === "not_optant") {
    problems.push("provider_not_in_simples");
  }
  if (!findMunicipalityByCode(provider.municipalityCode)) {
    problems.push("provider_municipality_unknown");
  }
  if (provider.simplesOption === "me_epp" && !provider.simplesTaxRegime) {
    problems.push("simples_regime_missing");
  }
  if (
    !Number.isInteger(input.series) ||
    input.series < 1 ||
    input.series > 49999
  ) {
    problems.push("series_out_of_range");
  }
  if (!Number.isSafeInteger(input.number) || input.number < 1) {
    problems.push("number_invalid");
  }
  if (
    !DAY.test(input.competenceDate) ||
    Number.isNaN(new Date(`${input.competenceDate}T00:00:00Z`).getTime())
  ) {
    problems.push("competence_date_invalid");
  } else {
    if (input.competenceDate > labDay(input.issuedAt)) {
      problems.push("competence_after_issue");
    }
    if (
      nfseCompetenceRequiresIbsCbs(input.competenceDate) &&
      input.ibsCbs === null
    ) {
      problems.push("competence_requires_ibscbs");
    }
  }
  if (input.ibsCbs !== null) {
    if (!service.nbsCode || !/^\d{9}$/.test(service.nbsCode)) {
      problems.push("nbs_required_with_ibscbs");
    }
    if (!/^\d{6}$/.test(input.ibsCbs.operationCode)) {
      problems.push("ibscbs_operation_invalid");
    }
    if (
      !/^\d{3}$/.test(input.ibsCbs.cst) ||
      !/^\d{6}$/.test(input.ibsCbs.classCode) ||
      !input.ibsCbs.classCode.startsWith(input.ibsCbs.cst)
    ) {
      problems.push("ibscbs_classification_invalid");
    }
  }
  if (provider.simplesOption === "me_epp" && readingsOf(input).simplesFields) {
    if (!provider.ibsCbsSimplesRegime) {
      problems.push("ibscbs_simples_regime_missing");
    }
    if (!service.simplesActivityCode) {
      problems.push("simples_activity_missing");
    } else if (
      simplesActivityMismatch(
        service.nationalTaxCode,
        service.simplesActivityCode,
      )
    ) {
      problems.push("simples_activity_mismatch");
    }
  }

  if (!customerRegistration(customer.taxId)) {
    problems.push("customer_tax_id_invalid");
  }
  if (customer.name.trim() === "") problems.push("customer_name_missing");
  if (customer.address && !addressIsComplete(customer.address)) {
    problems.push("customer_address_incomplete");
  }
  if (iss.retention === "retained_by_customer") {
    if (provider.simplesOption === "mei") {
      problems.push("retention_not_allowed_for_mei");
    }
    if (!customer.address) {
      problems.push("customer_address_required_for_retention");
    }
    if (iss.rateBps === null && provider.simplesOption !== "mei") {
      problems.push("retention_rate_missing");
    }
    if (
      customer.address &&
      PROVIDER_INCIDENCE_TAX_CODES.includes(service.nationalTaxCode) &&
      customer.address.municipalityCode !== provider.municipalityCode
    ) {
      problems.push("retention_outside_incidence");
    }
  }

  if (!findMunicipalityByCode(service.placeMunicipalityCode)) {
    problems.push("place_municipality_unknown");
  }
  if (!/^\d{6}$/.test(service.nationalTaxCode)) {
    problems.push("national_tax_code_invalid");
  }
  if (service.description.trim() === "") problems.push("description_missing");
  if (
    !Number.isSafeInteger(amounts.serviceCents) ||
    amounts.serviceCents <= 0
  ) {
    problems.push("amount_not_positive");
  } else if (
    amounts.unconditionalDiscountCents < 0 ||
    amounts.unconditionalDiscountCents >= amounts.serviceCents
  ) {
    problems.push("discount_exceeds_amount");
  }
  return problems;
}

function readingsOf(input: DpsInput): DpsReadings {
  return input.readings ?? DPS_READINGS_BEFORE_RELEASE;
}

function declaresSimplesFields(input: DpsInput): boolean {
  return (
    input.provider.simplesOption === "me_epp" &&
    readingsOf(input).simplesFields
  );
}

function labDay(instant: Date): string {
  return new Date(instant.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export function formatDpsInstant(instant: Date): string {
  const local = new Date(instant.getTime() - 3 * 3_600_000).toISOString();
  return `${local.slice(0, 19)}-03:00`;
}

export function dpsIdOf(params: {
  municipalityCode: string;
  providerCnpj: string;
  series: number;
  number: number;
}): string {
  return [
    "DPS",
    params.municipalityCode,
    "2",
    normalizeCnpj(params.providerCnpj),
    String(params.series).padStart(5, "0"),
    String(params.number).padStart(15, "0"),
  ].join("");
}

function truncate(value: string, max: number): string {
  const points = Array.from(value.trim().replace(/[ \t]+/g, " "));
  return points.length <= max
    ? points.join("")
    : `${points.slice(0, max - 1).join("")}…`;
}

function statesIssRate(input: DpsInput): boolean {
  return (
    input.provider.simplesOption === "me_epp" &&
    input.provider.simplesTaxRegime === "all_inside_simples" &&
    input.iss.retention === "retained_by_customer" &&
    input.iss.rateBps !== null
  );
}

export function buildInfDps(input: DpsInput): XmlElement {
  const problems = findDpsProblems(input);
  if (problems.length > 0) {
    throw new Error(`The DPS input has problems: ${problems.join(", ")}`);
  }
  const { provider, customer, service, amounts, iss } = input;
  const registration = customerRegistration(customer.taxId);
  if (!registration) throw new Error("customer registration missing");
  const cnpj = normalizeCnpj(provider.cnpj);
  const id = dpsIdOf({
    municipalityCode: provider.municipalityCode,
    providerCnpj: cnpj,
    series: input.series,
    number: input.number,
  });

  const address = customer.address
    ? el("end", [
        el("endNac", [
          el("cMun", customer.address.municipalityCode),
          el("CEP", digits(customer.address.cep)),
        ]),
        el("xLgr", truncate(customer.address.street, 255)),
        el("nro", truncate(customer.address.number, 60)),
        field(
          "xCpl",
          customer.address.complement
            ? truncate(customer.address.complement, 156)
            : null,
        ),
        el("xBairro", truncate(customer.address.neighbourhood, 60)),
      ])
    : null;

  const totalTaxes =
    input.approximateTaxBps !== null && provider.simplesOption === "me_epp"
      ? el("pTotTribSN", bpsToPercent(input.approximateTaxBps))
      : el("indTotTrib", "0");

  return el(
    "infDPS",
    [
      el("tpAmb", input.environment === "production" ? "1" : "2"),
      el("dhEmi", formatDpsInstant(input.issuedAt)),
      el("verAplic", DPS_APPLICATION_VERSION),
      el("serie", String(input.series)),
      el("nDPS", String(input.number)),
      el("dCompet", input.competenceDate),
      el("tpEmit", "1"),
      el("finNFSe", "0"),
      el("cLocEmi", provider.municipalityCode),
      el("prest", [
        el("CNPJ", cnpj),
        field("IM", provider.municipalRegistration),
        field("fone", phoneOrNull(provider.phone)),
        field("email", emailOrNull(provider.email)),
        el("regTrib", [
          el("opSimpNac", SIMPLES_OPTION_CODE[provider.simplesOption]),
          provider.simplesOption === "me_epp" && provider.simplesTaxRegime
            ? el(
                "regApTribSN",
                SIMPLES_TAX_REGIME_CODE[provider.simplesTaxRegime],
              )
            : null,
          declaresSimplesFields(input) && provider.ibsCbsSimplesRegime
            ? el(
                "regApIBSCBSSN",
                IBSCBS_SIMPLES_REGIME_CODE[provider.ibsCbsSimplesRegime],
              )
            : null,
          el("regEspTrib", SPECIAL_TAX_REGIME_CODE[provider.specialTaxRegime]),
        ]),
      ]),
      el("toma", [
        el(registration.kind, registration.value),
        el("xNome", truncate(customer.name, 300)),
        address,
        field("email", emailOrNull(customer.email)),
      ]),
      el("indDest", "0"),
      el("serv", [
        el("locPrest", [el("cLocPrestacao", service.placeMunicipalityCode)]),
        el("cServ", [
          el("cTribNac", service.nationalTaxCode),
          field("cTribMun", service.municipalTaxCode),
          field("cNBS", service.nbsCode),
          declaresSimplesFields(input)
            ? field("cAtvSN", service.simplesActivityCode)
            : null,
          el("xDescServ", truncate(service.description, 2000)),
        ]),
      ]),
      el("valores", [
        el("vServPrest", [el("vServ", centsToDecimal(amounts.serviceCents))]),
        amounts.unconditionalDiscountCents > 0
          ? el("vDescCondIncond", [
              el(
                "vDescIncond",
                centsToDecimal(amounts.unconditionalDiscountCents),
              ),
            ])
          : null,
        el("trib", [
          el("tribMun", [
            el("tribISSQN", "1"),
            el("tpRetISSQN", ISS_RETENTION_CODE[iss.retention]),
            statesIssRate(input) && iss.rateBps !== null
              ? el("pAliq", bpsToPercent(iss.rateBps))
              : null,
          ]),
          el("totTrib", [totalTaxes]),
        ]),
      ]),
      input.ibsCbs
        ? el("IBSCBS", [
            el("cIndOp", input.ibsCbs.operationCode),
            el("valores", [
              el("trib", [
                el("CST", input.ibsCbs.cst),
                el("cClassTrib", input.ibsCbs.classCode),
                readingsOf(input).emptyClassGroup &&
                input.ibsCbs.cst === TAXED_IN_FULL_CST
                  ? el("gIBSCBS")
                  : null,
              ]),
            ]),
          ])
        : null,
    ],
    { Id: id },
  );
}

export type SignedDps = {
  dpsId: string;
  xml: string;
};

export function buildSignedDps(
  input: DpsInput,
  credential: Pick<NfseCredential, "privateKey" | "certificateBase64">,
  profile: SignatureProfile = DPS_SIGNATURE_PROFILE,
): SignedDps {
  const infDps = buildInfDps(input);
  const signed = signEnveloped({
    root: { name: "DPS", attributes: { versao: DPS_LAYOUT_VERSION } },
    namespace: NFSE_NAMESPACE,
    signed: infDps,
    credential,
    profile,
  });
  return { dpsId: infDps.attributes.Id ?? "", xml: signed.xml };
}

export function verifyDpsSignature(
  xml: string,
  profile: SignatureProfile = DPS_SIGNATURE_PROFILE,
): boolean {
  const certificate = /<X509Certificate>([^<]+)<\/X509Certificate>/.exec(xml);
  if (!certificate?.[1]) return false;
  const lines = certificate[1].replace(/\s+/g, "").match(/.{1,64}/g) ?? [];
  const certificatePem = [
    "-----BEGIN CERTIFICATE-----",
    ...lines,
    "-----END CERTIFICATE-----",
    "",
  ].join("\n");
  try {
    return verifyEnveloped({
      xml,
      signedName: "infDPS",
      namespace: NFSE_NAMESPACE,
      certificatePem,
      profile,
    });
  } catch {
    return false;
  }
}
