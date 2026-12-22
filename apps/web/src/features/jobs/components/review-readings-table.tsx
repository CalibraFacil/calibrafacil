import { t } from '@lingui/core/macro'
import { toRecordArray } from '@calibra-facil/shared/record'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'

import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import {
  isMassCompositionValue,
  weightFitnessWarnings,
} from '@/features/methods/runtime/mass-composition-utils'
import {
  formatCapturedReviewValue,
  reviewColumnDisplayLabel,
  type ReviewMethodColumn,
} from '@/features/jobs/detail-model'
import { reviewColumnShortLabel } from './review-column-label'

function isEmptyReading(value: unknown): boolean {
  return value === null || value === undefined || value === ''
}

function ReadingsColumnLabel({
  column,
  tableRole,
  unit,
}: {
  column: ReviewMethodColumn
  tableRole: string | null
  unit: string | undefined
}) {
  const full = reviewColumnDisplayLabel(column, tableRole)
  const short = reviewColumnShortLabel(column, tableRole)
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <span
              className={cn(
                'block max-w-40 whitespace-normal text-balance leading-5',
                short.includes(' ') && 'min-w-28',
              )}
            />
          }
        >
          <span aria-hidden>{short}</span>
          <span className="sr-only">{full}</span>
        </TooltipTrigger>
        <TooltipPopup className="max-w-72">
          {full}
          {unit ? ` (${unit})` : ''}
        </TooltipPopup>
      </Tooltip>
      {unit ? (
        <span className="block font-normal text-xs leading-4">{unit}</span>
      ) : null}
    </>
  )
}

export function ReviewReadingsTable({
  label,
  tableRole = null,
  columns,
  value,
  displayUnit,
}: {
  label: string
  tableRole?: string | null
  columns: readonly ReviewMethodColumn[]
  value: unknown
  displayUnit: (unit?: string | null) => string | undefined
}) {
  return (
    <TableFrame label={label} headerTint pinFirstColumn>
      <TableHeader>
        <TableRow>
          {columns.map((column) => {
            const unit = displayUnit(column.unit)
            return (
              <TableHead
                key={column.key}
                numeric={column.type === 'number'}
                className="h-auto min-w-20 whitespace-normal py-2 align-bottom"
              >
                <ReadingsColumnLabel
                  column={column}
                  tableRole={tableRole}
                  unit={unit}
                />
              </TableHead>
            )
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {toRecordArray(value).map((row, index) => (
          <TableRow key={index}>
            {columns.map((column) => {
              const cellValue = row[column.key]
              if (isEmptyReading(cellValue)) {
                return (
                  <TableCell
                    empty={t`Sem leitura`}
                    key={column.key}
                    numeric={column.type === 'number'}
                  >
                    <EmptyValue />
                  </TableCell>
                )
              }
              if (isMassCompositionValue(cellValue)) {
                const unfit = weightFitnessWarnings(cellValue.items)
                return (
                  <TableCell
                    key={column.key}
                    wrap
                    className="min-w-44 max-w-72"
                  >
                    {formatCapturedReviewValue(cellValue)}
                    {unfit.map((warning) => (
                      <span
                        key={warning}
                        className={cn(
                          'mt-1 block text-xs',
                          STATUS_TONE.warning.text,
                        )}
                      >
                        {warning}
                      </span>
                    ))}
                  </TableCell>
                )
              }
              return (
                <TableCell
                  key={column.key}
                  numeric={column.type === 'number'}
                  className="font-mono"
                >
                  {formatCapturedReviewValue(cellValue)}
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}
