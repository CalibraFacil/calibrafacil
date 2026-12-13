import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { organization } from "@calibra-facil/db/schema";
import {
  DEFAULT_LAB_CURRENCY,
  erpCurrencyRefusal,
} from "@calibra-facil/shared/currency";
import { eq } from "drizzle-orm";

import { invalid } from "../../lib/domain-errors";

type Reader = Pick<OrgExecutor, "select">;

/**
 * The laboratory's currency (ISO 4217, Settings): what a money record created
 * now is stamped with (a service, a material, a service order, a commercial
 * agreement). A record keeps the currency it was created in; nothing is ever
 * converted, so a change of the setting moves only what is created after it.
 */
export async function readLabCurrency(
  reader: Reader,
  organizationId: string,
): Promise<string> {
  const [row] = await reader
    .select({ currency: organization.currency })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return row?.currency || DEFAULT_LAB_CURRENCY;
}

/**
 * Refuses to hand a record in another currency than reais to an ERP that
 * books reais (`erpCurrencyRefusal`): sending 1.234,56 CAD as R$ 1.234,56
 * would be a wrong receivable, not a sync. The sync run records the refusal
 * as the item's failure.
 */
export function assertErpCurrency(
  provider: string,
  currency: string | null,
  sendsCurrency = false,
): void {
  const refusal = erpCurrencyRefusal(provider, currency, sendsCurrency);
  if (refusal !== null) throw invalid("erp_currency_unsupported", refusal);
}
