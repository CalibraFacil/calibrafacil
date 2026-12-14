import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { useQuery } from "@tanstack/react-query";
import {
  publicServiceOrderAccessResponseSchema,
  publicServiceOrderRedeemResponseSchema,
} from "@calibra-facil/contracts/portal-client";
import type { PublicServiceOrderAccessView } from "@calibra-facil/schemas";
import { QUOTE_DECISION_ERROR } from "@/features/service-orders/quote-decision-messages";

import {
  fetchPortalResponse,
  jsonInit,
  readPortalJsonResult,
} from "@/lib/api-fetch";
import { portalPublicKeys } from "@/lib/portal-keys";

export type PublicOrderResult =
  | { kind: "ok"; order: PublicServiceOrderAccessView }
  | { kind: "responded" }
  | { kind: "invalid" }
  | { kind: "unavailable" };

function isTransientStatus(status: number): boolean {
  return status >= 500 || status === 429 || status === 408;
}

async function fetchOrNull(
  path: string,
  init?: RequestInit,
): Promise<Response | null> {
  try {
    return await fetchPortalResponse(path, { credentials: "omit", init });
  } catch {
    return null;
  }
}

async function fetchPublicServiceOrder(
  token: string,
): Promise<PublicOrderResult> {
  const response = await fetchOrNull(
    `/api/public/service-order-access/${token}`,
  );
  if (!response || isTransientStatus(response.status)) {
    return { kind: "unavailable" };
  }
  if (response.status === 410) return { kind: "responded" };
  if (!response.ok) return { kind: "invalid" };
  const parsed = await readPortalJsonResult(
    response,
    publicServiceOrderAccessResponseSchema,
  );
  if (!parsed.success) return { kind: "invalid" };
  return { kind: "ok", order: parsed.data.data };
}

export function usePublicServiceOrder(token: string) {
  return useQuery({
    queryKey: portalPublicKeys.publicServiceOrder(token),
    queryFn: () => fetchPublicServiceOrder(token),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export type RedeemResult =
  | { kind: "ok"; token: string }
  | { kind: "invalid" }
  | { kind: "throttled" }
  | { kind: "unavailable" };

export async function redeemAccessCode(code: string): Promise<RedeemResult> {
  const response = await fetchOrNull(
    "/api/public/service-order-access/redeem-code",
    jsonInit("POST", { code }),
  );
  if (!response) return { kind: "unavailable" };
  if (response.status === 429) return { kind: "throttled" };
  if (isTransientStatus(response.status)) return { kind: "unavailable" };
  if (!response.ok) return { kind: "invalid" };
  const parsed = await readPortalJsonResult(
    response,
    publicServiceOrderRedeemResponseSchema,
  );
  if (!parsed.success) return { kind: "invalid" };
  return { kind: "ok", token: parsed.data.data.token };
}

export type QuoteDecision = "approved" | "rejected";

export class QuoteAlreadyRespondedError extends Error {
  constructor() {
    super(t`Este orçamento já foi respondido.`);
    this.name = "QuoteAlreadyRespondedError";
  }
}

export async function submitQuoteDecision(params: {
  token: string;
  decision: QuoteDecision;
  rejectionReason?: string;
  optionalItemIds?: number[];
}): Promise<QuoteDecision> {
  const path =
    params.decision === "approved" ? "approve-quote" : "reject-quote";
  const response = await fetchPortalResponse(
    `/api/public/service-order-access/${params.token}/${path}`,
    {
      credentials: "omit",
      init: jsonInit(
        "POST",
        params.decision === "rejected"
          ? { rejectionReason: params.rejectionReason ?? null }
          : { optionalItemIds: params.optionalItemIds ?? [] },
      ),
    },
  );
  if (!response.ok) {
    if (response.status === 410) throw new QuoteAlreadyRespondedError();
    throw new Error(i18n._(QUOTE_DECISION_ERROR[params.decision]));
  }
  return params.decision;
}
