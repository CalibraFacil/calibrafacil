/**
 * From the lines of a billing document to the NFS-e that cover them.
 *
 * The national layout carries ONE service code per declaration (`cServ`), so
 * a billing document whose lines have different fiscal codes becomes one note
 * per code: the lines are split, never merged under a code that is not
 * theirs. Refusing mixed documents would force a laboratory to bill a
 * calibration and an adjustment apart only to please the software; splitting
 * is what the layout itself asks, and each note is previewed and confirmed
 * on its own.
 *
 * What is refused, because deciding it is the accountant's and not the
 * software's:
 *   - a line without fiscal codes (its service has none and the unit names
 *     no fallback service): the software never guesses a code;
 *   - a material line (a part sold with the service): whether it enters the
 *     service's tax base or goes on a goods invoice (NF-e, ICMS) is a fiscal
 *     decision;
 *   - a document-level discount over lines of different codes: the layout
 *     has one discount per note and nothing says which note it belongs to.
 */
import type { NfseIssRetention } from "@calibra-facil/schemas";

/** The fiscal codes of a service, as the laboratory's accountant set them. */
export type NfseServiceCodes = {
  nationalTaxCode: string;
  municipalTaxCode: string | null;
  nbsCode: string | null;
  issRateBps: number | null;
  issRetention: NfseIssRetention;
};

export type NfseBillingLine = {
  itemId: number;
  description: string;
  quantity: number;
  totalCents: number;
  /** A part or material sold with the service. */
  isMaterial: boolean;
  /** A live note (draft, sent or authorised) already covers the line. */
  held: boolean;
  /** The codes of the line's service, or of the unit's fallback service. */
  codes: NfseServiceCodes | null;
};

export const NFSE_PLAN_BLOCKERS = [
  "nothing_to_invoice",
  "material_lines",
  "lines_without_codes",
  "discount_with_mixed_codes",
  "amount_not_positive",
] as const;
export type NfsePlanBlockerCode = (typeof NFSE_PLAN_BLOCKERS)[number];

export type NfsePlanBlocker = {
  code: NfsePlanBlockerCode;
  message: string;
  /** The billing lines the blocker is about. */
  itemIds: number[];
};

/** What each blocker means, in the words shown to the person (pt-BR). */
export const NFSE_PLAN_BLOCKER_MESSAGES: Record<NfsePlanBlockerCode, string> = {
  nothing_to_invoice:
    "Todas as linhas deste documento já têm NFS-e (em rascunho, enviada ou autorizada).",
  material_lines:
    "Este documento tem linhas de material ou peça. Se elas entram na base do serviço ou vão em uma nota de mercadoria (NF-e) é uma decisão fiscal do contador: emita esta nota pelo emissor nacional e vincule-a aqui.",
  lines_without_codes:
    "Há linhas sem códigos fiscais: o serviço delas não tem código de tributação nacional cadastrado e a unidade não definiu um serviço padrão. O sistema não escolhe um código fiscal: peça os códigos ao contador e cadastre-os em Configurações → NFS-e.",
  discount_with_mixed_codes:
    "Este documento tem um desconto e linhas com códigos fiscais diferentes, que viram notas separadas. A nota tem um desconto só, e a qual delas ele pertence é uma decisão fiscal: fature os serviços em documentos separados ou emita pelo emissor nacional e vincule as notas.",
  amount_not_positive:
    "O valor dos serviços de uma das notas não é maior que zero.",
};

export type PlannedNfse = {
  codes: NfseServiceCodes;
  lines: Array<{ itemId: number; description: string; amountCents: number }>;
  /** `vServ`: the sum of the lines. */
  serviceCents: number;
  /** `vDescIncond`: the document's discount, when one note covers it all. */
  unconditionalDiscountCents: number;
  /** `xDescServ`: the lines, in the order of the document. */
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

/**
 * The notes a billing document needs, one per fiscal code among the lines
 * that no live note covers yet, or every reason none can be prepared.
 */
export function planNfse(input: {
  lines: NfseBillingLine[];
  /** The discount of the billing document as a whole. */
  documentDiscountCents: number;
  /** A document reference appended to each description ("Ref. FAT-12"). */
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
  // A discount is the document's: it can only be stated when one note covers
  // every line of the document (none held by an earlier note, one code).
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

  if (blockers.length > 0) return { ok: false, blockers };
  return { ok: true, notes };
}
