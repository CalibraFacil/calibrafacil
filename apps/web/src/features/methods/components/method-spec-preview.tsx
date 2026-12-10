import { type ReactNode } from 'react'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import {
  FunctionIcon,
  TaskDone01Icon,
  TextFontIcon,
} from '@hugeicons/core-free-icons'
import {
  CalibrationCertificateIcon,
  UncertaintyBudgetIcon,
} from '@calibra-facil/ui/metrology-icons'

import { Badge } from '@calibra-facil/ui/badge'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { DetailsItem, DetailsList } from '@calibra-facil/ui/details-list'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { cn } from '@calibra-facil/ui/utils'
import { NUMERIC_CELL, ValueTable } from '@/shared/value-table'
import { reportingRoleLabel } from '@/features/methods/reporting-roles'

/**
 * The read-only "specification" view of a method: input fields, formulas,
 * acceptance criteria, type-B uncertainty components, and the certificate-content
 * summary. Extracted from the method detail page so the same surface can be reused
 * (e.g. in the from-template adoption flow) — the spec a user reviews before
 * adopting must be byte-identical to what the published detail page shows.
 *
 * Prop is a hand-written STRUCTURAL read-shape (only the fields this component
 * renders, with widened field types) so any compatible spec satisfies it: the
 * detail page passes a `MethodDetail`, and the from-template wizard passes a
 * zod-narrowed catalog `spec` (see `../template-spec.ts`) — both assignable here
 * without an `as` cast.
 */
export type MethodSpec = {
  dataFields: ReadonlyArray<{
    key: string
    label: string
    type: string
    unit?: string | null
    required?: boolean | null
  }>
  formulas: ReadonlyArray<{
    outputKey: string
    label?: string | null
    expression: string
    unit?: string | null
    reporting?: { role?: string | null } | null
  }>
  /** GUM measurement models (volume/humidity); absent on formula-based methods. */
  measurementModels?: ReadonlyArray<{
    key?: string | null
    label?: string | null
    measurand?: string | null
    expression?: string | null
    outputUnit?: string | null
  }> | null
  validations: ReadonlyArray<{
    leftExpression: string
    operator: string
    rightExpression: string
    severity: string
    message?: string | null
  }>
  uncertaintyParams: ReadonlyArray<{
    name: string
    value: string | number
    distribution: string
    degreesOfFreedom?: number | null
  }>
  certificateContent?: {
    procedureCode?: string | null
    referenceStandards?: ReadonlyArray<string> | null
    sections?: ReadonlyArray<unknown> | null
  } | null
}

function hasCertificateContent(method: MethodSpec): boolean {
  const content = method.certificateContent
  if (!content) return false
  return Boolean(
    (content.procedureCode ?? '').trim() ||
    (content.referenceStandards?.length ?? 0) > 0 ||
    (content.sections?.length ?? 0) > 0,
  )
}

/**
 * The method as a procedure document: numbered sections (inputs, calculation,
 * acceptance, uncertainty budget, certificate content) in one card, each with
 * a heading, a count and its content. The from-template wizard shows the same
 * document before a lab adopts a template.
 */
export function MethodSpecPreview({ method }: { method: MethodSpec }) {
  const modelCount = method.measurementModels?.length ?? 0
  const budgetCount = method.uncertaintyParams.length + modelCount
  const hasBudget = budgetCount > 0
  // Fields, formulas and criteria always show; the budget and the
  // certificate content follow when the method has them.
  const budgetNumber = 4
  const certificateNumber = hasBudget ? 5 : 4

  return (
    <Panel className="divide-y">
      <SpecBlock
        number={1}
        icon={TextFontIcon}
        title="Campos de entrada"
        description="O que o técnico informa ou o sistema lê a cada ponto."
        count={method.dataFields.length}
      >
        {method.dataFields.length === 0 ? (
          <EmptyNote>Nenhum campo de entrada definido.</EmptyNote>
        ) : (
          <ValueTable label="Campos de entrada" minWidth="min-w-[32rem]">
            <TableHeader>
              <TableRow>
                <TableHead>Campo</TableHead>
                <TableHead>Chave</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Unidade</TableHead>
                <TableHead>Obrigatório</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {method.dataFields.map((field) => (
                <TableRow key={field.key}>
                  <TableCell className="font-medium">{field.label}</TableCell>
                  <TableCell className="font-mono text-[0.8125rem] text-muted-foreground">
                    {field.key}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{field.type}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {field.unit || '—'}
                  </TableCell>
                  <TableCell>
                    {field.required ? (
                      // Required is a property of the field, not a fault: a
                      // quiet badge, not an error-red one.
                      <Badge variant="outline">obrigatório</Badge>
                    ) : (
                      <span className="text-muted-foreground">opcional</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ValueTable>
        )}
      </SpecBlock>

      <SpecBlock
        number={2}
        icon={FunctionIcon}
        title="Fórmulas"
        description="Cálculo do resultado, em ordem de avaliação."
        count={method.formulas.length}
      >
        {method.formulas.length === 0 ? (
          <EmptyNote>
            {modelCount > 0
              ? 'Sem fórmulas explícitas — resultado via modelo de medição (GUM) abaixo.'
              : 'Nenhuma fórmula definida.'}
          </EmptyNote>
        ) : (
          <ol className="space-y-3">
            {method.formulas.map((formula, index) => (
              <li key={formula.outputKey} className="flex gap-3">
                <span className="mt-0.5 w-5 shrink-0 text-end font-mono text-muted-foreground text-xs tabular-nums">
                  {index + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sm">
                      {formula.label || formula.outputKey}
                    </span>
                    <span className="font-mono text-muted-foreground text-xs">
                      {formula.outputKey}
                    </span>
                    {formula.unit ? (
                      <Badge variant="secondary">{formula.unit}</Badge>
                    ) : null}
                    {formula.reporting?.role ? (
                      <Badge variant="outline">
                        {reportingRoleLabel(formula.reporting.role)}
                      </Badge>
                    ) : null}
                  </div>
                  <Expression>{formula.expression}</Expression>
                </div>
              </li>
            ))}
          </ol>
        )}
      </SpecBlock>

      <SpecBlock
        number={3}
        icon={TaskDone01Icon}
        title="Critérios de aceitação"
        description="Condições avaliadas antes de aprovar o resultado."
        count={method.validations.length}
      >
        {method.validations.length === 0 ? (
          <EmptyNote>Nenhum critério definido.</EmptyNote>
        ) : (
          <ul className="space-y-2.5">
            {method.validations.map((validation, index) => (
              <li
                key={`${validation.leftExpression}-${validation.operator}-${validation.rightExpression}-${index}`}
                className="flex flex-col gap-1.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <Expression className="mt-0 flex-1">
                    {validation.leftExpression} {validation.operator}{' '}
                    {validation.rightExpression}
                  </Expression>
                  <StatusBadge
                    tone={
                      validation.severity === 'error' ? 'critical' : 'warning'
                    }
                    className="shrink-0"
                  >
                    {validation.severity === 'error' ? 'Erro' : 'Aviso'}
                  </StatusBadge>
                </div>
                {validation.message ? (
                  <p className="text-pretty text-muted-foreground text-sm">
                    {validation.message}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SpecBlock>

      {hasBudget ? (
        <SpecBlock
          number={budgetNumber}
          icon={UncertaintyBudgetIcon}
          title="Orçamento de incerteza"
          description="Fontes de incerteza combinadas no resultado (GUM)."
          count={budgetCount}
        >
          <div className="space-y-6">
            {modelCount > 0 ? (
              <div className="space-y-2.5">
                <h4 className="font-medium text-sm">Modelo de medição (GUM)</h4>
                <ul className="space-y-3">
                  {method.measurementModels?.map((model, index) => (
                    <li key={model.key ?? model.measurand ?? `gum-${index}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm">
                          {model.label ||
                            model.measurand ||
                            model.key ||
                            'Modelo'}
                        </span>
                        {model.measurand && (model.label || model.key) ? (
                          <span className="font-mono text-muted-foreground text-xs">
                            {model.measurand}
                          </span>
                        ) : null}
                        {model.outputUnit ? (
                          <Badge variant="secondary">{model.outputUnit}</Badge>
                        ) : null}
                      </div>
                      {model.expression ? (
                        <Expression>{model.expression}</Expression>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {method.uncertaintyParams.length > 0 ? (
              <div className="space-y-2.5">
                <h4 className="font-medium text-sm">
                  Componentes de incerteza (tipo B)
                </h4>
                <ValueTable
                  label="Componentes de incerteza tipo B"
                  minWidth="min-w-[28rem]"
                >
                  <TableHeader>
                    <TableRow>
                      <TableHead>Componente</TableHead>
                      <TableHead className="text-end">Valor</TableHead>
                      <TableHead>Distribuição</TableHead>
                      <TableHead className="text-end">ν efetivo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {method.uncertaintyParams.map((component) => (
                      <TableRow key={component.name}>
                        <TableCell className="font-medium">
                          {component.name}
                        </TableCell>
                        <TableCell className={NUMERIC_CELL}>
                          {component.value}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {component.distribution}
                          </Badge>
                        </TableCell>
                        <TableCell className={NUMERIC_CELL}>
                          {component.degreesOfFreedom || '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ValueTable>
              </div>
            ) : null}
          </div>
        </SpecBlock>
      ) : null}

      {hasCertificateContent(method) ? (
        <SpecBlock
          number={certificateNumber}
          icon={CalibrationCertificateIcon}
          title="Conteúdo do certificado"
          description="Textos e blocos que acompanham os certificados gerados."
        >
          <DetailsList>
            {method.certificateContent?.procedureCode ? (
              <DetailsItem label="Procedimento" mono>
                {method.certificateContent.procedureCode}
              </DetailsItem>
            ) : null}
            {(method.certificateContent?.referenceStandards?.length ?? 0) >
            0 ? (
              <DetailsItem label="Normas de referência">
                {method.certificateContent?.referenceStandards?.join(', ')}
              </DetailsItem>
            ) : null}
            {(method.certificateContent?.sections?.length ?? 0) > 0 ? (
              <DetailsItem label="Blocos de texto">
                {method.certificateContent?.sections?.length} seç
                {(method.certificateContent?.sections?.length ?? 0) === 1
                  ? 'ão'
                  : 'ões'}
              </DetailsItem>
            ) : null}
          </DetailsList>
        </SpecBlock>
      ) : null}
    </Panel>
  )
}

function SpecBlock({
  number,
  icon,
  title,
  description,
  count,
  children,
}: {
  number: number
  icon: IconSvgElement
  title: string
  description?: string
  count?: number
  children: ReactNode
}) {
  return (
    <section className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <HugeiconsIcon icon={icon} aria-hidden className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-baseline gap-2 font-semibold text-sm">
            <span className="font-mono font-normal text-muted-foreground text-xs tabular-nums">
              {number}
            </span>
            {title}
          </h3>
          {description ? (
            <p className="text-muted-foreground text-sm">{description}</p>
          ) : null}
        </div>
        {count !== undefined ? (
          <span className="font-mono text-muted-foreground text-xs tabular-nums">
            {count}
          </span>
        ) : null}
      </div>
      <div className="mt-4 sm:ps-11">{children}</div>
    </section>
  )
}

function Expression({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <code
      className={cn(
        'mt-1.5 block max-w-full overflow-x-auto rounded-md border bg-muted/48 px-2.5 py-2 font-mono text-xs leading-relaxed',
        className,
      )}
    >
      {children}
    </code>
  )
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-sm">{children}</p>
}
