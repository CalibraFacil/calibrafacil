import { CircleCheckIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Badge } from '@calibra-facil/ui/badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { ExecuteSection } from './execute-section'
import { formatCalibrationValue } from '@calibra-facil/shared'
import { type ReferenceStandard } from '@/features/jobs/execution'
import type { useAssetUnitConversion } from '../use-asset-unit-conversion'

function missingCertificatePdfText(standards: ReferenceStandard[]) {
  const name = standards[0]?.name
  return standards.length === 1
    ? t`O padrão ${name} ainda não possui PDF do certificado original.`
    : plural(
        { count: standards.length },
        {
          0: '0 padrões selecionados ainda não possuem PDF do certificado original.',
          one: '# padrão selecionado ainda não possui PDF do certificado original.',
          other:
            '# padrões selecionados ainda não possuem PDF do certificado original.',
        },
      )
}

function certificateNumberText(certificateNumber: string) {
  return t`Cert: ${certificateNumber}`
}

function expiresInDaysText(days: number) {
  return t`Vence em ${days}d`
}

export function ExecuteStandardsCard({
  open,
  onOpenChange,
  step,
  complete,
  hasMassCompositionColumns,
  selectedStandardIds,
  selectedStandardsMissingCertificatePdf,
  standardsData,
  onToggleStandard,
  convertValueToDisplayUnit,
  displayUnitFor,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  step?: number
  complete?: boolean
  hasMassCompositionColumns: boolean
  selectedStandardIds: number[]
  selectedStandardsMissingCertificatePdf: ReferenceStandard[]
  standardsData: ReferenceStandard[]
  onToggleStandard: (standardId: number) => void
  convertValueToDisplayUnit: ReturnType<
    typeof useAssetUnitConversion
  >['convertValueToDisplayUnit']
  displayUnitFor: ReturnType<typeof useAssetUnitConversion>['displayUnitFor']
}) {
  return (
    <ExecuteSection
      step={step}
      complete={complete}
      open={open}
      onOpenChange={onOpenChange}
      title={t`Padrões de referência`}
      status={
        selectedStandardIds.length > 0 ? (
          <Badge variant="secondary" className="tabular-nums">
            {plural(
              { count: selectedStandardIds.length },
              {
                0: '0 selecionados',
                one: '# selecionado',
                other: '# selecionados',
              },
            )}
          </Badge>
        ) : null
      }
      description={
        hasMassCompositionColumns
          ? t`Padrões usados fora da composição de pesos (estação meteorológica, termohigrômetro, barômetro). Os pesos escolhidos na composição entram no certificado sozinhos.`
          : t`Toque nos padrões usados nesta calibração; eles formam a cadeia de rastreabilidade do certificado.`
      }
    >
      {selectedStandardsMissingCertificatePdf.length > 0 && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${STATUS_TONE.warning.alert}`}
        >
          {missingCertificatePdfText(selectedStandardsMissingCertificatePdf)}
        </div>
      )}
      <div className="grid gap-2 lg:grid-cols-2">
        {standardsData.map((std) => (
          <button
            type="button"
            key={std.id}
            disabled={std.isExpired}
            aria-pressed={selectedStandardIds.includes(std.id)}
            className={`min-h-16 rounded-lg border px-4 py-3 text-left outline-none transition-[background-color,border-color,opacity] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] motion-reduce:active:scale-100 ${
              selectedStandardIds.includes(std.id)
                ? 'border-primary/48 bg-primary/4 shadow-xs/5'
                : 'bg-background hover:bg-accent/40'
            } ${std.isExpired ? 'cursor-not-allowed opacity-56' : 'cursor-pointer'}`}
            onClick={() => !std.isExpired && onToggleStandard(std.id)}
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <span className="block truncate font-medium">{std.name}</span>
                <p className="mt-1 truncate text-xs text-muted-foreground tabular-nums">
                  {certificateNumberText(std.certificateNumber)}
                  {!std.certificateDocument && ` | ${t`PDF pendente`}`}
                  {std.uncertainty != null &&
                    ` | U: ${formatCalibrationValue(
                      convertValueToDisplayUnit(
                        std.uncertainty,
                        std.uncertaintyUnit,
                      ),
                    )} ${displayUnitFor(std.uncertaintyUnit) || ''}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {std.isExpired ? (
                  <Badge variant="error">
                    <Trans>Vencido</Trans>
                  </Badge>
                ) : std.daysUntilExpiry <= 30 ? (
                  <Badge variant="warning">
                    {expiresInDaysText(std.daysUntilExpiry)}
                  </Badge>
                ) : null}
                {selectedStandardIds.includes(std.id) && (
                  <CircleCheckIcon className="h-5 w-5 text-primary" />
                )}
              </div>
            </div>
          </button>
        ))}
      </div>
    </ExecuteSection>
  )
}
