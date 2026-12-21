import { t } from '@lingui/core/macro'
import {
  DEGREES_OF_FREEDOM_RULES,
  DOMINANT_CONTRIBUTION_COVERAGES,
  type DegreesOfFreedomRule,
  type DominantContributionCoverage,
} from '@calibra-facil/shared'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Field } from '@calibra-facil/ui/field'

import {
  degreesOfFreedomRuleLabel,
  dominantContributionCoverageLabel,
  parseDegreesOfFreedomRule,
  parseDominantContributionCoverage,
} from './measurement-model-forms'

export function CoverageRuleChoice({
  rule,
  dominant,
  onRuleChange,
  onDominantChange,
}: {
  rule: DegreesOfFreedomRule | undefined
  dominant?: DominantContributionCoverage | undefined
  onRuleChange: (rule: DegreesOfFreedomRule) => void
  onDominantChange?: (dominant: DominantContributionCoverage) => void
}) {
  const undecided = t`Escolha`
  return (
    <div className="space-y-2">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t`Graus de liberdade em que k é tomado`}>
          <Select
            value={rule ?? ''}
            onValueChange={(next) => {
              const parsed = parseDegreesOfFreedomRule(next)
              if (parsed) onRuleChange(parsed)
            }}
          >
            <SelectTrigger>
              <span>{rule ? degreesOfFreedomRuleLabel(rule) : undecided}</span>
            </SelectTrigger>
            <SelectContent>
              {DEGREES_OF_FREEDOM_RULES.map((option) => (
                <SelectItem key={option} value={option}>
                  {degreesOfFreedomRuleLabel(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {onDominantChange ? (
          <Field label={t`Quando uma contribuição não normal domina`}>
            <Select
              value={dominant ?? ''}
              onValueChange={(next) => {
                const parsed = parseDominantContributionCoverage(next)
                if (parsed && onDominantChange) onDominantChange(parsed)
              }}
            >
              <SelectTrigger>
                <span>
                  {dominant
                    ? dominantContributionCoverageLabel(dominant)
                    : undecided}
                </span>
              </SelectTrigger>
              <SelectContent>
                {DOMINANT_CONTRIBUTION_COVERAGES.map((option) => (
                  <SelectItem key={option} value={option}>
                    {dominantContributionCoverageLabel(option)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
      </div>
      <p className="text-pretty text-muted-foreground text-xs">
        {onDominantChange
          ? t`Truncar os graus de liberdade efetivos é o que a EA e a Cgcre pedem; o GUM aceita também a fração. Quando uma contribuição retangular, triangular ou em U domina, a saída tem a distribuição dela: a EA e a EURAMET tomam o fator dessa distribuição (1,65 para a retangular a 95 %); o fator de t é maior e cobre mais que a probabilidade declarada. O certificado diz qual foi usado.`
          : t`Truncar os graus de liberdade efetivos é o que a EA e a Cgcre pedem, e é o que student_t_inverse_2t faz. Com a fração, que o GUM também aceita, k vem de um modelo de medição.`}
      </p>
    </div>
  )
}
