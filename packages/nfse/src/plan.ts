import type {
  NfseIbsCbsServiceCodes,
  NfseIssRetention,
} from "@calibra-facil/schemas";

export type NfseServiceCodes = NfseIbsCbsServiceCodes & {
  nationalTaxCode: string;
  municipalTaxCode: string | null;
  issRateBps: number | null;
  issRetention: NfseIssRetention;
};

export type NfseBillingLine = {
  itemId: number;
  description: string;
  quantity: number;
  totalCents: number;
  isMaterial: boolean;
  held: boolean;
  codes: NfseServiceCodes | null;
};

export const NFSE_PLAN_BLOCKERS = [
  "nothing_to_invoice",
  "material_lines",
  "lines_without_codes",
  "discount_with_mixed_codes",
  "amount_not_positive",
  "negative_lines",
  "total_mismatch",
] as const;
export type NfsePlanBlockerCode = (typeof NFSE_PLAN_BLOCKERS)[number];

export type NfsePlanBlocker = {
  code: NfsePlanBlockerCode;
  message: string;
  itemIds: number[];
};

export const NFSE_PLAN_BLOCKER_MESSAGES: Record<NfsePlanBlockerCode, string> = {
  nothing_to_invoice:
    "Todas as linhas deste documento já têm NFS-e (em rascunho, enviada ou autorizada).",
  material_lines:
    "Este documento tem linhas de material ou peça. Peças e partes aplicadas em manutenção ou conserto ficam sujeitas ao ICMS e vão em nota de mercadoria (NF-e), não na NFS-e, e este sistema não emite NF-e. Fature os serviços em um documento sem as linhas de material, ou emita a NFS-e pelo emissor nacional e vincule-a aqui. Insumos consumidos na própria calibração fazem parte do preço do serviço, não são uma linha à parte.",
  lines_without_codes:
    "Há linhas sem códigos fiscais: o serviço delas não tem código de tributação nacional cadastrado e a unidade não definiu um serviço padrão. O sistema não escolhe um código fiscal: peça os códigos ao contador e cadastre-os em Configurações → NFS-e.",
  discount_with_mixed_codes:
    "Este documento tem um desconto e linhas com códigos fiscais diferentes, que viram notas separadas. A nota tem um desconto só, e a qual delas ele pertence é uma decisão fiscal: fature os serviços em documentos separados ou emita pelo emissor nacional e vincule as notas.",
  amount_not_positive:
    "O valor dos serviços de uma das notas não é maior que zero.",
  negative_lines:
    "Este documento tem linhas com valor negativo (créditos ou abatimentos). A nota declara descontos em campo próprio, e como um abatimento entra nela é uma decisão fiscal do contador: fature sem a linha negativa, usando o desconto do documento, ou emita pelo emissor nacional e vincule a nota.",
  total_mismatch:
    "A soma das notas preparadas não fecha com o total do documento de cobrança. Nada foi preparado: confira os itens e o desconto do documento.",
};

export type PlannedNfse = {
  codes: NfseServiceCodes;
  lines: Array<{ itemId: number; description: string; amountCents: number }>;
  serviceCents: number;
  unconditionalDiscountCents: number;
  description: string;
};

export type NfsePlan =
  | { ok: true; notes: PlannedNfse[] }
  | { ok: false; blockers: NfsePlanBlocker[] };

function codesKey(codes: NfseServiceCodes): string {
  return [
    codes.nationalTaxCode,
    codes.municipalTaxCode ?? "",
    codes.nbsCode ?? "",
    codes.issRetention,
    codes.issRateBps ?? "",
    codes.simplesActivityCode ?? "",
    codes.ibsCbsOperationAtLab ?? "",
    codes.ibsCbsOperationOnSite ?? "",
    codes.ibsCbsCst ?? "",
    codes.ibsCbsClassCode ?? "",
  ].join("|");
}

function lineText(line: NfseBillingLine): string {
  const text = line.description.trim().replace(/\s+/g, " ");
  return line.quantity > 1 ? `${line.quantity} x ${text}` : text;
}

function blocker(
  code: NfsePlanBlockerCode,
  lines: NfseBillingLine[] = [],
): NfsePlanBlocker {
  return {
    code,
    message: NFSE_PLAN_BLOCKER_MESSAGES[code],
    itemIds: lines.map((line) => line.itemId),
  };
}

export function planNfse(input: {
  lines: NfseBillingLine[];
  documentDiscountCents: number;
  documentTotalCents: number;
  reference?: string | null;
}): NfsePlan {
  const open = input.lines.filter((line) => !line.held);
  if (open.length === 0) {
    return { ok: false, blockers: [blocker("nothing_to_invoice")] };
  }

  const blockers: NfsePlanBlocker[] = [];
  const materials = open.filter((line) => line.isMaterial);
  if (materials.length > 0) blockers.push(blocker("material_lines", materials));
  const services = open.filter((line) => !line.isMaterial);
  const negative = services.filter((line) => line.totalCents < 0);
  if (negative.length > 0) blockers.push(blocker("negative_lines", negative));
  const uncoded = services.filter((line) => line.codes === null);
  if (uncoded.length > 0) {
    blockers.push(blocker("lines_without_codes", uncoded));
  }

  const groups = new Map<
    string,
    { codes: NfseServiceCodes; lines: NfseBillingLine[] }
  >();
  for (const line of services) {
    if (!line.codes) continue;
    const key = codesKey(line.codes);
    const group = groups.get(key) ?? { codes: line.codes, lines: [] };
    group.lines.push(line);
    groups.set(key, group);
  }

  const discount = Math.max(0, input.documentDiscountCents);
  const coversWholeDocument =
    groups.size === 1 && open.length === input.lines.length;
  if (discount > 0 && !coversWholeDocument && groups.size > 0) {
    blockers.push(blocker("discount_with_mixed_codes", services));
  }

  const notes: PlannedNfse[] = [];
  for (const group of groups.values()) {
    const serviceCents = group.lines.reduce(
      (sum, line) => sum + line.totalCents,
      0,
    );
    if (serviceCents <= 0) {
      blockers.push(blocker("amount_not_positive", group.lines));
      continue;
    }
    const texts = group.lines.map(lineText);
    if (input.reference) texts.push(input.reference);
    notes.push({
      codes: group.codes,
      lines: group.lines.map((line) => ({
        itemId: line.itemId,
        description: line.description,
        amountCents: line.totalCents,
      })),
      serviceCents,
      unconditionalDiscountCents: coversWholeDocument ? discount : 0,
      description: texts.join("; "),
    });
  }

  if (blockers.length === 0 && open.length === input.lines.length) {
    const declared = notes.reduce(
      (sum, note) => sum + note.serviceCents - note.unconditionalDiscountCents,
      0,
    );
    if (declared !== input.documentTotalCents) {
      blockers.push(blocker("total_mismatch", services));
    }
  }

  if (blockers.length > 0) return { ok: false, blockers };
  return { ok: true, notes };
}
