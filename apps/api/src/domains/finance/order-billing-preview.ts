/**
 * What the order's one document will charge (spec §3.6), before it is written:
 * the order's own lines and one line per calibration, plus the review the
 * draft used to give. "Enviar" and the automatic send issue the document
 * straight away (no draft), so a calibration the lab also typed into the
 * quote would be charged twice with nobody looking. The rule stays (the
 * order charges both); instead the readiness row and the order's finance view
 * show every line before "Enviar", and a quote item that plausibly repeats a
 * calibration raises a non-blocking warning, which also makes the automatic
 * send leave the order to a person (`skipped_review_needed`).
 */

import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  serviceOrderQuote,
  serviceOrderQuoteItem,
} from "@calibra-facil/db/schema";
import type {
  BillingPreviewLine,
  BillingReviewWarning,
  ServiceOrderItemType,
} from "@calibra-facil/shared";
import { and, eq, inArray } from "drizzle-orm";
import {
  SERVICE_ORDER_OWN_CURRENCY,
  isCalibrationBilled,
  type ServiceOrderCalibration,
} from "./job-billing-ownership";

type Reader = Pick<OrgExecutor, "select">;

/** What the order's own lines are computed from. */
export type ServiceOrderOwnSource = {
  serviceOrderNumber: string;
  totalApprovedCents: number;
  /** ISO 4217 code of the order's own work; BRL when absent. */
  currency?: string;
  evaluationFeeApplied: boolean;
  evaluationFeeCents: number;
};

/** One item of the order's approved quote. */
export type QuoteItemForBilling = {
  type: ServiceOrderItemType;
  description: string;
  materialId: number | null;
  quantity: number;
  unitPriceCents: number;
  totalPriceCents: number;
};

/** One line of the order's own work. */
export type OwnBillingLine = {
  description: string;
  materialId: number | null;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
};

/**
 * The order's own work (in reais): the approved quote's items, else its total
 * as one line, else the evaluation fee when it applies. The billing plan
 * writes exactly these lines; the previews show them.
 */
export function serviceOrderOwnLines(
  order: ServiceOrderOwnSource,
  approvedQuote: { totalCents: number } | null,
  quoteItems: readonly QuoteItemForBilling[],
): { lines: OwnBillingLine[]; ownCents: number } {
  const approvedTotal = approvedQuote?.totalCents ?? order.totalApprovedCents;
  if (quoteItems.length > 0) {
    return {
      ownCents: approvedTotal,
      lines: quoteItems.map((item) => ({
        description: item.description,
        materialId: item.materialId,
        quantity: Math.max(Math.round(item.quantity), 1),
        unitPriceCents: item.unitPriceCents,
        totalCents: item.totalPriceCents,
      })),
    };
  }
  if (approvedTotal > 0) {
    return {
      ownCents: approvedTotal,
      lines: [
        {
          description: `OS ${order.serviceOrderNumber}`,
          materialId: null,
          quantity: 1,
          unitPriceCents: approvedTotal,
          totalCents: approvedTotal,
        },
      ],
    };
  }
  if (order.evaluationFeeApplied && order.evaluationFeeCents > 0) {
    return {
      ownCents: order.evaluationFeeCents,
      lines: [
        {
          description: `Taxa de avaliacao - ${order.serviceOrderNumber}`,
          materialId: null,
          quantity: 1,
          unitPriceCents: order.evaluationFeeCents,
          totalCents: order.evaluationFeeCents,
        },
      ],
    };
  }
  return { ownCents: 0, lines: [] };
}

/** Quote items that never stand for a calibration service. */
const NON_SERVICE_ITEM_TYPES: ReadonlySet<ServiceOrderItemType> = new Set([
  "part",
  "freight",
  "discount",
  "evaluation_fee",
]);

/** Shortest text compared by containment (shorter matches too much). */
const MIN_MATCH_LENGTH = 4;

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** A calibration of the order that a quote item may already charge. */
export type QuoteCalibrationOverlap = {
  jobNumber: string;
  quoteDescription: string;
};

/** Words for the calibration service itself ("calibração", "aferição"). */
const CALIBRATION_STEMS = ["calibra", "aferi"];

/**
 * Words of another service done ON the instrument (repair, maintenance,
 * adjustment, a part replaced, cleaning, installation, a visit): a line with
 * one of them names the instrument because it works on it, not because it
 * charges its calibration ("Reparo do paquímetro digital").
 */
const OTHER_SERVICE_STEMS = [
  "repar",
  "consert",
  "manuten",
  "ajust",
  "substitu",
  "troca",
  "limpez",
  "instala",
  "revis",
  "visita",
];

/** `a` contains `b`, or `b` contains `a`, for texts long enough to mean it. */
function namesOverlap(itemText: string, name: string) {
  return (
    (name.length >= MIN_MATCH_LENGTH && itemText.includes(name)) ||
    (itemText.length >= MIN_MATCH_LENGTH && name.includes(itemText))
  );
}

/**
 * The calibrations a quote item plausibly repeats: a service-like item
 * (not a part, freight, discount or fee) whose description mentions a
 * calibration ("calibra…", "aferi…", accents ignored), or contains (or is
 * contained in) the calibration's service name, or — when it names no other
 * service on the instrument (repair, maintenance, adjustment, a part
 * replaced…) — the calibrated instrument's name or model (a line "Paquímetro
 * digital 0–150 mm" next to the calibration of that paquímetro, but not
 * "Reparo do paquímetro digital"). A heuristic for a person to check, never a
 * refusal.
 */
export function findQuoteCalibrationOverlaps(
  quoteItems: readonly Pick<QuoteItemForBilling, "type" | "description">[],
  calibrations: readonly {
    jobNumber: string;
    serviceName: string | null;
    instrumentNames?: readonly string[];
  }[],
): QuoteCalibrationOverlap[] {
  const candidates = quoteItems
    .filter((item) => !NON_SERVICE_ITEM_TYPES.has(item.type))
    .map((item) => {
      const text = normalize(item.description);
      return {
        description: item.description,
        text,
        otherService: OTHER_SERVICE_STEMS.some((stem) => text.includes(stem)),
      };
    })
    .filter((item) => item.text.length > 0);
  if (candidates.length === 0) return [];
  const overlaps: QuoteCalibrationOverlap[] = [];
  for (const calibration of calibrations) {
    const serviceName = normalize(calibration.serviceName ?? "");
    const instrumentNames = (calibration.instrumentNames ?? [])
      .map(normalize)
      .filter((name) => name.length > 0);
    const match = candidates.find(
      (item) =>
        CALIBRATION_STEMS.some((stem) => item.text.includes(stem)) ||
        (serviceName.length > 0 && namesOverlap(item.text, serviceName)) ||
        (!item.otherService &&
          instrumentNames.some((name) => namesOverlap(item.text, name))),
    );
    if (match) {
      overlaps.push({
        jobNumber: calibration.jobNumber,
        quoteDescription: match.description,
      });
    }
  }
  return overlaps;
}

/** Calibrations named one by one in the warning; beyond, "e mais N". */
const MAX_LISTED_CALIBRATIONS = 5;
const LISTED_BEFORE_REST = 3;

/** The readiness warning for the overlaps (none when there are none). */
export function quoteReviewWarnings(
  overlaps: readonly QuoteCalibrationOverlap[],
): BillingReviewWarning[] {
  const [first] = overlaps;
  if (!first) return [];
  const numbers = overlaps.map((overlap) => overlap.jobNumber);
  const listed =
    numbers.length > MAX_LISTED_CALIBRATIONS
      ? `${numbers.slice(0, LISTED_BEFORE_REST).join(", ")} e mais ${numbers.length - LISTED_BEFORE_REST}`
      : numbers.join(", ");
  const label =
    overlaps.length === 1
      ? `Confira: o orçamento pode já incluir a calibração ${first.jobNumber} (item "${first.quoteDescription}"), que a OS também cobra.`
      : `Confira: o orçamento pode já incluir as calibrações ${listed}, que a OS também cobra.`;
  return [{ code: "QUOTE_MAY_INCLUDE_CALIBRATION", label }];
}

/** An order's document before it is written: its lines and the review. */
export type ServiceOrderBillingPreview = {
  lines: BillingPreviewLine[];
  warnings: BillingReviewWarning[];
};

/** The order's approved quote (total) and its items, ordered as billed. */
export async function loadApprovedQuotes(
  reader: Reader,
  organizationId: string,
  serviceOrderIds: readonly number[],
): Promise<Map<number, { totalCents: number; items: QuoteItemForBilling[] }>> {
  const byOrder = new Map<
    number,
    { totalCents: number; items: QuoteItemForBilling[] }
  >();
  if (serviceOrderIds.length === 0) return byOrder;
  const quotes = await reader
    .select({
      id: serviceOrderQuote.id,
      serviceOrderId: serviceOrderQuote.serviceOrderId,
      totalCents: serviceOrderQuote.totalCents,
    })
    .from(serviceOrderQuote)
    .where(
      and(
        eq(serviceOrderQuote.organizationId, organizationId),
        inArray(serviceOrderQuote.serviceOrderId, [...serviceOrderIds]),
        eq(serviceOrderQuote.status, "approved"),
      ),
    )
    .orderBy(serviceOrderQuote.id);
  if (quotes.length === 0) return byOrder;
  const items = await reader
    .select({
      quoteId: serviceOrderQuoteItem.quoteId,
      type: serviceOrderQuoteItem.type,
      description: serviceOrderQuoteItem.description,
      materialId: serviceOrderQuoteItem.materialId,
      quantity: serviceOrderQuoteItem.quantity,
      unitPriceCents: serviceOrderQuoteItem.unitPriceCents,
      totalPriceCents: serviceOrderQuoteItem.totalPriceCents,
    })
    .from(serviceOrderQuoteItem)
    .where(
      and(
        eq(serviceOrderQuoteItem.organizationId, organizationId),
        inArray(
          serviceOrderQuoteItem.quoteId,
          quotes.map((quote) => quote.id),
        ),
      ),
    )
    .orderBy(serviceOrderQuoteItem.sortOrder, serviceOrderQuoteItem.id);
  const quoteById = new Map<
    number,
    { totalCents: number; items: QuoteItemForBilling[] }
  >();
  for (const quote of quotes) {
    // One approved quote per order (the first, as the plan's `limit 1`).
    if (byOrder.has(quote.serviceOrderId)) continue;
    const entry = { totalCents: quote.totalCents, items: [] };
    byOrder.set(quote.serviceOrderId, entry);
    quoteById.set(quote.id, entry);
  }
  for (const { quoteId, ...item } of items) {
    quoteById.get(quoteId)?.items.push(item);
  }
  return byOrder;
}

/**
 * The previews of several orders (readiness, the order's finance view): the
 * lines the plan would write — own lines in reais, then each calibration the
 * document charges at its price (`loadServiceOrderCalibrations`) — and the
 * quote-repeats-calibration warning.
 */
export async function loadServiceOrderBillingPreviews(
  reader: Reader,
  organizationId: string,
  orders: readonly (ServiceOrderOwnSource & { id: number })[],
  calibrationsByOrder: ReadonlyMap<number, readonly ServiceOrderCalibration[]>,
): Promise<Map<number, ServiceOrderBillingPreview>> {
  const quotes = await loadApprovedQuotes(
    reader,
    organizationId,
    orders.map((order) => order.id),
  );
  const previews = new Map<number, ServiceOrderBillingPreview>();
  for (const order of orders) {
    const quote = quotes.get(order.id) ?? null;
    const own = serviceOrderOwnLines(order, quote, quote?.items ?? []);
    const billed = (calibrationsByOrder.get(order.id) ?? []).filter((job) =>
      isCalibrationBilled(job.status),
    );
    const lines: BillingPreviewLine[] = [
      ...own.lines.map(
        (line): BillingPreviewLine => ({
          kind: "own",
          description: line.description,
          jobNumber: null,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          totalCents: line.totalCents,
          currency: order.currency ?? SERVICE_ORDER_OWN_CURRENCY,
        }),
      ),
      ...billed.map(
        (job): BillingPreviewLine => ({
          kind: "calibration",
          description: job.serviceName || job.jobNumber,
          jobNumber: job.jobNumber,
          quantity: 1,
          unitPriceCents: job.priceCents,
          totalCents: job.priceCents,
          currency: job.currency,
        }),
      ),
    ];
    previews.set(order.id, {
      lines,
      warnings: quoteReviewWarnings(
        findQuoteCalibrationOverlaps(quote?.items ?? [], billed),
      ),
    });
  }
  return previews;
}
