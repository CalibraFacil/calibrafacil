import { i18n, type MessageDescriptor } from '@lingui/core'
import { useRef, useState } from 'react'
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  AUTOMATIC_SEND_MILESTONES,
  AUTOMATIC_SEND_MILESTONE_FIRES,
  type AutomaticSendMilestone,
} from '@calibra-facil/shared'
import { ArchiveIcon, PlusIcon } from 'lucide-react'
import { msg, plural, t } from '@lingui/core/macro'
import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { ScopeTargetSelect } from '@/features/settings/finance-scope-target-select'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { toast } from '@calibra-facil/ui/toast-facade'
import { formatInstant } from '@calibra-facil/shared/format'
import { financeKeys } from '@/features/finance/keys'

import { settingsFocusTarget } from './focus'
import { StagedChoice } from './staged-choice'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'
import { ServiceOrderIcon } from '@calibra-facil/ui/metrology-icons'

type Scope = 'customer' | 'agreement' | 'service' | 'organization'

interface RuleDTO {
  id: number
  milestone: AutomaticSendMilestone
  customerId: number | null
  customerName?: string | null
  commercialAgreementId: number | null
  serviceCategory: string | null
  priority: number
  scope: Scope
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

const MILESTONE_LABEL: Record<AutomaticSendMilestone, MessageDescriptor> = {
  certificate_approved: msg`Após aprovação do certificado`,
  service_order_delivered: msg`Após entrega da OS`,
  contract_anniversary: msg`No aniversário do contrato`,
  manual_only: msg`Apenas manual`,
}

// `AUTOMATIC_SEND_MILESTONE_FIRES` (@calibra-facil/shared) is the pinned fact:
// only the certificate approval raises a milestone today (the API spec checks
// the call sites), so a rule on the other two behaves like "Apenas manual".
const MILESTONE_DESCRIPTION: Record<AutomaticSendMilestone, MessageDescriptor> =
  {
    certificate_approved: msg`A ordem pronta para faturar segue ao financeiro assim que o certificado é aprovado.`,
    service_order_delivered: msg`Ainda não dispara automaticamente: na prática equivale a Apenas manual. Previsto: a ordem seguiria ao financeiro quando a OS é marcada como entregue.`,
    contract_anniversary: msg`Ainda não dispara automaticamente: na prática equivale a Apenas manual. Previsto: a ordem seguiria ao financeiro no aniversário do contrato.`,
    manual_only: msg`Nada é enviado sozinho: alguém envia cada ordem ao financeiro.`,
  }

/** A milestone nobody raises yet: shown, explained, and not offered for a new rule. */
function neverFires(milestone: AutomaticSendMilestone): boolean {
  return (
    milestone !== 'manual_only' && !AUTOMATIC_SEND_MILESTONE_FIRES[milestone]
  )
}

/** The label with the caveat that belongs in a list of choices. */
function milestoneChoiceLabel(milestone: AutomaticSendMilestone): string {
  const label = i18n._(MILESTONE_LABEL[milestone])
  return neverFires(milestone) ? t`${label} (ainda não dispara)` : label
}

/**
 * The milestone a new rule starts on: one that fires, and for an exception the
 * one that differs from the default (an exception equal to it changes nothing).
 */
function suggestedMilestone(
  kind: 'exception' | 'default',
  defaultMilestone: AutomaticSendMilestone | undefined,
): AutomaticSendMilestone {
  if (kind === 'default' || defaultMilestone !== 'certificate_approved') {
    return 'certificate_approved'
  }
  return 'manual_only'
}

/** What a change of milestone means, said before it is saved (no backfill happens). */
export function milestoneChangeDescription(
  milestone: AutomaticSendMilestone,
  target: string | null,
): string {
  const scope =
    target === null
      ? t`Vale para todas as OS sem exceção`
      : t`Vale para as OS de ${target}`
  const description = i18n._(MILESTONE_DESCRIPTION[milestone])
  // "Apenas manual" has no trigger to wait for: it applies from now on.
  if (milestone === 'manual_only') {
    return t`${description} ${scope}, a partir de agora. O que já foi enviado ao financeiro não é desfeito.`
  }
  return t`${description} ${scope}, a partir da próxima vez que o gatilho ocorrer. As ordens que já passaram por ele não são avaliadas de novo.`
}

const MILESTONE_KEYS = AUTOMATIC_SEND_MILESTONES

const SCOPE_LABEL: Record<Scope, MessageDescriptor> = {
  customer: msg`Cliente`,
  agreement: msg`Contrato`,
  service: msg`Serviço`,
  organization: msg`Organização (padrão)`,
}

function isMilestone(value: string | null): value is AutomaticSendMilestone {
  return value !== null && MILESTONE_KEYS.some((m) => m === value)
}

function isScope(
  value: string | null,
): value is 'customer' | 'agreement' | 'service' {
  return value === 'customer' || value === 'agreement' || value === 'service'
}

function listRulesQueryOptions() {
  return queryOptions<{ data: RuleDTO[] }>({
    queryKey: financeKeys.automaticSendRules,
    queryFn: () => calibraApi.finance.listAutomaticSendRules(),
  })
}

const PAGE_TITLE = msg`Regras de envio automático`
const PAGE_DESCRIPTION = msg`Quando uma ordem pronta para faturar segue sozinha ao financeiro. A regra padrão vale para todas as OS; exceções valem para um cliente, contrato ou serviço.`

function ruleTarget(rule: RuleDTO) {
  return (
    rule.customerName ||
    (rule.customerId
      ? t`Cliente #${{ id: rule.customerId }}`
      : rule.commercialAgreementId
        ? t`Contrato #${{ id: rule.commercialAgreementId }}`
        : rule.serviceCategory || t`Escopo`)
  )
}

export function AutomaticSendSettingsPage({
  embedded = false,
}: {
  /**
   * Rendered inside another page that owns the header (the finance
   * automation hub): no `h1`, and the create button is a secondary action of
   * the exceptions section instead of the page's primary one.
   */
  embedded?: boolean
}) {
  const queryClient = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery(listRulesQueryOptions())
  // The milestone change awaiting confirmation: the default rule or an exception.
  const [milestoneChange, setMilestoneChange] = useState<{
    rule: RuleDTO
    milestone: AutomaticSendMilestone
  } | null>(null)
  const [milestoneConfirmOpen, setMilestoneConfirmOpen] = useState(false)
  const [archiveTarget, setArchiveTarget] = useState<RuleDTO | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  // The create dialog serves two jobs: an exception for one scope, or the
  // organization's default when there is none yet (a scope-less rule, which the
  // API accepts once and answers 409 to afterwards).
  const [createKind, setCreateKind] = useState<'exception' | 'default'>(
    'exception',
  )
  const [createOpen, setCreateOpen] = useState(false)
  function openCreate(kind: 'exception' | 'default') {
    setCreateKind(kind)
    setCreateOpen(true)
  }
  // One trigger per exception row: a confirmation opened from its select hands
  // focus back here, not to <body> (the select's popup is gone by then).
  const milestoneTriggers = useRef(new Map<number, HTMLElement>())

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number
      milestone?: AutomaticSendMilestone
      archived?: boolean
    }) =>
      calibraApi.finance.updateAutomaticSendRule({
        params: { id: input.id },
        body: { milestone: input.milestone, archived: input.archived },
      }),
    onSuccess: () => {
      toast.success(t`Regra atualizada`)
      setMilestoneConfirmOpen(false)
      setArchiveOpen(false)
      queryClient.invalidateQueries({
        queryKey: financeKeys.automaticSendRules,
      })
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : t`Erro ao atualizar regra`,
      )
    },
  })

  const createMutation = useMutation({
    mutationFn: async (input: {
      milestone: AutomaticSendMilestone
      customerId?: number | null
      commercialAgreementId?: number | null
      serviceCategory?: string | null
    }) => calibraApi.finance.createAutomaticSendRule({ body: input }),
    onSuccess: (_created, input) => {
      toast.success(
        input.customerId == null &&
          input.commercialAgreementId == null &&
          input.serviceCategory == null
          ? t`Regra padrão definida`
          : t`Exceção criada`,
      )
      setCreateOpen(false)
      queryClient.invalidateQueries({
        queryKey: financeKeys.automaticSendRules,
      })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t`Erro ao criar exceção`)
    },
  })

  const rules = data?.data ?? []
  const orgDefault = rules.find(
    (rule) => rule.scope === 'organization' && !rule.archivedAt,
  )
  const overrides = rules.filter((rule) => rule.scope !== 'organization')
  const activeOverrides = overrides.filter((rule) => !rule.archivedAt)
  const overridesCount = plural(
    { exceptions: activeOverrides.length },
    {
      0: '# exceções ativas',
      one: '# exceção ativa',
      other: '# exceções ativas',
    },
  )
  const milestoneLabel = milestoneChange
    ? i18n._(MILESTONE_LABEL[milestoneChange.milestone])
    : ''
  const changeTarget = milestoneChange
    ? ruleTarget(milestoneChange.rule)
    : t`este escopo`
  const archiveTargetName = archiveTarget
    ? ruleTarget(archiveTarget)
    : t`este escopo`

  if (isLoading) {
    return (
      <SettingsPage
        embedded={embedded}
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <div className="flex flex-col gap-3" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full max-w-2xl rounded-xl" />
          ))}
        </div>
      </SettingsPage>
    )
  }

  if (error) {
    return (
      <SettingsPage
        embedded={embedded}
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <SettingsLoadError
          error={error}
          what={t`as regras de envio`}
          onRetry={() => void refetch()}
        />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage
      embedded={embedded}
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
      // Hosted by the finance hub (no header of its own) the count moves into
      // the Exceções section, next to what it counts.
      meta={embedded ? undefined : [{ label: overridesCount }]}
      primaryAction={
        embedded ? undefined : (
          <Button onClick={() => openCreate('exception')}>
            <PlusIcon />
            {t`Nova exceção`}
          </Button>
        )
      }
    >
      <div className="flex flex-col">
        <SettingsSection
          id="regra-padrao"
          title={t`Regra padrão da organização`}
          description={t`Aplica-se a todas as OS sem exceção configurada.`}
        >
          {orgDefault ? (
            <StagedChoice
              aria-label={t`Regra padrão da organização`}
              value={orgDefault.milestone}
              pending={updateMutation.isPending}
              options={MILESTONE_KEYS.map((milestone) => ({
                value: milestone,
                label: i18n._(MILESTONE_LABEL[milestone]),
                hint: i18n._(MILESTONE_DESCRIPTION[milestone]),
                // Not offered for a new choice; an already-saved one stays shown.
                disabled:
                  neverFires(milestone) && milestone !== orgDefault.milestone,
              }))}
              onApply={(milestone) => {
                setMilestoneChange({ rule: orgDefault, milestone })
                setMilestoneConfirmOpen(true)
              }}
            />
          ) : (
            <SettingsEmpty
              icon={ServiceOrderIcon}
              title={t`Sem regra padrão`}
              description={t`Sem regra padrão, nada é enviado sozinho ao financeiro: alguém envia cada ordem. Exceções por cliente, contrato ou serviço continuam valendo.`}
              actions={
                <Button variant="outline" onClick={() => openCreate('default')}>
                  {t`Definir regra padrão`}
                </Button>
              }
            />
          )}
        </SettingsSection>

        <SettingsSection
          id="excecoes"
          title={t`Exceções`}
          description={
            embedded
              ? t`Sobrescrevem a regra padrão para o escopo escolhido. ${overridesCount}.`
              : t`Sobrescrevem a regra padrão para o escopo escolhido.`
          }
        >
          {overrides.length === 0 ? (
            <SettingsEmpty
              icon={ServiceOrderIcon}
              title={t`Nenhuma exceção`}
              description={
                orgDefault
                  ? t`Todas as OS seguem a regra padrão.`
                  : t`Nenhum cliente, contrato ou serviço tem regra própria.`
              }
              actions={
                <Button
                  variant="outline"
                  onClick={() => openCreate('exception')}
                >
                  {t`Nova exceção`}
                </Button>
              }
            />
          ) : (
            <RowList aria-label={t`Exceções de envio`}>
              {overrides.map((rule) => (
                <SettingsRow
                  key={rule.id}
                  data-testid="automatic-send-rule-row"
                  title={ruleTarget(rule)}
                  badges={
                    <>
                      <Badge variant="outline">
                        {i18n._(SCOPE_LABEL[rule.scope])}
                      </Badge>
                      {rule.archivedAt ? (
                        <StatusBadge tone="neutral">{t`Arquivada`}</StatusBadge>
                      ) : null}
                    </>
                  }
                  subtitle={
                    rule.archivedAt
                      ? t`Arquivada em ${{ date: formatInstant(rule.archivedAt, 'date') }}`
                      : i18n._(MILESTONE_DESCRIPTION[rule.milestone])
                  }
                  actionsClassName="max-sm:w-full"
                  actions={
                    <>
                      <Select
                        value={rule.milestone}
                        onValueChange={(value) => {
                          // Saved only after the confirmation, like the default.
                          if (!isMilestone(value) || value === rule.milestone) {
                            return
                          }
                          setMilestoneChange({ rule, milestone: value })
                          setMilestoneConfirmOpen(true)
                        }}
                        disabled={rule.archivedAt !== null}
                      >
                        <SelectTrigger
                          ref={(node) => {
                            if (node) {
                              milestoneTriggers.current.set(rule.id, node)
                            } else {
                              milestoneTriggers.current.delete(rule.id)
                            }
                          }}
                          aria-label={t`Momento do envio de ${{ target: ruleTarget(rule) }}`}
                          size="sm"
                          className="w-full sm:w-72"
                        >
                          <span className="truncate">
                            {i18n._(MILESTONE_LABEL[rule.milestone])}
                          </span>
                        </SelectTrigger>
                        <SelectContent
                          alignItemWithTrigger={false}
                          className="w-auto min-w-72"
                        >
                          {MILESTONE_KEYS.map((milestone) => (
                            <SelectItem
                              key={milestone}
                              value={milestone}
                              disabled={
                                neverFires(milestone) &&
                                milestone !== rule.milestone
                              }
                            >
                              {milestoneChoiceLabel(milestone)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {!rule.archivedAt && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setArchiveTarget(rule)
                            setArchiveOpen(true)
                          }}
                        >
                          <ArchiveIcon />
                          {t`Arquivar`}
                        </Button>
                      )}
                    </>
                  }
                />
              ))}
            </RowList>
          )}
          {embedded && overrides.length > 0 ? (
            <div>
              <Button variant="outline" onClick={() => openCreate('exception')}>
                <PlusIcon />
                {t`Nova exceção`}
              </Button>
            </div>
          ) : null}
        </SettingsSection>
      </div>

      <CreateOverrideDialog
        key={createKind}
        kind={createKind}
        defaultMilestone={orgDefault?.milestone}
        open={createOpen}
        onOpenChange={setCreateOpen}
        pending={createMutation.isPending}
        onSubmit={(input) => createMutation.mutate(input)}
      />

      <ConfirmActionDialog
        open={milestoneConfirmOpen}
        onOpenChange={setMilestoneConfirmOpen}
        pending={updateMutation.isPending}
        title={
          milestoneChange?.rule.scope === 'organization'
            ? t`Mudar a regra padrão para “${milestoneLabel}”?`
            : t`Mudar a regra de ${changeTarget} para “${milestoneLabel}”?`
        }
        description={
          milestoneChange
            ? milestoneChangeDescription(
                milestoneChange.milestone,
                milestoneChange.rule.scope === 'organization'
                  ? null
                  : ruleTarget(milestoneChange.rule),
              )
            : ''
        }
        confirmLabel={t`Mudar regra`}
        finalFocus={() =>
          (milestoneChange &&
            milestoneTriggers.current.get(milestoneChange.rule.id)) ??
          true
        }
        onConfirm={() => {
          if (milestoneChange) {
            updateMutation.mutate({
              id: milestoneChange.rule.id,
              milestone: milestoneChange.milestone,
            })
          }
        }}
      />

      <ConfirmActionDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        destructive
        pending={updateMutation.isPending}
        title={t`Arquivar a exceção de ${archiveTargetName}?`}
        description={t`O escopo volta a seguir a regra padrão da organização. A exceção fica no histórico como arquivada.`}
        confirmLabel={t`Arquivar exceção`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => {
          if (archiveTarget) {
            updateMutation.mutate({ id: archiveTarget.id, archived: true })
          }
        }}
      />
    </SettingsPage>
  )
}

interface CreateOverrideInput {
  milestone: AutomaticSendMilestone
  customerId?: number | null
  commercialAgreementId?: number | null
  serviceCategory?: string | null
}

function CreateOverrideDialog({
  kind,
  defaultMilestone,
  open,
  onOpenChange,
  onSubmit,
  pending,
}: {
  kind: 'exception' | 'default'
  defaultMilestone: AutomaticSendMilestone | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (input: CreateOverrideInput) => void
  pending: boolean
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && pending) return
        onOpenChange(next)
      }}
    >
      <DialogContent>
        {/* The form lives inside the popup: every way of closing it (Cancel,
            Escape, success) unmounts it, so scope, trigger and error start
            fresh on the next open. */}
        <CreateOverrideForm
          kind={kind}
          defaultMilestone={defaultMilestone}
          pending={pending}
          onCancel={() => onOpenChange(false)}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  )
}

function CreateOverrideForm({
  kind,
  defaultMilestone,
  onCancel,
  onSubmit,
  pending,
}: {
  kind: 'exception' | 'default'
  defaultMilestone: AutomaticSendMilestone | undefined
  onCancel: () => void
  onSubmit: (input: CreateOverrideInput) => void
  pending: boolean
}) {
  const isDefault = kind === 'default'
  const [scope, setScope] = useState<'customer' | 'agreement' | 'service'>(
    'customer',
  )
  const [scopeValue, setScopeValue] = useState('')
  const [milestone, setMilestone] = useState<AutomaticSendMilestone>(
    suggestedMilestone(kind, defaultMilestone),
  )
  const [error, setError] = useState<string | null>(null)
  const targetRef = useRef<HTMLDivElement>(null)

  function fail(message: string) {
    setError(message)
    // The message sits under the field: put the keyboard there too.
    targetRef.current?.querySelector<HTMLElement>('button')?.focus()
  }

  function handleSubmit() {
    if (isDefault) {
      onSubmit({ milestone })
      return
    }
    const trimmed = scopeValue.trim()
    if (!trimmed) {
      fail(t`Escolha o escopo da exceção`)
      return
    }

    if (scope === 'customer' || scope === 'agreement') {
      const id = Number.parseInt(trimmed, 10)
      if (!Number.isFinite(id) || id <= 0) {
        fail(t`Escolha um registro válido`)
        return
      }
      onSubmit({
        milestone,
        customerId: scope === 'customer' ? id : null,
        commercialAgreementId: scope === 'agreement' ? id : null,
      })
    } else {
      onSubmit({
        milestone,
        serviceCategory: trimmed,
      })
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {isDefault ? t`Definir regra padrão` : t`Nova exceção de envio`}
        </DialogTitle>
        <DialogDescription>
          {isDefault
            ? t`Vale para todas as OS sem exceção configurada.`
            : t`O escopo escolhido deixa de seguir a regra padrão e passa a usar o gatilho abaixo.`}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        {isDefault ? null : (
          <>
            <Field label={t`Escopo`}>
              <Select
                value={scope}
                onValueChange={(value) => {
                  if (isScope(value)) {
                    setScope(value)
                    setScopeValue('')
                    setError(null)
                  }
                }}
              >
                <SelectTrigger>{i18n._(SCOPE_LABEL[scope])}</SelectTrigger>
                <SelectContent
                  alignItemWithTrigger={false}
                  className="w-auto min-w-56"
                >
                  <SelectItem value="customer">{t`Cliente`}</SelectItem>
                  <SelectItem value="agreement">{t`Contrato`}</SelectItem>
                  <SelectItem value="service">{t`Serviço`}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={scope === 'service' ? t`Serviço` : t`Registro`}
              error={error}
            >
              <div ref={targetRef}>
                <ScopeTargetSelect
                  scope={scope}
                  value={scopeValue}
                  onChange={(value) => {
                    setScopeValue(value)
                    setError(null)
                  }}
                />
              </div>
            </Field>
          </>
        )}
        <Field label={t`Gatilho do envio`}>
          <Select
            value={milestone}
            onValueChange={(value) => {
              if (isMilestone(value)) setMilestone(value)
            }}
          >
            <SelectTrigger>{i18n._(MILESTONE_LABEL[milestone])}</SelectTrigger>
            <SelectContent
              alignItemWithTrigger={false}
              className="w-auto min-w-56"
            >
              {MILESTONE_KEYS.map((option) => (
                <SelectItem
                  key={option}
                  value={option}
                  disabled={neverFires(option)}
                >
                  {milestoneChoiceLabel(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-xs">
            {i18n._(MILESTONE_DESCRIPTION[milestone])}
          </p>
        </Field>
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={onCancel}
        >
          {t`Cancelar`}
        </Button>
        <Button type="submit" loading={pending}>
          {isDefault ? t`Definir regra` : t`Criar exceção`}
        </Button>
      </DialogFooter>
    </form>
  )
}
