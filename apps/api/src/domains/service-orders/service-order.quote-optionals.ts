import type { OrgDb } from "@calibra-facil/db/for-org";
import { serviceOrderQuoteItem } from "@calibra-facil/db/schema";
import {
  acceptedQuoteItems,
  approvedQuoteCents,
  checkOptionalChoice,
} from "@calibra-facil/shared/quote-optionals";
import { and, eq } from "drizzle-orm";
import { unprocessable } from "../../lib/domain-errors";

async function loadDecisionLines(
  o: OrgDb,
  organizationId: string,
  quoteId: number,
) {
  return o
    .select({
      id: serviceOrderQuoteItem.id,
      description: serviceOrderQuoteItem.description,
      optional: serviceOrderQuoteItem.optional,
      totalPriceCents: serviceOrderQuoteItem.totalPriceCents,
    })
    .from(serviceOrderQuoteItem)
    .where(
      and(
        eq(serviceOrderQuoteItem.quoteId, quoteId),
        eq(serviceOrderQuoteItem.organizationId, organizationId),
      ),
    )
    .orderBy(serviceOrderQuoteItem.sortOrder, serviceOrderQuoteItem.id);
}

export type QuoteApprovalTerms = {
  approvedOptionalItemIds: number[];
  totalApprovedCents: number;
  acceptedOptionals: { description: string; totalPriceCents: number }[];
  optionalsOffered: number;
};

export async function resolveQuoteApproval(
  o: OrgDb,
  quote: { id: number; organizationId: string; totalCents: number },
  optionalItemIds: readonly number[] | undefined,
): Promise<QuoteApprovalTerms> {
  const lines = await loadDecisionLines(o, quote.organizationId, quote.id);
  const choice = checkOptionalChoice(lines, optionalItemIds);
  if (!choice.ok) {
    throw unprocessable(
      "service_order_quote_optionals_invalid",
      choice.problem === "duplicate"
        ? "Um opcional foi escolhido mais de uma vez"
        : "Os opcionais escolhidos não são desta versão do orçamento",
    );
  }
  const chosen = new Set(choice.optionalItemIds);
  return {
    approvedOptionalItemIds: choice.optionalItemIds,
    totalApprovedCents: approvedQuoteCents(
      quote,
      lines,
      choice.optionalItemIds,
    ),
    acceptedOptionals: acceptedQuoteItems(lines, choice.optionalItemIds)
      .filter((line) => line.optional && chosen.has(line.id))
      .map((line) => ({
        description: line.description,
        totalPriceCents: line.totalPriceCents,
      })),
    optionalsOffered: lines.filter((line) => line.optional).length,
  };
}
