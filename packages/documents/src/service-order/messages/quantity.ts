import { formatNumber } from "@calibra-facil/shared/format";

export function formatQuantity(quantity: number): string {
  return formatNumber(quantity, { maxDecimals: 3 });
}
