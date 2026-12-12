import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { formatFinanceDate } from '@/lib/finance-formatters'

/** A calendar date in a finance table; the table's one "—" when there is none. */
export function FinanceDateCell({
  value,
}: {
  value: string | Date | null | undefined
}) {
  return value ? <>{formatFinanceDate(value)}</> : <EmptyValue />
}
