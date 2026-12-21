import { t } from '@lingui/core/macro'

import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { formatCalibrationValue } from '@calibra-facil/shared/calibration-format'
import {
  DECISION_RULE_KINDS,
  DECISION_RULE_LABELS,
  GUARD_BAND_BASES,
  GUARD_BAND_BASIS_LABELS,
  ILAC_G8_GUARD_BANDS,
  isDecisionRuleKind,
  type DecisionRuleKind,
  type GuardBandBasis,
  type IlacGuardBand,
} from '@calibra-facil/shared/decision-rule'
import { formatCoveragePercent } from '@calibra-facil/shared/decimal'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import type { MethodDraftDecisionRule } from './types'

const UNDECLARED = 'undeclared'
const UNCHOSEN = 'unchosen'

function isGuardBandBasis(value: string): value is GuardBandBasis {
  return GUARD_BAND_BASES.some((basis) => basis === value)
}

function bandLabel(band: IlacGuardBand): string {
  const multiplier = formatCalibrationValue(band.multiplier)
  const bound = formatCoveragePercent(band.bound) ?? band.bound
  return band.risk === 'false_reject'
    ? t`w = ${multiplier} × U: risco de falsa rejeição de no máximo ${bound} %`
    : t`w = ${multiplier} × U: risco de falsa aceitação de no máximo ${bound} %`
}

export function withDecisionRuleKind(
  current: MethodDraftDecisionRule | undefined,
  kind: DecisionRuleKind,
): MethodDraftDecisionRule {
  const base = {
    specification: current?.specification ?? '',
    conformanceProbabilityOnCertificate:
      current?.conformanceProbabilityOnCertificate ?? false,
  }
  if (kind === 'simple_acceptance') return { kind, ...base }
  const band =
    current && current.kind !== 'simple_acceptance'
      ? current.guardBand
      : undefined
  const keeps =
    band !== undefined &&
    (band.basis === 'customer_agreed' ||
      ILAC_G8_GUARD_BANDS[kind].some(
        (candidate) => candidate.multiplier === band.multiplier,
      ))
  return {
    kind,
    guardBand: keeps ? band : { basis: 'ilac_g8', multiplier: '' },
    ...base,
  }
}

export function DecisionRuleEditor({
  value,
  hasToleranceLimits,
  onChange,
}: {
  value: MethodDraftDecisionRule | undefined
  hasToleranceLimits: boolean
  onChange: (value: MethodDraftDecisionRule | undefined) => void
}) {
  const kind = value?.kind
  const band =
    value && value.kind !== 'simple_acceptance' ? value.guardBand : null
  return (
    <div className="space-y-3">
      <Field
        label={t`Regra de decisão`}
        description={
          value
            ? t`Decide cada ponto contra os limites de tolerância dos resultados; a probabilidade de conformidade de cada ponto aparece na revisão.`
            : hasToleranceLimits
              ? t`Os resultados declaram limites de tolerância: declare a regra e a banda de guarda acordadas com o cliente. Sem regra, o método não pode ser enviado.`
              : t`Sem limites de tolerância nos resultados, o certificado não declara conformidade.`
        }
      >
        <Select
          value={kind ?? UNDECLARED}
          onValueChange={(next) => {
            if (next === UNDECLARED) onChange(undefined)
            else if (isDecisionRuleKind(next)) {
              onChange(withDecisionRuleKind(value, next))
            }
          }}
        >
          <SelectTrigger>
            <span>
              {kind
                ? translateUiText(DECISION_RULE_LABELS[kind])
                : t`Não declarada`}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNDECLARED}>{t`Não declarada`}</SelectItem>
            {DECISION_RULE_KINDS.map((option) => (
              <SelectItem key={option} value={option}>
                {translateUiText(DECISION_RULE_LABELS[option])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {value && value.kind !== 'simple_acceptance' && band ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t`Origem da banda de guarda`}>
            <Select
              value={band.basis}
              onValueChange={(next) => {
                if (next === null || !isGuardBandBasis(next)) return
                onChange({
                  ...value,
                  guardBand: { basis: next, multiplier: '' },
                })
              }}
            >
              <SelectTrigger>
                <span>
                  {translateUiText(GUARD_BAND_BASIS_LABELS[band.basis])}
                </span>
              </SelectTrigger>
              <SelectContent>
                {GUARD_BAND_BASES.map((basis) => (
                  <SelectItem key={basis} value={basis}>
                    {translateUiText(GUARD_BAND_BASIS_LABELS[basis])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {band.basis === 'ilac_g8' ? (
            <Field
              label={t`Multiplicador r (w = r × U)`}
              description={t`O risco vale para uma distribuição normal e U a cerca de 95 %; a revisão confere cada ponto.`}
            >
              <Select
                value={band.multiplier || UNCHOSEN}
                onValueChange={(next) => {
                  if (next === null || next === UNCHOSEN) return
                  onChange({
                    ...value,
                    guardBand: { basis: 'ilac_g8', multiplier: next },
                  })
                }}
              >
                <SelectTrigger>
                  <span>
                    {ILAC_G8_GUARD_BANDS[value.kind]
                      .filter((option) => option.multiplier === band.multiplier)
                      .map(bandLabel)[0] ?? t`Escolha o multiplicador`}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {ILAC_G8_GUARD_BANDS[value.kind].map((option) => (
                    <SelectItem
                      key={option.multiplier}
                      value={option.multiplier}
                    >
                      {bandLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : (
            <Field
              label={t`Multiplicador r (w = r × U)`}
              description={t`O valor acordado com o cliente; o certificado não lhe atribui um limite de risco.`}
            >
              <Input
                inputMode="decimal"
                value={band.multiplier}
                onChange={(event) =>
                  onChange({
                    ...value,
                    guardBand: {
                      basis: 'customer_agreed',
                      multiplier: event.target.value.trim(),
                    },
                  })
                }
              />
            </Field>
          )}
        </div>
      ) : null}
      {value ? (
        <>
          <Field
            label={t`Especificação`}
            description={t`De onde vêm os limites de tolerância: a norma, o regulamento ou a especificação do fabricante ou do cliente.`}
          >
            <Input
              value={value.specification}
              onChange={(event) =>
                onChange({ ...value, specification: event.target.value })
              }
            />
          </Field>
          <div className="flex items-center gap-2">
            <Checkbox
              checked={value.conformanceProbabilityOnCertificate}
              onCheckedChange={(checked) =>
                onChange({
                  ...value,
                  conformanceProbabilityOnCertificate: checked === true,
                })
              }
            />
            <span className="text-sm text-muted-foreground">
              {t`Declarar no certificado a probabilidade de conformidade de cada ponto`}
            </span>
          </div>
        </>
      ) : null}
    </div>
  )
}
