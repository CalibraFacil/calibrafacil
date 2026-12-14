import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { formatFinanceDate } from '@/lib/finance-formatters'

export function FinanceDateCell({
  value,
}: {
  value: string | Date | null | undefined
}) {
  return value ? <>{formatFinanceDate(value)}</> : <EmptyValue />
}
