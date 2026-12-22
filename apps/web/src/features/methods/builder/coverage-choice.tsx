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

function DecimalField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (text: string) => void
}) {
  const refusal = decimalFieldRefusalDetail(value)
  const noticeId = useId()
  return (
    <Field label={label}>
      <Input
        inputMode="decimal"
        value={value}
        aria-invalid={refusal ? true : undefined}
        aria-describedby={noticeId}
        onChange={(event) => onChange(event.target.value)}
      />
      <NumberRefusalNotice id={noticeId} refusal={refusal} onUse={onChange} />
    </Field>
  )
}

export function CoverageChoice({
  mode,
  value,
  claim,
  onModeChange,
  onValueChange,
  onClaimChange,
  allowUndeclared = false,
}: {
  mode: CoverageMode | null
  value: string
  claim: string
  onModeChange: (mode: CoverageMode | null) => void
  onValueChange: (text: string) => void
  onClaimChange: (text: string) => void
  allowUndeclared?: boolean
}) {
  const label = (current: CoverageMode | null) =>
    current === null ? t`Não declarada` : coverageModeLabel(current)
  return (
    <div
      className={
        mode === 'factor'
          ? 'grid gap-3 md:grid-cols-[1fr_160px_200px]'
          : 'grid gap-3 md:grid-cols-[1fr_160px]'
      }
    >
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
        <DecimalField
          label={
            mode === 'factor'
              ? t`Fator de abrangência (k)`
              : t`Probabilidade (p)`
          }
          value={value}
          onChange={onValueChange}
        />
      )}
      {mode === 'factor' ? (
        <DecimalField
          label={t`Probabilidade que k dá (p)`}
          value={claim}
          onChange={onClaimChange}
        />
      ) : null}
    </div>
  )
}
