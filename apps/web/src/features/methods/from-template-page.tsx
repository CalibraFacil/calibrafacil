import { Trans } from '@lingui/react/macro'
import { t } from '@lingui/core/macro'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
} from 'lucide-react'
import { CalibrationMethodIcon } from '@calibra-facil/ui/metrology-icons'
import type {
  MethodFromTemplateInput,
  MethodTemplateCatalogEntry,
} from '@calibra-facil/client-runtime'

import { calibraApi } from '@/utils/api'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import {
  Panel,
  PanelHeader,
  StaggerGroup,
  StaggerItem,
} from '@calibra-facil/ui/instrument-panel'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { assetTypesQueryOptions } from '@/features/assets/queries'

import { useMethodTemplatesData } from './queries'
import {
  disciplineLabel,
  parseTemplateSpec,
  shortSourceSigla,
} from './template-spec'
import { MethodSpecPreview } from './components/method-spec-preview'
import { TemplateGovernancePanel } from './components/template-governance-panel'
import {
  WizardStepper,
  type FromTemplateStepKey,
} from './components/wizard-stepper'
import type { FromTemplateSearch } from './from-template-search'

/**
 * "Criar método a partir de modelo" — the 3-step adoption wizard.
 *
 * Compliance (design §3): catalog cards have NO adopt affordance (only "Revisar
 * contexto"), so adoption is only reachable THROUGH the mandatory context screen;
 * adoption creates a DRAFT (never published, never accredited); the three
 * acknowledgements are required and recorded; acknowledging is explicitly NOT the
 * lab's §7.2.1.5 verification.
 *
 * The active step and the selected template are derived from the `search` prop
 * (URL search params), NOT from local state. Transitions call `navigate` so
 * browser-back walks the wizard steps (REQ-FTPL-004).
 */
export function FromTemplatePage({ search }: { search: FromTemplateSearch }) {
  const navigate = useNavigate()
  const { data: templates, isLoading, error } = useMethodTemplatesData()

  // Derive the active step from search param. Default to 'catalog'.
  // REQ-FTPL-001 / REQ-FTPL-002: absent or unknown → 'catalog'.
  const rawStep = search.step
  const templateParam = search.template ?? null

  // REQ-FTPL-005: if step is context/confirm but template is missing or
  // doesn't match a loaded template, fall back to catalog.
  const selected =
    templates?.find((entry) => entry.templateKey === templateParam) ?? null

  const step: FromTemplateStepKey =
    rawStep === 'context' || rawStep === 'confirm'
      ? selected !== null
        ? rawStep
        : 'catalog'
      : 'catalog'

  const { data: assetTypesData } = useQuery(assetTypesQueryOptions())
  const assetTypes = assetTypesData?.data ?? []

  // Derived (NO useEffect): the slug default + the user's optional override.
  const slugResolvedAssetTypeId =
    assetTypes.find((type) => type.slug === selected?.assetTypeSlug)?.id ?? null

  // Navigate forward — push a new history entry (REQ-FTPL-004 requires push,
  // not replace, so that browser-back returns to the previous step).
  const goToStep = (
    newStep: FromTemplateStepKey,
    templateKey?: string | null,
  ) => {
    navigate({
      to: '/dashboard/methods/from-template',
      search:
        newStep === 'catalog'
          ? {}
          : { step: newStep, template: templateKey ?? templateParam ?? '' },
    })
  }

  // REQ-FTPL-003: clicking "Revisar contexto" navigates to context step.
  const openContext = (entry: MethodTemplateCatalogEntry) => {
    navigate({
      to: '/dashboard/methods/from-template',
      search: { step: 'context', template: entry.templateKey },
    })
  }

  // REQ-FTPL-006: stepper step-select navigates to that step's search params.
  const handleStepSelect = (clickedStep: FromTemplateStepKey) => {
    if (clickedStep === 'catalog') {
      navigate({
        to: '/dashboard/methods/from-template',
        search: {},
      })
    } else {
      navigate({
        to: '/dashboard/methods/from-template',
        search: { step: clickedStep, template: templateParam ?? '' },
      })
    }
  }

  const adopt = useMutation({
    mutationFn: (input: MethodFromTemplateInput) =>
      calibraApi.methods.fromTemplate({ body: input }),
    onSuccess: (method) => {
      toast.success(t`Rascunho criado a partir do modelo — pendente de revisão`)
      navigate({
        to: '/dashboard/methods/$id',
        params: { id: String(method.id) },
      })
    },
    onError: (mutationError) =>
      toast.error(
        mutationError instanceof Error
          ? mutationError.message
          : t`Falha ao criar o método`,
      ),
  })

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Métodos de calibração`,
          render: <Link to="/dashboard/methods" />,
        }}
        title={t`Novo método a partir de modelo`}
        description={t`Modelos curados, fundamentados em guias publicados. Cada modelo entra como RASCUNHO e exige a verificação do seu laboratório antes do uso.`}
      />
      {/* REQ-FTPL-006: completed steps are clickable via handleStepSelect */}
      <WizardStepper current={step} onStepSelect={handleStepSelect} />

      {step === 'catalog' ? (
        <CatalogStep
          templates={templates}
          isLoading={isLoading}
          hasError={Boolean(error)}
          onReview={openContext}
        />
      ) : null}

      {step === 'context' && selected ? (
        <ContextStep
          entry={selected}
          onBack={() => goToStep('catalog')}
          onConfirm={() => goToStep('confirm')}
        />
      ) : null}

      {step === 'confirm' && selected ? (
        <ConfirmStep
          key={selected.templateKey}
          entry={selected}
          assetTypes={assetTypes}
          slugResolvedAssetTypeId={slugResolvedAssetTypeId}
          isPending={adopt.isPending}
          onBack={() => goToStep('context')}
          onSubmit={(payload) => adopt.mutate(payload)}
        />
      ) : null}
    </PageContainer>
  )
}

/**
 * REQ-FTPL-007: ConfirmStep is a separate component that receives `key` from
 * the parent (keyed by templateKey). On re-mount the ack checkboxes are
 * derived from fresh local state — no `useEffect` needed.
 */
function ConfirmStep({
  entry,
  assetTypes,
  slugResolvedAssetTypeId,
  isPending,
  onBack,
  onSubmit,
}: {
  entry: MethodTemplateCatalogEntry
  assetTypes: { id: number; slug: string | null; name: string }[]
  slugResolvedAssetTypeId: number | null
  isPending: boolean
  onBack: () => void
  onSubmit: (payload: MethodFromTemplateInput) => void
}) {
  const [name, setName] = useState(entry.defaultName)
  const [ackRead, setAckRead] = useState(false)
  const [ackDuty, setAckDuty] = useState(false)
  const [ackDraft, setAckDraft] = useState(false)
  const [assetTypeChoice, setAssetTypeChoice] = useState<number | null>(null)

  const effectiveAssetTypeId = assetTypeChoice ?? slugResolvedAssetTypeId
  const templateAssetType =
    assetTypes.find((type) => type.id === slugResolvedAssetTypeId)?.name ??
    entry.assetTypeSlug ??
    '—'

  // Derived gate — NO useEffect.
  const canSubmit =
    ackRead && ackDuty && ackDraft && name.trim().length >= 2 && !isPending

  const submit = () => {
    if (!canSubmit) return
    const acceptedVerificarRefs = entry.governance.verificarItems
      .filter((item) => item.severity === 'action')
      .map((item) => item.ref)
      .filter((ref): ref is string => typeof ref === 'string')
    onSubmit({
      templateKey: entry.templateKey,
      name: name.trim(),
      assetTypeId: effectiveAssetTypeId,
      acknowledgements: {
        readVerificarAndOmitted: true,
        acceptsVerificationDuty: true,
        understandsDraftGate: true,
        acknowledgedAt: new Date().toISOString(),
        templateVersion: entry.templateVersion,
        acceptedVerificarRefs,
      },
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <Panel className="divide-y">
        <section className="flex flex-col gap-4 p-4 sm:p-5">
          <PanelHeader
            title={`Adotar: ${entry.defaultName}`}
            description={t`Dê um nome ao método e confirme o tipo de instrumento.`}
          />
          <Field label={t`Nome do método`}>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label={t`Nome do método`}
            />
          </Field>

          <Field
            label={t`Tipo de instrumento`}
            description={
              <Trans>
                Padrão do modelo:{' '}
                <span className="font-medium">{templateAssetType}</span>. Ajuste
                se este método se aplica a outro tipo.
              </Trans>
            }
          >
            <Select
              value={
                effectiveAssetTypeId != null
                  ? String(effectiveAssetTypeId)
                  : undefined
              }
              onValueChange={(value) => setAssetTypeChoice(Number(value))}
            >
              <SelectTrigger aria-label={t`Tipo de instrumento`}>
                <SelectValue placeholder={t`Selecione o tipo de instrumento`} />
              </SelectTrigger>
              <SelectContent>
                {assetTypes.map((type) => (
                  <SelectItem key={type.id} value={String(type.id)}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </section>

        <fieldset className="flex flex-col gap-3 p-4 sm:p-5">
          <legend className="mb-3 font-semibold text-sm">
            {t`Reconhecimentos (registrados na trilha de auditoria)`}
          </legend>
          <AckRow checked={ackRead} onChange={setAckRead}>
            {t`Li os itens [VERIFICAR] e os componentes situacionais deste modelo.`}
          </AckRow>
          <AckRow checked={ackDuty} onChange={setAckDuty}>
            <Trans>
              Assumo o dever do meu laboratório de VERIFICAR e VALIDAR este
              método antes de usá-lo.{' '}
              <span className="font-medium text-foreground">
                reconheço que marcar estas caixas NÃO constitui essa
                verificação.
              </span>
            </Trans>
          </AckRow>
          <AckRow checked={ackDraft} onChange={setAckDraft}>
            {t`Entendo que isto cria um RASCUNHO; o método não calibra até passar por Revisão técnica e Aprovação da qualidade (Publicado).`}
          </AckRow>
        </fieldset>
      </Panel>

      <FormActions
        status={t`Após criar, você irá para o rascunho para "Solicitar aprovação".`}
      >
        <Button variant="ghost" onClick={onBack}>
          <ChevronLeftIcon />
          {t`Voltar`}
        </Button>
        <Button disabled={!canSubmit} loading={isPending} onClick={submit}>
          {isPending ? t`Criando…` : t`Criar rascunho`}
        </Button>
      </FormActions>
    </div>
  )
}

function CatalogStep({
  templates,
  isLoading,
  hasError,
  onReview,
}: {
  templates: MethodTemplateCatalogEntry[] | undefined
  isLoading: boolean
  hasError: boolean
  onReview: (entry: MethodTemplateCatalogEntry) => void
}) {
  if (isLoading) {
    return (
      <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_unused, index) => (
          <StaggerItem key={index}>
            <Panel className="space-y-3 p-4">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-7 w-full rounded-lg" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-9 w-full rounded-md" />
            </Panel>
          </StaggerItem>
        ))}
      </StaggerGroup>
    )
  }
  if (hasError) {
    return (
      <Alert variant="error">
        <CircleAlertIcon />
        <AlertTitle>{t`Falha ao carregar os modelos`}</AlertTitle>
        <AlertDescription>
          {t`Não foi possível carregar o catálogo de modelos. Atualize a página para tentar novamente.`}
        </AlertDescription>
      </Alert>
    )
  }
  if (!templates || templates.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          titleAs="h2"
          icon={CalibrationMethodIcon}
          title={t`Nenhum modelo disponível`}
          description={t`Só aparecem aqui os modelos com contexto metrológico completo. Volte em breve — o catálogo cresce conforme novos modelos são validados.`}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* One responsive grid across all templates: each discipline currently has
          a single template, so a per-discipline grid would strand a lone card in
          a 3-column row. Cards carry their own discipline label instead. */}
      <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {templates.map((entry) => (
          <StaggerItem key={entry.templateKey}>
            <TemplateCard entry={entry} onReview={onReview} />
          </StaggerItem>
        ))}
      </StaggerGroup>
      <p className="text-center text-xs text-muted-foreground">
        <Trans>
          Todos os modelos entram como{' '}
          <span className="font-medium">Rascunho · Não acreditado</span> e
          exigem a verificação do seu laboratório antes do uso.
        </Trans>
      </p>
    </div>
  )
}

function TemplateCard({
  entry,
  onReview,
}: {
  entry: MethodTemplateCatalogEntry
  onReview: (entry: MethodTemplateCatalogEntry) => void
}) {
  const sources = entry.governance.sources
  const toVerify = entry.counts.verificar
  const situational = entry.counts.omitted
  return (
    <Panel className="flex h-full flex-col p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-sm font-medium">{entry.defaultName}</h3>
        <Badge variant="outline" className="shrink-0">
          {disciplineLabel(entry.discipline)}
        </Badge>
      </div>

      <div className="mt-2 overflow-x-auto rounded-lg bg-muted/40 px-2.5 py-1.5 font-mono text-xs text-foreground/80">
        {entry.governance.measurand}
      </div>

      <div className="mt-3">
        <p className="mb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t`Fontes`}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {sources.slice(0, 3).map((source) => (
            <Badge
              key={`${source.title}-${source.edition}`}
              variant="outline"
              className="font-mono text-[11px]"
            >
              {shortSourceSigla(source)}
            </Badge>
          ))}
          {sources.length > 3 ? (
            <Badge variant="outline" className="text-[11px]">
              +{sources.length - 3}
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <StatusBadge tone={entry.counts.verificar > 0 ? 'warning' : 'neutral'}>
          <Trans>
            <span className="tabular-nums">{toVerify}</span> a verificar
          </Trans>
        </StatusBadge>
        <span className="text-muted-foreground">
          <Trans>
            <span className="tabular-nums">{situational}</span> situacionais
          </Trans>
        </span>
      </div>

      <div className="mt-auto pt-3">
        <Button
          variant="outline"
          className="w-full justify-center gap-1.5"
          onClick={() => onReview(entry)}
        >
          {t`Revisar contexto`}
          <ChevronRightIcon className="size-4" aria-hidden />
        </Button>
      </div>
    </Panel>
  )
}

function ContextStep({
  entry,
  onBack,
  onConfirm,
}: {
  entry: MethodTemplateCatalogEntry
  onBack: () => void
  onConfirm: () => void
}) {
  const actionCount = entry.governance.verificarItems.filter(
    (item) => item.severity === 'action',
  ).length
  const worked = entry.governance.workedExample

  return (
    <div className="space-y-4">
      <Panel className="p-4 sm:p-5">
        <PanelHeader
          title={entry.defaultName}
          description={t`Rascunho · Não acreditado — exige a verificação do seu laboratório antes do uso.`}
        />
        <StatStrip
          columns={4}
          className="mt-4"
          aria-label={t`Contexto do modelo`}
        >
          <SignalTile
            label={t`A verificar`}
            value={actionCount}
            tone={actionCount > 0 ? 'warning' : 'neutral'}
          />
          <SignalTile
            label={t`Situacionais`}
            value={entry.governance.omittedComponents.length}
            tone="neutral"
          />
          <SignalTile
            label={t`Fontes`}
            value={entry.governance.sources.length}
            tone="neutral"
          />
          <SignalTile
            label={t`Exemplo`}
            value={
              worked
                ? worked.provenance === 'cited_guide_table'
                  ? t`Guia`
                  : t`Motor`
                : '—'
            }
            tone={worked?.provenance === 'cited_guide_table' ? 'ok' : 'neutral'}
          />
        </StatStrip>
      </Panel>

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-2">
        <TemplateGovernancePanel governance={entry.governance} />
        <div className="min-w-0 space-y-6">
          <MethodSpecPreview method={parseTemplateSpec(entry.spec)} />
        </div>
      </div>

      <FormActions>
        <Button variant="ghost" onClick={onBack}>
          <ChevronLeftIcon />
          {t`Voltar`}
        </Button>
        <Button onClick={onConfirm}>
          {t`Confirmar adoção`}
          <ChevronRightIcon />
        </Button>
      </FormActions>
    </div>
  )
}

function AckRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="flex items-start gap-2">
      <Checkbox
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
        className="mt-0.5"
      />
      <span className="text-pretty text-sm">{children}</span>
    </label>
  )
}
