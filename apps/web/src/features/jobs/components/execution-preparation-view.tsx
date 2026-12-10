import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { PageMeta } from '@calibra-facil/ui/page-header'
import {
  CalibrationMethodIcon,
  MeasuringInstrumentIcon,
  ReferenceStandardIcon,
} from '@calibra-facil/ui/metrology-icons'
import { formatCalibrationValue } from '@calibra-facil/shared'
import { pluralize } from '@calibra-facil/shared/format'
import { formatDateTime } from '@/features/jobs/detail-model'
import { formatStandardDate } from '@/features/standards/dates'
import type { JobReviewModel } from './review-render-helpers'
import type { JobDetailData } from '../job-detail-types'
import { JobSection } from './job-section'

/**
 * The main column of an open job before there is evidence to review: why it
 * came back (if rejected), the instrument's frozen specifications to compare
 * with the physical one, the method the bench will follow and the standards
 * already linked.
 */
export function ExecutionPreparationView({
  job,
  review,
}: {
  job: JobDetailData
  review: JobReviewModel
}) {
  const {
    reviewContextItems,
    reviewDataFields,
    reviewFormulas,
    reviewValidations,
    reviewStandards,
  } = review

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {job.status === 'REJECTED' && job.rejectionReason ? (
        <Alert variant="error">
          <AlertTitle>Devolvida para correção</AlertTitle>
          <AlertDescription>
            <p className="text-pretty">{job.rejectionReason}</p>
            {job.rejectedAt ? (
              <p className="text-xs">
                Rejeitada em {formatDateTime(job.rejectedAt)}
                {job.rejectorName ? ` por ${job.rejectorName}` : ''}
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <JobSection
        icon={MeasuringInstrumentIcon}
        title="Especificações do instrumento"
        description="Congeladas na abertura. Confira com a ficha física antes da primeira leitura."
      >
        {reviewContextItems.length > 0 ? (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {reviewContextItems.map((item) => (
              <div key={item.key} className="min-w-0">
                <dt className="text-muted-foreground text-xs">{item.label}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words font-mono text-[0.8125rem] leading-snug tabular-nums">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-muted-foreground text-sm">
            Nenhuma especificação técnica foi congelada nesta calibração.
          </p>
        )}
      </JobSection>

      <JobSection
        icon={CalibrationMethodIcon}
        title={job.methodSnapshot.methodName || 'Método de calibração'}
        description="Versão congelada: a execução, o certificado e a auditoria dos cálculos usam este snapshot."
        adornment={
          job.methodSnapshot.methodVersion ? (
            <Badge variant="outline" className="font-mono">
              v{job.methodSnapshot.methodVersion}
            </Badge>
          ) : null
        }
      >
        <PageMeta
          className="mt-0"
          items={[
            {
              id: 'fields',
              label: pluralize(
                reviewDataFields.length,
                'campo de entrada',
                'campos de entrada',
              ),
            },
            {
              id: 'formulas',
              label: pluralize(reviewFormulas.length, 'fórmula', 'fórmulas'),
            },
            {
              id: 'criteria',
              label: pluralize(
                reviewValidations.length,
                'critério de aceitação',
                'critérios de aceitação',
              ),
            },
          ]}
        />
        {reviewValidations.length > 0 ? (
          <ul className="mt-3 flex flex-col divide-y rounded-lg border">
            {reviewValidations.map((validation, index) => (
              <li
                key={`${validation.leftExpression}-${validation.operator}-${validation.rightExpression}-${index}`}
                className="px-3 py-2 text-pretty text-sm"
              >
                {validation.message}
              </li>
            ))}
          </ul>
        ) : null}
      </JobSection>

      {reviewStandards.length > 0 ? (
        <JobSection
          icon={ReferenceStandardIcon}
          title="Padrões vinculados"
          description="Rastreabilidade prevista antes da execução."
          adornment={
            <span className="text-muted-foreground text-sm tabular-nums">
              {reviewStandards.length}
            </span>
          }
          bodyClassName="px-0 pb-0 sm:px-0 sm:pb-0"
        >
          <ul className="flex flex-col divide-y border-t">
            {reviewStandards.map((standard) => (
              <li
                key={standard.id}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-balance font-medium text-sm">
                    {standard.name}
                  </p>
                  <p className="break-all font-mono text-muted-foreground text-xs">
                    {standard.certificateNumber}
                  </p>
                </div>
                <div className="shrink-0 text-muted-foreground text-xs tabular-nums sm:text-end">
                  <p>
                    Calibrado {formatStandardDate(standard.calibrationDate)}
                  </p>
                  {standard.uncertainty != null ? (
                    <p className="font-mono">
                      U = {formatCalibrationValue(standard.uncertainty)}{' '}
                      {standard.uncertaintyUnit || ''} (k=
                      {standard.coverageFactor})
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </JobSection>
      ) : null}
    </div>
  )
}
