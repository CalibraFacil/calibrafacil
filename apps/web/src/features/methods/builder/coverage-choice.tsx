import { t } from '@lingui/core/macro'
import { useId } from 'react'
import { decimalFieldRefusalDetail } from '@/lib/number-input'
import { NumberRefusalNotice } from '@/components/number-refusal-notice'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import { Field } from '@calibra-facil/ui/field'
import {
  COVERAGE_MODES,
  coverageModeLabel,
  parseCoverageMode,
  type CoverageMode,
} from './measurement-model-forms'

const UNDECLARED = 'undeclared'

export function CoverageChoice({
  mode,
  value,
  onModeChange,
  onValueChange,
  allowUndeclared = false,
}: {
  mode: CoverageMode | null
  value: string
  onModeChange: (mode: CoverageMode | null) => void
  onValueChange: (text: string) => void
  allowUndeclared?: boolean
}) {
  const refusal = decimalFieldRefusalDetail(value)
  const noticeId = useId()
  const label = (current: CoverageMode | null) =>
    current === null ? t`Não declarada` : coverageModeLabel(current)
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_160px]">
      <Field
        label={t({
          message: 'Abrangência',
          context: 'coverage of an expanded uncertainty',
        })}
      >
        <Select
          value={mode ?? UNDECLARED}
          onValueChange={(next) => {
            if (next === UNDECLARED) {
              onModeChange(null)
              return
            }
            const parsed = parseCoverageMode(next)
            if (parsed) onModeChange(parsed)
          }}
        >
          <SelectTrigger>
            <span>{label(mode)}</span>
          </SelectTrigger>
          <SelectContent>
            {allowUndeclared ? (
              <SelectItem value={UNDECLARED}>{label(null)}</SelectItem>
            ) : null}
            {COVERAGE_MODES.map((option) => (
              <SelectItem key={option} value={option}>
                {coverageModeLabel(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {mode === null ? null : (
        <Field
          label={
            mode === 'factor'
              ? t`Fator de abrangência (k)`
              : t`Probabilidade (p)`
          }
        >
          <Input
            inputMode="decimal"
            value={value}
            aria-invalid={refusal ? true : undefined}
            aria-describedby={noticeId}
            onChange={(event) => onValueChange(event.target.value)}
          />
          <NumberRefusalNotice
            id={noticeId}
            refusal={refusal}
            onUse={onValueChange}
          />
        </Field>
      )}
    </div>
  )
}
