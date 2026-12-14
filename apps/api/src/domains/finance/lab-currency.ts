import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { organization } from "@calibra-facil/db/schema";
import {
  DEFAULT_LAB_CURRENCY,
  erpCurrencyRefusal,
} from "@calibra-facil/shared/currency";
import { eq } from "drizzle-orm";

import { invalid } from "../../lib/domain-errors";

type Reader = Pick<OrgExecutor, "select">;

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

export function assertErpCurrency(
  provider: string,
  currency: string | null,
  sendsCurrency = false,
): void {
  const refusal = erpCurrencyRefusal(provider, currency, sendsCurrency);
  if (refusal !== null) throw invalid("erp_currency_unsupported", refusal);
}
