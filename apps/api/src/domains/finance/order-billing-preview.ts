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
import {
  acceptedQuoteItems,
  approvedQuoteCents,
} from "@calibra-facil/shared/quote-optionals";
import { and, eq, inArray } from "drizzle-orm";
import {
  SERVICE_ORDER_OWN_CURRENCY,
  isCalibrationBilled,
  type ServiceOrderCalibration,
} from "./job-billing-ownership";

type Reader = Pick<OrgExecutor, "select">;

export type ServiceOrderOwnSource = {
  serviceOrderNumber: string;
  totalApprovedCents: number;
  currency?: string;
  evaluationFeeApplied: boolean;
  evaluationFeeCents: number;
};

export type QuoteItemForBilling = {
  type: ServiceOrderItemType;
  description: string;
  materialId: number | null;
  quantity: number;
  unitPriceCents: number;
  totalPriceCents: number;
};

export type OwnBillingLine = {
  description: string;
  materialId: number | null;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
};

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

const NON_SERVICE_ITEM_TYPES: ReadonlySet<ServiceOrderItemType> = new Set([
  "part",
  "freight",
  "discount",
  "evaluation_fee",
]);

const MIN_MATCH_LENGTH = 4;

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type QuoteCalibrationOverlap = {
  jobNumber: string;
  quoteDescription: string;
};

const CALIBRATION_STEMS = ["calibra", "aferi"];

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

function namesOverlap(itemText: string, name: string) {
  return (
    (name.length >= MIN_MATCH_LENGTH && itemText.includes(name)) ||
    (itemText.length >= MIN_MATCH_LENGTH && name.includes(itemText))
  );
}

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

const MAX_LISTED_CALIBRATIONS = 5;
const LISTED_BEFORE_REST = 3;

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

export type ServiceOrderBillingPreview = {
  lines: BillingPreviewLine[];
  warnings: BillingReviewWarning[];
};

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
      approvedOptionalItemIds: serviceOrderQuote.approvedOptionalItemIds,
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
      id: serviceOrderQuoteItem.id,
      quoteId: serviceOrderQuoteItem.quoteId,
      optional: serviceOrderQuoteItem.optional,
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
  const linesByQuote = new Map<number, typeof items>();
  for (const item of items) {
    const lines = linesByQuote.get(item.quoteId) ?? [];
    lines.push(item);
    linesByQuote.set(item.quoteId, lines);
  }
  for (const quote of quotes) {
    if (byOrder.has(quote.serviceOrderId)) continue;
    const lines = linesByQuote.get(quote.id) ?? [];
    byOrder.set(quote.serviceOrderId, {
      totalCents: approvedQuoteCents(
        quote,
        lines,
        quote.approvedOptionalItemIds,
      ),
      items: acceptedQuoteItems(lines, quote.approvedOptionalItemIds).map(
        (line) => ({
          type: line.type,
          description: line.description,
          materialId: line.materialId,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          totalPriceCents: line.totalPriceCents,
        }),
      ),
    });
  }
  return byOrder;
}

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
