import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  METROLOGY_REGIMES,
  REGULATED_INTERVAL_KINDS,
  regulationCategoryForAssetTypeSlug,
} from '@calibra-facil/shared'
import { useState } from 'react'

import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import {
  isMetrologyRegime,
  isRegulatedKind,
  isSecondaryRegulationProvenance,
  METROLOGY_REGIME_LABELS,
  METROLOGY_REGIME_SHORT_LABELS,
  REGULATED_ANCHOR_LABELS,
  REGULATED_KIND_LABELS,
  regulationCatalogSecondaryCaveat,
  regulationCatalogToRegimePatch,
  regulationTechnologyPatch,
  defaultRegulationForLegalRegime,
  type LegalMetrologyRegulationCatalogEntry,
  type MetrologyRegimeFormValues,
} from '@/features/assets/forms'
import { useLegalMetrologyRegulationsData } from '@/features/assets/queries'
import { useLabCountry } from '@/hooks/use-lab-country'
import { confirmWithAuthorityText } from '@/shared/legal-metrology/labels'
import {
  MX_ANNUAL_WINDOWS,
  MX_SEMIANNUAL_WINDOWS,
} from '@calibra-facil/shared/country/legal-metrology'
import type { VerificationWindow } from '@calibra-facil/shared/legal-due-date'

import {
  LegalDuePreview,
  LegalIntervalSuggestion,
} from './legal-interval-suggestion'

const WINDOW_PRESETS = {
  annual: MX_ANNUAL_WINDOWS,
  semiannual: MX_SEMIANNUAL_WINDOWS,
} as const

function sameWindows(
  a: readonly VerificationWindow[],
  b: readonly VerificationWindow[],
): boolean {
  return (
    a.length === b.length &&
    a.every((window, index) => {
      const other = b[index]
      return (
        other !== undefined &&
        window.from === other.from &&
        window.to === other.to
      )
    })
  )
}

function windowPresetOf(
  windows: readonly VerificationWindow[],
): keyof typeof WINDOW_PRESETS | '' {
  if (sameWindows(windows, WINDOW_PRESETS.annual)) return 'annual'
  if (sameWindows(windows, WINDOW_PRESETS.semiannual)) return 'semiannual'
  return ''
}

function windowPresetLabel(preset: keyof typeof WINDOW_PRESETS | ''): string {
  switch (preset) {
    case 'annual':
      return t`Uma janela: de 1º de janeiro a 31 de maio`
    case 'semiannual':
      return t`Duas janelas: janeiro a março e julho a setembro`
    case '':
      return t`Escolha as janelas`
  }
}

function technologyOption(technology: string, months: number) {
  return t`${technology} — ${plural(months, { 0: '0 meses', one: '# mês', other: '# meses' })}`
}

export function MetrologyRegimeFields({
  values,
  onChange,
  disabled,
  errors,
  assetTypeSlug,
  lastVerificationDate,
  installedAt,
  hasModelApproval,
}: {
  values: MetrologyRegimeFormValues
  onChange: (patch: Partial<MetrologyRegimeFormValues>) => void
  disabled?: boolean
  assetTypeSlug?: string | null
  lastVerificationDate?: Date | null
  installedAt?: Date | null
  hasModelApproval?: boolean
  errors?: Partial<
    Record<
      | 'regulationReference'
      | 'regulatedValueMonths'
      | 'regulatedTechnology'
      | 'regulatedAnchor'
      | 'regulatedValueYears'
      | 'regulatedWindows',
      string
    >
  >
}) {
  const { regulatedKind } = values
  const anchorOptions =
    regulatedKind === 'fixed_months'
      ? (['last_verification', 'calendar_year'] as const)
      : regulatedKind === 'per_technology'
        ? (['last_verification', 'first_verification'] as const)
        : null

  const isLegal = values.metrologyRegime === 'LEGAL'
  const labCountry = useLabCountry()
  const inmetroEnabled = labCountry.isModuleEnabled('inmetro')
  const catalogQuery = useLegalMetrologyRegulationsData(inmetroEnabled)
  const fullCatalog = inmetroEnabled ? (catalogQuery.data ?? []) : []
  const scopedCategory = regulationCategoryForAssetTypeSlug(assetTypeSlug)
  const catalog =
    scopedCategory !== null
      ? fullCatalog.filter((entry) => entry.category === scopedCategory)
      : fullCatalog
  const [selectedRegulationId, setSelectedRegulationId] = useState<
    number | null
  >(null)
  const selectedRegulation =
    catalog.find((entry) => entry.id === selectedRegulationId) ?? null

  function applyRegulation(entry: LegalMetrologyRegulationCatalogEntry) {
    setSelectedRegulationId(entry.id)
    onChange(regulationCatalogToRegimePatch(entry))
  }

  const regimeLabel = METROLOGY_REGIME_LABELS[values.metrologyRegime]
  const caveat = regulationCatalogSecondaryCaveat()
  const showSecondaryCaveat =
    selectedRegulation !== null &&
    isSecondaryRegulationProvenance(selectedRegulation)

  return (
    <div className="space-y-5">
      <Field>
        <FieldLabel id="metrologyRegime-label">{t`Regime metrológico`}</FieldLabel>
        <SegmentedControl
          name="metrologyRegime"
          value={values.metrologyRegime}
          onValueChange={(value) => {
            if (!isMetrologyRegime(value)) return
            const entry =
              value === 'LEGAL' && !isLegal
                ? defaultRegulationForLegalRegime(
                    values,
                    catalog,
                    scopedCategory,
                  )
                : null
            if (entry) {
              applyRegulation(entry)
              return
            }
            onChange({ metrologyRegime: value })
          }}
          options={METROLOGY_REGIMES.map((regime) => ({
            value: regime,
            label: METROLOGY_REGIME_SHORT_LABELS[regime],
          }))}
          disabled={disabled}
          className="max-w-full flex-wrap"
          aria-labelledby="metrologyRegime-label"
        />
        <FieldDescription>
          {inmetroEnabled
            ? t`${regimeLabel}. Definido pelo enquadramento legal do instrumento, não pelo laboratório. “Metrologia legal” fixa a periodicidade de verificação por regulamento (Inmetro); habilita marcas de selagem e Marca de Reparo na OS.`
            : t`Definido pelo enquadramento legal do instrumento, não pelo laboratório. “Metrologia legal” segue a periodicidade de verificação do país.`}
        </FieldDescription>
      </Field>

      {values.metrologyRegime === 'LEGAL' ? (
        <div className="space-y-4 rounded-xl border p-4">
          {inmetroEnabled ? null : (
            <LegalIntervalSuggestion
              country={labCountry.country}
              assetTypeSlug={assetTypeSlug}
              values={values}
              onChange={onChange}
              disabled={disabled}
              installedAt={installedAt}
              hasModelApproval={hasModelApproval}
            />
          )}
          {catalog.length > 0 ? (
            <Field>
              <FieldLabel htmlFor="regulationCatalog">
                {t`Regulamento (catálogo)`}
              </FieldLabel>
              <Select
                value={
                  selectedRegulationId !== null
                    ? String(selectedRegulationId)
                    : ''
                }
                onValueChange={(value) => {
                  const entry = catalog.find(
                    (candidate) => String(candidate.id) === value,
                  )
                  if (entry) applyRegulation(entry)
                }}
                disabled={disabled}
              >
                <SelectTrigger id="regulationCatalog">
                  <span>
                    {selectedRegulation?.category ??
                      t`Selecione um regulamento para preencher`}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {catalog.map((entry) => (
                    <SelectItem key={entry.id} value={String(entry.id)}>
                      {entry.category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                {t`Preenche os campos abaixo a partir da Portaria escolhida — um padrão que você pode ajustar (o enquadramento depende do uso).`}
              </FieldDescription>
            </Field>
          ) : null}

          {selectedRegulation !== null &&
          selectedRegulation.kind === 'per_technology' &&
          selectedRegulation.byTechnology !== null ? (
            <Field>
              <FieldLabel htmlFor="regulationCatalogTechnology">
                {t`Tecnologia (catálogo)`}
              </FieldLabel>
              <Select
                value={values.regulatedTechnology}
                onValueChange={(value) => {
                  if (value)
                    onChange(
                      regulationTechnologyPatch(selectedRegulation, value),
                    )
                }}
                disabled={disabled}
              >
                <SelectTrigger id="regulationCatalogTechnology">
                  <span>
                    {values.regulatedTechnology || t`Selecione a tecnologia`}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(selectedRegulation.byTechnology).map(
                    ([technology, months]) => (
                      <SelectItem key={technology} value={technology}>
                        {technologyOption(technology, months)}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </Field>
          ) : null}

          <Field>
            <FieldLabel htmlFor="regulatedKind">
              {t`Tipo de periodicidade`}
            </FieldLabel>
            <Select
              value={regulatedKind}
              onValueChange={(value) => {
                if (value && isRegulatedKind(value))
                  onChange({ regulatedKind: value })
              }}
              disabled={disabled}
            >
              <SelectTrigger id="regulatedKind">
                <span>{REGULATED_KIND_LABELS[regulatedKind]}</span>
              </SelectTrigger>
              <SelectContent>
                {REGULATED_INTERVAL_KINDS.map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {REGULATED_KIND_LABELS[kind]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="regulationReference">
              {t`Referência do regulamento`}
            </FieldLabel>
            <Input
              id="regulationReference"
              value={values.regulationReference}
              onChange={(e) =>
                onChange({ regulationReference: e.target.value })
              }
              placeholder={
                inmetroEnabled
                  ? t`Ex.: Portaria Inmetro nº 157/2022`
                  : t`Ex.: número do regulamento ou da aprovação de modelo`
              }
              disabled={disabled}
              autoComplete="off"
            />
            {showSecondaryCaveat ? (
              <FieldDescription>
                <Trans>
                  <span className="text-warning-foreground">{caveat}</span> —
                  confirme o artigo da Portaria no Diário Oficial da União antes
                  de usar em certificado.
                </Trans>
              </FieldDescription>
            ) : null}
            {errors?.regulationReference ? (
              <FieldError>{errors.regulationReference}</FieldError>
            ) : null}
          </Field>

          {values.regulatedConfirmWithAuthority ? (
            <p className="text-sm text-warning-foreground">
              {confirmWithAuthorityText()}
            </p>
          ) : null}

          {regulatedKind === 'years_after_calendar_year' ? (
            <Field>
              <FieldLabel htmlFor="regulatedValueYears">
                {t`Periodicidade (anos)`}
              </FieldLabel>
              <Input
                id="regulatedValueYears"
                type="number"
                min={1}
                max={50}
                value={values.regulatedValueYears}
                onChange={(e) =>
                  onChange({ regulatedValueYears: e.target.value })
                }
                disabled={disabled}
              />
              <FieldDescription>
                {t`Conta a partir de 1º de janeiro do ano seguinte ao da verificação e vence em 31 de dezembro.`}
              </FieldDescription>
              {errors?.regulatedValueYears ? (
                <FieldError>{errors.regulatedValueYears}</FieldError>
              ) : null}
            </Field>
          ) : null}

          {regulatedKind === 'window' ? (
            <Field>
              <FieldLabel htmlFor="regulatedWindows">
                {t`Janelas de verificação`}
              </FieldLabel>
              <Select
                value={windowPresetOf(values.regulatedWindows)}
                onValueChange={(value) => {
                  if (value === 'annual' || value === 'semiannual') {
                    onChange({ regulatedWindows: WINDOW_PRESETS[value] })
                  }
                }}
                disabled={disabled}
              >
                <SelectTrigger id="regulatedWindows">
                  <span>
                    {windowPresetLabel(windowPresetOf(values.regulatedWindows))}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="annual">
                    {windowPresetLabel('annual')}
                  </SelectItem>
                  <SelectItem value="semiannual">
                    {windowPresetLabel('semiannual')}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldDescription>
                {t`A próxima verificação cai na primeira janela que começa depois da última.`}
              </FieldDescription>
              {errors?.regulatedWindows ? (
                <FieldError>{errors.regulatedWindows}</FieldError>
              ) : null}
            </Field>
          ) : null}

          {regulatedKind !== 'not_nationally_fixed' &&
          regulatedKind !== 'years_after_calendar_year' &&
          regulatedKind !== 'window' ? (
            <Field>
              <FieldLabel htmlFor="regulatedValueMonths">
                {t`Periodicidade (meses)`}
              </FieldLabel>
              <Input
                id="regulatedValueMonths"
                type="number"
                min={1}
                max={600}
                value={values.regulatedValueMonths}
                onChange={(e) =>
                  onChange({ regulatedValueMonths: e.target.value })
                }
                disabled={disabled}
              />
              {errors?.regulatedValueMonths ? (
                <FieldError>{errors.regulatedValueMonths}</FieldError>
              ) : null}
            </Field>
          ) : null}

          {anchorOptions ? (
            <Field>
              <FieldLabel htmlFor="regulatedAnchor">
                {t`Âncora da contagem`}
              </FieldLabel>
              <Select
                value={values.regulatedAnchor}
                onValueChange={(value) => {
                  if (value) onChange({ regulatedAnchor: value })
                }}
                disabled={disabled}
              >
                <SelectTrigger id="regulatedAnchor">
                  <span>
                    {REGULATED_ANCHOR_LABELS[values.regulatedAnchor] ??
                      values.regulatedAnchor}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {anchorOptions.map((anchor) => (
                    <SelectItem key={anchor} value={anchor}>
                      {REGULATED_ANCHOR_LABELS[anchor]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors?.regulatedAnchor ? (
                <FieldError>{errors.regulatedAnchor}</FieldError>
              ) : null}
            </Field>
          ) : null}

          {regulatedKind === 'ends_on_december_31' ? (
            <label className="flex items-start gap-3 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={values.regulatedContinueLatePeriod}
                onCheckedChange={(checked) =>
                  onChange({ regulatedContinueLatePeriod: Boolean(checked) })
                }
                disabled={disabled}
              />
              <span>
                <span className="font-medium">
                  {t`Verificação atrasada continua o período anterior`}
                </span>
                <span className="text-muted-foreground block">
                  {t`Feita até um ano depois do vencimento, a nova verificação conta a partir do vencimento anterior.`}
                </span>
              </span>
            </label>
          ) : null}

          {regulatedKind === 'per_technology' ? (
            <Field>
              <FieldLabel htmlFor="regulatedTechnology">
                {t`Tecnologia do instrumento`}
              </FieldLabel>
              <Input
                id="regulatedTechnology"
                value={values.regulatedTechnology}
                onChange={(e) =>
                  onChange({ regulatedTechnology: e.target.value })
                }
                placeholder={t`Ex.: diafragma, ultrassônico…`}
                disabled={disabled}
                autoComplete="off"
              />
              {errors?.regulatedTechnology ? (
                <FieldError>{errors.regulatedTechnology}</FieldError>
              ) : null}
            </Field>
          ) : null}

          {regulatedKind === 'not_nationally_fixed' ? (
            <Field>
              <FieldLabel htmlFor="regulatedNote">{t`Observação`}</FieldLabel>
              <Input
                id="regulatedNote"
                value={values.regulatedNote}
                onChange={(e) => onChange({ regulatedNote: e.target.value })}
                placeholder={t`Ex.: sem periodicidade Inmetro; ANEEL é regime distinto.`}
                disabled={disabled}
                autoComplete="off"
              />
            </Field>
          ) : null}

          <LegalDuePreview
            values={values}
            lastVerificationDate={lastVerificationDate}
            installedAt={installedAt}
          />

          {inmetroEnabled ? (
            <label className="flex items-start gap-3 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={values.regulatedOperationalizedByDelegate}
                onCheckedChange={(checked) =>
                  onChange({
                    regulatedOperationalizedByDelegate: Boolean(checked),
                  })
                }
                disabled={disabled}
              />
              <span>
                <span className="font-medium">
                  {t`Cadência operacionalizada pelo Ipem`}
                </span>
                <span className="text-muted-foreground block">
                  {t`Marque para balanças/bombas/esfigmomanômetros — a data é indicativa (o Ipem agenda), não um prazo nacional fixo.`}
                </span>
              </span>
            </label>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
