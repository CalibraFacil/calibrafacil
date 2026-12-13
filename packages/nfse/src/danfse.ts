/**
 * Reads an authorised NFS-e into the fields of its DANFSe (Documento Auxiliar
 * da NFS-e), as Nota Técnica nº 008 v1.03 (2 December 2026) specifies them.
 *
 * Two rules of the note shape this module:
 *   - "Os campos do DANFSe deverão representar o conteúdo das respectivas TAG
 *     XML da NFS-e emitida. Não poderão ser impressas informações que não
 *     constem do arquivo da NFS-e." Every value here is read from the XML of
 *     the note, never from the laboratory's own records.
 *   - "Os campos sem informações no XML devem ser preenchidos com um traço
 *     (-)" (note 14).
 *
 * The descriptions of coded fields are the ones of the official schema
 * (`tiposSimples_v1.02.xsd`). This is the standard DANFSe; the "DANFSe
 * Especial" of the new IBS/CBS taxable events is not produced here.
 */
import { findMunicipalityByCode } from "./municipalities";
import { readNfseElements, xmlNode, xmlText } from "./nfse-xml";

export const DANFSE_EMPTY = "-";

/** The public consultation address the QR code points to (item 2.4.3). */
export const DANFSE_CONSULT_URL =
  "https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=";

export type DanfseParty = {
  taxId: string;
  municipalRegistration: string;
  phone: string;
  name: string;
  municipality: string;
  ibgeAndCep: string;
  address: string;
  email: string;
};

export type DanfseFields = {
  accessKey: string;
  /** `tpAmb = 2`: the header must say "NFS-e SEM VALIDADE JURÍDICA". */
  testEnvironment: boolean;
  consultUrl: string;
  header: {
    /** "Município: Nome / UF"; null when the note must not show it. */
    municipality: string | null;
    generatingEnvironment: string;
    environmentType: string;
  };
  identification: {
    number: string;
    competence: string;
    issuedAt: string;
    dpsNumber: string;
    dpsSeries: string;
    dpsIssuedAt: string;
    emitter: string;
    situation: string;
    purpose: string;
  };
  provider: DanfseParty & {
    simples: string;
    simplesRegime: string;
    simplesIbsCbsRegime: string;
    /** Whether the provider is in the Simples Nacional (its block is shown). */
    inSimples: boolean;
  };
  /** Null: "TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e". */
  customer: DanfseParty | null;
  /** `same`: the recipient is the customer; null: not identified. */
  recipient: DanfseParty | "same" | null;
  intermediary: DanfseParty | null;
  service: {
    taxCodes: string;
    nbs: string;
    place: string;
    taxCodeDescription: string;
    description: string;
  };
  /** Null: "TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN". */
  municipalTax: {
    taxation: string;
    incidencePlace: string;
    specialRegime: string;
    immunity: string;
    suspension: string;
    suspensionProcess: string;
    benefit: string;
    benefitAmount: string;
    adjustments: string;
    unconditionalDiscount: string;
    base: string;
    rate: string;
    retention: string;
    amount: string;
  } | null;
  federalTax: {
    irrf: string;
    socialSecurity: string;
    socialContributions: string;
    /**
     * PIS, COFINS and the retention description: a line printed for notes of
     * a competence up to the end of 2026 (note 7); null after it.
     */
    pisCofins: { pis: string; cofins: string; description: string } | null;
  };
  /** "Tributação IBS / CBS": every field, a dash where the note has none. */
  ibsCbs: {
    cstAndClass: string;
    operation: string;
    baseAdjustments: string;
    base: string;
    rateReductions: string;
    rates: string;
    municipalEffectiveRate: string;
    municipalAmount: string;
    stateEffectiveRate: string;
    stateAmount: string;
    ibsTotal: string;
    cbsRate: string;
    cbsEffectiveRate: string;
    cbsTotal: string;
  };
  /** "Simples Nacional": shown when the provider is in it. */
  simplesNacional: {
    grossRevenue: string;
    ibsRate: string;
    ibsAmount: string;
    cbsRate: string;
    cbsAmount: string;
  };
  totals: {
    service: string;
    unconditionalDiscount: string;
    conditionalDiscount: string;
    retentions: string;
    net: string;
    ibsCbs: string;
    netWithIbsCbs: string;
  };
  /** The parts of "Informações Complementares", joined by pipes when printed. */
  complementaryInformation: string[];
};

const EMITTER: Record<string, string> = {
  "1": "Prestador",
  "2": "Tomador",
  "3": "Intermediário",
};

const SITUATION: Record<string, string> = {
  "100": "NFS-e Gerada",
  "101": "NFS-e de Substituição Gerada",
  "102": "NFS-e de Decisão Judicial",
  "103": "NFS-e Avulsa",
  "107": "NFS-e MEI",
};

const PURPOSE: Record<string, string> = { "0": "NFS-e regular" };

const SIMPLES: Record<string, string> = {
  "1": "Não Optante",
  "2": "Optante - Microempreendedor Individual (MEI)",
  "3": "Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)",
};

const SIMPLES_REGIME: Record<string, string> = {
  "1": "Regime de apuração dos tributos federais e municipal pelo SN",
  "2": "Regime de apuração dos tributos federais pelo SN e ISSQN por fora do SN conforme respectiva legislação municipal do tributo",
  "3": "Regime de apuração dos tributos federais e municipal por fora do SN conforme respectivas legislações federal e municipal de cada tributo",
};

const SPECIAL_REGIME: Record<string, string> = {
  "0": "Nenhum",
  "1": "Ato Cooperado (Cooperativa)",
  "2": "Estimativa",
  "3": "Microempresa Municipal",
  "4": "Notário ou Registrador",
  "5": "Profissional Autônomo",
  "6": "Sociedade de Profissionais",
  "9": "Outros",
};

const ISS_TAXATION: Record<string, string> = {
  "1": "Operação tributável",
  "2": "Imunidade",
  "3": "Exportação de serviço",
  "4": "Não Incidência",
};

const ISS_RETENTION: Record<string, string> = {
  "1": "Não Retido",
  "2": "Retido pelo Tomador",
  "3": "Retido pelo Intermediário",
};

const ISS_IMMUNITY: Record<string, string> = {
  "0": "Imunidade (tipo não informado na nota de origem)",
  "1": "Patrimônio, renda ou serviços, uns dos outros (CF88, Art 150, VI, a)",
  "2": "Templos de qualquer culto (CF88, Art 150, VI, b)",
  "3": "Patrimônio, renda ou serviços dos partidos políticos, inclusive suas fundações, das entidades sindicais dos trabalhadores, das instituições de educação e de assistência social, sem fins lucrativos (CF88, Art 150, VI, c)",
  "4": "Livros, jornais, periódicos e o papel destinado a sua impressão (CF88, Art 150, VI, d)",
  "5": "Fonogramas e videofonogramas musicais produzidos no Brasil (CF88, Art 150, VI, e)",
};

/** The two descriptions item 2.4.5 of the note gives for `tpSusp`. */
const ISS_SUSPENSION: Record<string, string> = {
  "1": "Exigibilidade Suspensa por Decisão Judicial",
  "2": "Exigibilidade Suspensa por Processo Administrativo",
};

const MUNICIPAL_BENEFIT: Record<string, string> = {
  "1": "Isenção",
  "2": "Redução da BC em %",
  "3": "Redução da BC em R$",
  "4": "Alíquota Diferenciada",
};

const PIS_COFINS_RETENTION: Record<string, string> = {
  "0": "PIS/COFINS/CSLL Não Retidos",
  "1": "PIS/COFINS Retidos",
  "2": "PIS/COFINS Não Retidos",
  "3": "PIS/COFINS/CSLL Retidos",
  "4": "PIS/COFINS Retidos, CSLL Não Retido",
  "5": "PIS Retido, COFINS/CSLL Não Retido",
  "6": "COFINS Retido, PIS/CSLL Não Retido",
  "7": "PIS Não Retido, COFINS/CSLL Retidos",
  "8": "PIS/COFINS Não Retidos, CSLL Retido",
  "9": "COFINS Não Retido, PIS/CSLL Retidos",
};

const GENERATING_ENVIRONMENT: Record<string, string> = {
  "1": "Prefeitura",
  "2": "Sistema Nacional da NFS-e",
};

const ENVIRONMENT_TYPE: Record<string, string> = {
  "1": "Produção",
  "2": "Homologação",
};

function described(table: Record<string, string>, code: string | null): string {
  if (code === null) return DANFSE_EMPTY;
  return table[code] ?? code;
}

function orDash(value: string | null | undefined): string {
  return value && value.trim() !== "" ? value.trim() : DANFSE_EMPTY;
}

/** Cuts a text to `max` characters, the last three being "..." (the note's rule). */
export function ellipsis(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 3)}...`;
}

function digits(value: string | null): string {
  return (value ?? "").replace(/\D/g, "");
}

/** `nn.nnn.nnn/nnnn-nn`, `nnn.nnn.nnn-nn`, or the value as it is (a NIF). */
export function formatDanfseTaxId(value: string | null): string {
  if (!value) return DANFSE_EMPTY;
  const raw = value.replace(/[^0-9A-Za-z]/g, "");
  if (raw.length === 14) {
    return `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5, 8)}/${raw.slice(8, 12)}-${raw.slice(12)}`;
  }
  if (/^\d{11}$/.test(raw)) {
    return `${raw.slice(0, 3)}.${raw.slice(3, 6)}.${raw.slice(6, 9)}-${raw.slice(9)}`;
  }
  return value;
}

function formatCep(value: string | null): string | null {
  const cep = digits(value);
  return cep.length === 8
    ? `${cep.slice(0, 2)}.${cep.slice(2, 5)}-${cep.slice(5)}`
    : null;
}

/** `1234.5` (as the XML writes decimals) as `R$ 1.234,50`. */
export function formatDanfseMoney(value: string | null): string {
  if (value === null || !/^-?\d+(\.\d+)?$/.test(value)) return DANFSE_EMPTY;
  const negative = value.startsWith("-");
  const [whole = "0", fraction = ""] = value.replace("-", "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = `${fraction}00`.slice(0, 2);
  return `${negative ? "-" : ""}R$ ${grouped},${cents}`;
}

/** The sum of the decimals that are there, as the XML writes one; null when none is. */
function sumDecimals(values: Array<string | null>): string | null {
  const present = values.filter(
    (value): value is string => value !== null && /^\d+(\.\d+)?$/.test(value),
  );
  if (present.length === 0) return null;
  const cents = present.reduce(
    (sum, value) => sum + Math.round(Number(value) * 100),
    0,
  );
  return (cents / 100).toFixed(2);
}

function formatPercent(value: string | null): string {
  if (value === null || !/^\d+(\.\d+)?$/.test(value)) return DANFSE_EMPTY;
  const [whole = "0", fraction = ""] = value.split(".");
  return `${whole},${`${fraction}00`.slice(0, 2)}%`;
}

/** `AAAA-MM-DD` as `DD/MM/AAAA`. */
function formatDay(value: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  return match ? `${match[3]}/${match[2]}/${match[1]}` : DANFSE_EMPTY;
}

/**
 * `AAAA-MM-DDThh:mm:ss-03:00` as `DD/MM/AAAA hh:mm:ss`: the wall clock the
 * note itself states, not converted to another zone.
 */
function formatInstant(value: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/.exec(
    value ?? "",
  );
  return match
    ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}`
    : DANFSE_EMPTY;
}

function municipalityOf(code: string | null): string | null {
  const municipality = code ? findMunicipalityByCode(code) : null;
  return municipality ? `${municipality.name} / ${municipality.state}` : null;
}

/** `nn.nn.nn`: item, subitem and breakdown of the national tax code. */
function formatNationalTaxCode(code: string | null): string {
  return code && /^\d{6}$/.test(code)
    ? `${code.slice(0, 2)}.${code.slice(2, 4)}.${code.slice(4)}`
    : orDash(code);
}

/** `n.nnnn.nn.nn`. */
function formatNbs(code: string | null): string {
  return code && /^\d{9}$/.test(code)
    ? `${code.slice(0, 1)}.${code.slice(1, 5)}.${code.slice(5, 7)}.${code.slice(7)}`
    : orDash(code);
}

/**
 * One participant of the note. `person` is its element in the DPS; `register`
 * is the same participant as the national system wrote it (the emitter, whose
 * name and address the DPS must not carry: rule E0121).
 */
function party(person: unknown, register: unknown = undefined): DanfseParty {
  const id =
    xmlText(person, "CNPJ") ??
    xmlText(person, "CPF") ??
    xmlText(person, "NIF") ??
    xmlText(register, "CNPJ") ??
    xmlText(register, "CPF");

  const national = xmlNode(person, "end", "endNac");
  const foreign = xmlNode(person, "end", "endExt");
  const registered = xmlNode(register, "enderNac");
  const street = xmlNode(person, "end") ?? registered;

  const code = xmlText(national, "cMun") ?? xmlText(registered, "cMun");
  const cep = formatCep(xmlText(national, "CEP") ?? xmlText(registered, "CEP"));
  const foreignCity = xmlText(foreign, "xCidade");
  const foreignPost = xmlText(foreign, "cEndPost");

  const addressParts = [
    xmlText(street, "xLgr"),
    xmlText(street, "nro"),
    xmlText(street, "xCpl"),
    xmlText(street, "xBairro"),
  ].filter((part): part is string => part !== null);

  return {
    taxId: formatDanfseTaxId(id),
    municipalRegistration: orDash(
      xmlText(person, "IM") ?? xmlText(register, "IM"),
    ),
    phone: orDash(xmlText(person, "fone") ?? xmlText(register, "fone")),
    name: ellipsis(
      orDash(xmlText(person, "xNome") ?? xmlText(register, "xNome")),
      80,
    ),
    municipality: orDash(municipalityOf(code) ?? foreignCity),
    ibgeAndCep:
      code || cep || foreignPost
        ? [code ?? DANFSE_EMPTY, cep ?? foreignPost ?? DANFSE_EMPTY].join(" / ")
        : DANFSE_EMPTY,
    address:
      addressParts.length > 0
        ? ellipsis(addressParts.join(", "), 80)
        : DANFSE_EMPTY,
    email: orDash(xmlText(person, "email") ?? xmlText(register, "email")),
  };
}

function isIdentified(person: unknown): boolean {
  return (
    xmlText(person, "CNPJ") !== null ||
    xmlText(person, "CPF") !== null ||
    xmlText(person, "NIF") !== null ||
    xmlText(person, "xNome") !== null
  );
}

/**
 * "Totais Aproximados dos Tributos" (note 12): always printed, in money, in
 * percentages, as the Simples Nacional rate, or with dashes when the emitter
 * declared none.
 */
function approximateTaxes(dps: unknown): string {
  const total = xmlNode(dps, "valores", "trib", "totTrib");
  const simples = xmlText(total, "pTotTribSN");
  if (simples !== null) {
    return `Alíquota no Simples Nacional: ${formatPercent(simples)}`;
  }
  const money = xmlNode(total, "vTotTrib");
  const percent = xmlNode(total, "pTotTrib");
  const values = money
    ? [
        formatDanfseMoney(xmlText(money, "vTotTribFed")),
        formatDanfseMoney(xmlText(money, "vTotTribEst")),
        formatDanfseMoney(xmlText(money, "vTotTribMun")),
      ]
    : percent
      ? [
          formatPercent(xmlText(percent, "pTotTribFed")),
          formatPercent(xmlText(percent, "pTotTribEst")),
          formatPercent(xmlText(percent, "pTotTribMun")),
        ]
      : [DANFSE_EMPTY, DANFSE_EMPTY, DANFSE_EMPTY];
  return `Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: ${values[0]}; Estaduais: ${values[1]}; Municipais: ${values[2]}`;
}

/** The fields of the DANFSe of an NFS-e XML; null when the text is not one. */
export function readDanfseFields(nfseXml: string): DanfseFields | null {
  const elements = readNfseElements(nfseXml);
  if (!elements) return null;
  const { info, dps } = elements;

  const id = typeof info["@_Id"] === "string" ? info["@_Id"] : "";
  const accessKey = id.startsWith("NFS") ? id.slice(3) : id;
  const emit = xmlNode(info, "emit");
  const prest = xmlNode(dps, "prest");
  const toma = xmlNode(dps, "toma");
  const dest = xmlNode(dps, "dest");
  const interm = xmlNode(dps, "interm");
  const values = xmlNode(info, "valores");
  const dpsValues = xmlNode(dps, "valores");
  const tribMun = xmlNode(dpsValues, "trib", "tribMun");
  const tribFed = xmlNode(dpsValues, "trib", "tribFed");
  const service = xmlNode(dps, "serv", "cServ");
  const discounts = xmlNode(dpsValues, "vDescCondIncond");

  const nationalTaxCode = xmlText(service, "cTribNac");
  const municipalTaxCode = xmlText(service, "cTribMun");
  const emitterKind = xmlText(dps, "tpEmit");
  const simplesOption = xmlText(prest, "regTrib", "opSimpNac");

  // The municipality of the emitter is not shown when the national tax item
  // is 99 (the note's own rule for the header).
  const emitterState = xmlText(emit, "enderNac", "UF");
  const emitterCity = xmlText(info, "xLocEmi");
  const headerMunicipality =
    emitterCity && !(nationalTaxCode ?? "").startsWith("99")
      ? `Município: ${emitterCity}${emitterState ? ` / ${emitterState}` : ""}`
      : null;

  const placeCode = xmlText(dps, "serv", "locPrest", "cLocPrestacao");
  const placeCountry = xmlText(dps, "serv", "locPrest", "cPaisPrestacao");
  const place = [
    municipalityOf(placeCode) ?? xmlText(info, "xLocPrestacao"),
    placeCountry ?? (placeCode ? "BR" : null),
  ]
    .filter(Boolean)
    .join(" / ");

  const incidenceCode = xmlText(info, "cLocIncid");
  const incidence = [
    municipalityOf(incidenceCode) ?? xmlText(info, "xLocIncid"),
    xmlText(tribMun, "cPaisResult") ?? (incidenceCode ? "BR" : null),
  ]
    .filter(Boolean)
    .join(" / ");

  // The IBS/CBS the national system computed (`infNFSe/IBSCBS`) and what the
  // emitter declared (`infDPS/IBSCBS`). Absent on most notes of a Simples
  // Nacional provider: every field then shows a dash.
  const ibs = xmlNode(info, "IBSCBS");
  const ibsValues = xmlNode(ibs, "valores");
  const ibsTotals = xmlNode(ibs, "totCIBS");
  const declared = xmlNode(dps, "IBSCBS");
  const declaredTax =
    xmlNode(declared, "valores", "trib", "gIBSCBS") ??
    xmlNode(declared, "valores", "trib");
  const joined = (parts: Array<string | null>) =>
    parts.some((part) => part !== null)
      ? parts.map((part) => part ?? DANFSE_EMPTY).join(" / ")
      : DANFSE_EMPTY;
  const ibsTotal = xmlText(ibsTotals, "gIBS", "vIBSTot");
  const cbsTotal = xmlText(ibsTotals, "gCBS", "vCBS");
  const percentOrNull = (value: string | null) =>
    value === null ? null : formatPercent(value);

  const pisCofins = xmlNode(tribFed, "piscofins");
  const pisCofinsRetained = xmlText(pisCofins, "tpRetPisCofins") === "1";

  const net = xmlText(values, "vLiq");
  const complementary = [
    ["Inf. Cont.", xmlText(dps, "serv", "infoCompl", "xInfComp")],
    ["NFS-e Subst.", xmlText(dps, "subst", "chSubstda")],
    ["Doc. Tec.", xmlText(dps, "serv", "infoCompl", "idDocTec")],
    ["Doc. Ref.", xmlText(dps, "serv", "infoCompl", "docRef")],
    ["Núm. Ped.", xmlText(dps, "serv", "infoCompl", "xPed")],
    ["Inf. A. T. Mun.", xmlText(info, "xOutInf")],
  ]
    .filter((entry): entry is [string, string] => entry[1] !== null)
    .map(([label, value]) => `${label}: ${value}`);

  return {
    accessKey,
    testEnvironment: xmlText(dps, "tpAmb") === "2",
    consultUrl: `${DANFSE_CONSULT_URL}${accessKey}`,
    header: {
      municipality: headerMunicipality,
      generatingEnvironment: described(
        GENERATING_ENVIRONMENT,
        xmlText(info, "ambGer"),
      ),
      environmentType: described(ENVIRONMENT_TYPE, xmlText(dps, "tpAmb")),
    },
    identification: {
      number: orDash(xmlText(info, "nNFSe")),
      competence: formatDay(xmlText(dps, "dCompet")),
      issuedAt: formatInstant(xmlText(info, "dhProc")),
      dpsNumber: orDash(xmlText(dps, "nDPS")),
      dpsSeries: orDash(xmlText(dps, "serie")),
      dpsIssuedAt: formatInstant(xmlText(dps, "dhEmi")),
      emitter: described(EMITTER, emitterKind),
      situation: ellipsis(described(SITUATION, xmlText(info, "cStat")), 40),
      purpose: ellipsis(described(PURPOSE, xmlText(dps, "finNFSe")), 40),
    },
    provider: {
      // The provider that issues is the note's emitter: its name and address
      // are in `emit`, where the national system wrote them.
      ...party(prest, emitterKind === "1" ? emit : undefined),
      simples: ellipsis(described(SIMPLES, simplesOption), 40),
      simplesRegime: ellipsis(
        described(SIMPLES_REGIME, xmlText(prest, "regTrib", "regApTribSN")),
        80,
      ),
      simplesIbsCbsRegime: orDash(xmlText(prest, "regTrib", "regApIBSCBSSN")),
      inSimples: simplesOption === "2" || simplesOption === "3",
    },
    customer: isIdentified(toma) ? party(toma) : null,
    recipient:
      xmlText(dps, "indDest") === "0"
        ? "same"
        : isIdentified(dest)
          ? party(dest)
          : null,
    intermediary: isIdentified(interm) ? party(interm) : null,
    service: {
      taxCodes: [
        formatNationalTaxCode(nationalTaxCode),
        municipalTaxCode ?? DANFSE_EMPTY,
      ].join(" / "),
      nbs: formatNbs(xmlText(service, "cNBS")),
      place: orDash(place),
      taxCodeDescription: ellipsis(
        orDash(xmlText(info, "xTribMun") ?? xmlText(info, "xTribNac")),
        170,
      ),
      description: ellipsis(orDash(xmlText(service, "xDescServ")), 1300),
    },
    municipalTax: tribMun
      ? {
          taxation: described(ISS_TAXATION, xmlText(tribMun, "tribISSQN")),
          incidencePlace: orDash(incidence),
          specialRegime: described(
            SPECIAL_REGIME,
            xmlText(prest, "regTrib", "regEspTrib"),
          ),
          immunity: ellipsis(
            described(ISS_IMMUNITY, xmlText(tribMun, "tpImunidade")),
            40,
          ),
          suspension: ellipsis(
            described(ISS_SUSPENSION, xmlText(tribMun, "exigSusp", "tpSusp")),
            40,
          ),
          suspensionProcess: orDash(xmlText(tribMun, "exigSusp", "nProcesso")),
          benefit: described(MUNICIPAL_BENEFIT, xmlText(values, "tpBM")),
          benefitAmount: formatDanfseMoney(
            xmlText(values, "vCalcBM") ?? xmlText(tribMun, "BM", "vRedBCBM"),
          ),
          adjustments: formatDanfseMoney(
            xmlText(values, "vCalcAjusteBCISSQN") ??
              xmlText(dpsValues, "vAjusteBC", "vAjusteBCISSQN"),
          ),
          unconditionalDiscount: formatDanfseMoney(
            xmlText(discounts, "vDescIncond"),
          ),
          base: formatDanfseMoney(xmlText(values, "vBC")),
          rate: formatPercent(xmlText(values, "pAliqAplic")),
          retention: described(ISS_RETENTION, xmlText(tribMun, "tpRetISSQN")),
          amount: formatDanfseMoney(xmlText(values, "vISSQN")),
        }
      : null,
    federalTax: {
      irrf: formatDanfseMoney(xmlText(tribFed, "vRetIRRF")),
      socialSecurity: formatDanfseMoney(xmlText(tribFed, "vRetCP")),
      // With PIS/COFINS retained (`tpRetPisCofins = 1`) this is the sum of
      // CSLL, PIS and COFINS and the two "own debit" fields are zero.
      socialContributions: formatDanfseMoney(
        pisCofinsRetained
          ? sumDecimals([
              xmlText(tribFed, "vRetCSLL"),
              xmlText(pisCofins, "vPis"),
              xmlText(pisCofins, "vCofins"),
            ])
          : xmlText(tribFed, "vRetCSLL"),
      ),
      pisCofins:
        (xmlText(dps, "dCompet") ?? "") <= "2026-12-31"
          ? {
              pis: formatDanfseMoney(
                pisCofinsRetained ? "0.00" : xmlText(pisCofins, "vPis"),
              ),
              cofins: formatDanfseMoney(
                pisCofinsRetained ? "0.00" : xmlText(pisCofins, "vCofins"),
              ),
              description: described(
                PIS_COFINS_RETENTION,
                xmlText(pisCofins, "tpRetPisCofins"),
              ),
            }
          : null,
    },
    ibsCbs: {
      cstAndClass: joined([
        xmlText(declaredTax, "CST"),
        xmlText(declaredTax, "cClassTrib"),
      ]),
      operation: joined([
        xmlText(declared, "cIndOp"),
        xmlText(ibs, "cLocalidadeIncid"),
        municipalityOf(xmlText(ibs, "cLocalidadeIncid")) ??
          xmlText(ibs, "xLocalidadeIncid"),
      ]),
      baseAdjustments: formatDanfseMoney(
        xmlText(ibsValues, "vCalcAjusteBCIBSCBS"),
      ),
      base: formatDanfseMoney(xmlText(ibsValues, "vBC")),
      rateReductions: joined([
        percentOrNull(xmlText(ibsValues, "uf", "pRedAliqUF")),
        percentOrNull(xmlText(ibsValues, "mun", "pRedAliqMun")),
        percentOrNull(xmlText(ibsValues, "fed", "pRedAliqCBS")),
      ]),
      rates: joined([
        percentOrNull(xmlText(ibsValues, "uf", "pIBSUF")),
        percentOrNull(xmlText(ibsValues, "mun", "pIBSMun")),
      ]),
      municipalEffectiveRate: formatPercent(
        xmlText(ibsValues, "mun", "pAliqEfetMun"),
      ),
      municipalAmount: formatDanfseMoney(
        xmlText(ibsTotals, "gIBS", "gIBSMunTot", "vIBSMun"),
      ),
      stateEffectiveRate: formatPercent(
        xmlText(ibsValues, "uf", "pAliqEfetUF"),
      ),
      stateAmount: formatDanfseMoney(
        xmlText(ibsTotals, "gIBS", "gIBSUFTot", "vIBSUF"),
      ),
      ibsTotal: formatDanfseMoney(ibsTotal),
      cbsRate: formatPercent(xmlText(ibsValues, "fed", "pCBS")),
      cbsEffectiveRate: formatPercent(
        xmlText(ibsValues, "fed", "pAliqEfetCBS"),
      ),
      cbsTotal: formatDanfseMoney(cbsTotal),
    },
    simplesNacional: {
      grossRevenue: formatDanfseMoney(xmlText(ibsValues, "vReceitaBrutaSN")),
      ibsRate: formatPercent(xmlText(ibsTotals, "gTribSN", "pIBSSN")),
      ibsAmount: formatDanfseMoney(xmlText(ibsTotals, "gTribSN", "vIBSSN")),
      cbsRate: formatPercent(xmlText(ibsTotals, "gTribSN", "pCBSSN")),
      cbsAmount: formatDanfseMoney(xmlText(ibsTotals, "gTribSN", "vCBSSN")),
    },
    totals: {
      service: formatDanfseMoney(xmlText(dpsValues, "vServPrest", "vServ")),
      unconditionalDiscount: formatDanfseMoney(
        xmlText(discounts, "vDescIncond"),
      ),
      conditionalDiscount: formatDanfseMoney(xmlText(discounts, "vDescCond")),
      retentions: formatDanfseMoney(xmlText(values, "vTotalRet")),
      net: formatDanfseMoney(net),
      ibsCbs:
        ibsTotal !== null && cbsTotal !== null
          ? formatDanfseMoney(sumDecimals([ibsTotal, cbsTotal]))
          : DANFSE_EMPTY,
      // Without the IBS/CBS group in the DPS, this field shows `vLiq`.
      netWithIbsCbs: formatDanfseMoney(xmlText(ibsTotals, "vTotNF") ?? net),
    },
    complementaryInformation: [...complementary, approximateTaxes(dps)],
  };
}
