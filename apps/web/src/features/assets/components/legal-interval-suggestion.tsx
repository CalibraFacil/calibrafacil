import { t } from '@lingui/core/macro'
import {
  legalIntervalPresetById,
  suggestLegalInterval,
  type LegalIntervalPreset,
} from '@calibra-facil/shared/country/legal-metrology'
import { calendarDateKey } from '@calibra-facil/shared/calendar-date'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import {
  computeLegalDueDate,
  legalRequestByDate,
} from '@calibra-facil/shared/legal-due-date'
import { CircleAlertIcon, ExternalLinkIcon, ScaleIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import {
  legalPresetToRegimePatch,
  legalRuleFromForm,
  type MetrologyRegimeFormValues,
} from '@/features/assets/forms'
import { countryDisplayName } from '@/shared/country/country-options'
import {
  confirmWithAuthorityText,
  legalPresetLabel,
  suggestionReasonLabel,
} from '@/shared/legal-metrology/labels'

function dayKeyOf(value: Date | null | undefined): string | null {
  return value ? calendarDateKey(value) : null
}

function yearsBetween(from: Date, to: Date): number {
  const years = to.getFullYear() - from.getFullYear()
  const beforeAnniversary =
    to.getMonth() < from.getMonth() ||
    (to.getMonth() === from.getMonth() && to.getDate() < from.getDate())
  return beforeAnniversary ? years - 1 : years
}

function SourceLink({ preset }: { preset: LegalIntervalPreset }) {
  if (!preset.source.url) return <span>{preset.source.title}</span>
  return (
    <a
      href={preset.source.url}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-flex items-center gap-1 text-link hover:underline"
    >
      {preset.source.title}
      <ExternalLinkIcon aria-hidden className="size-3" />
    </a>
  )
}

export function LegalDuePreview({
  values,
  lastVerificationDate,
  installedAt,
}: {
  values: MetrologyRegimeFormValues
  lastVerificationDate?: Date | null
  installedAt?: Date | null
}) {
  const rule = legalRuleFromForm(values)
  if (!rule) return null
  const last = dayKeyOf(lastVerificationDate)
  const due = computeLegalDueDate(rule, {
    lastVerification: last,
    firstVerification: last,
    install: dayKeyOf(installedAt),
  })
  const preset = legalIntervalPresetById(values.regulatedPresetId)
  const requestBy = legalRequestByDate(due.dueDate, preset?.requestLead)
  let text: string
  if (due.noLegalDueDate) {
    text = t`Sem data legal: nenhum vencimento é calculado para este instrumento.`
  } else if (!due.dueDate) {
    text = t`Informe a última verificação para calcular a próxima.`
  } else if (due.windowOpens) {
    const opens = formatCalendarDate(due.windowOpens)
    const closes = formatCalendarDate(due.dueDate)
    text = t`Próxima verificação legal na janela de ${opens} a ${closes}.`
  } else {
    const dueText = formatCalendarDate(due.dueDate)
    const requestText = requestBy ? formatCalendarDate(requestBy) : null
    text = requestText
      ? t`Próxima verificação legal até ${dueText}; peça até ${requestText}.`
      : t`Próxima verificação legal até ${dueText}.`
  }
  return (
    <p
      className="text-muted-foreground text-sm"
      data-testid="legal-due-preview"
    >
      {text}
    </p>
  )
}

export function LegalIntervalSuggestion({
  country,
  assetTypeSlug,
  values,
  onChange,
  disabled,
  installedAt,
  hasModelApproval,
}: {
  country: string | null
  assetTypeSlug?: string | null
  values: MetrologyRegimeFormValues
  onChange: (patch: Partial<MetrologyRegimeFormValues>) => void
  disabled?: boolean
  installedAt?: Date | null
  hasModelApproval?: boolean
}) {
  const suggestion = suggestLegalInterval({
    country,
    assetTypeSlug,
    hasModelApproval,
    instrumentAgeYears: installedAt
      ? yearsBetween(installedAt, new Date())
      : null,
  })
  if (!suggestion) return null
  const presets = [suggestion.preset, ...suggestion.alternatives]
  const current =
    presets.find((preset) => preset.id === values.regulatedPresetId) ?? null
  const shown = current ?? suggestion.preset
  const inUse = current !== null
  const reason =
    shown.id === suggestion.preset.id
      ? suggestionReasonLabel(suggestion.reason)
      : null
  const countryName = countryDisplayName(country)

  return (
    <Alert variant={shown.confidence === 'high' ? 'info' : 'warning'}>
      <ScaleIcon aria-hidden />
      <AlertTitle>
        {inUse
          ? t`Regra em uso: ${countryName}`
          : t`Regra sugerida: ${countryName}`}
      </AlertTitle>
      <AlertDescription className="space-y-3">
        <p className="font-medium text-foreground">
          {legalPresetLabel(shown.id)}
        </p>
        {reason ? <p>{reason}</p> : null}
        <p>
          {t`Fonte:`} <SourceLink preset={shown} />
        </p>
        {shown.confidence !== 'high' ? (
          <p className="flex items-start gap-1.5 font-medium">
            <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {confirmWithAuthorityText()}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {presets.length > 1 ? (
            <Select
              value={shown.id}
              onValueChange={(value) => {
                const preset = presets.find(
                  (candidate) => candidate.id === value,
                )
                if (preset) onChange(legalPresetToRegimePatch(preset))
              }}
              disabled={disabled}
            >
              <SelectTrigger
                aria-label={t`Outras regras do país`}
                className="max-w-full sm:max-w-md"
              >
                <span className="truncate">{legalPresetLabel(shown.id)}</span>
              </SelectTrigger>
              <SelectContent>
                {presets.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {legalPresetLabel(preset.id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {inUse ? null : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => onChange(legalPresetToRegimePatch(shown))}
            >
              {t`Usar esta regra`}
            </Button>
          )}
        </div>
      </AlertDescription>
    </Alert>
  )
}
