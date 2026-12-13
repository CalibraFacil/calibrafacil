import { i18n, type MessageDescriptor } from '@lingui/core'
import { useRef, useState } from 'react'
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  CERTIFICATE_RELEASE_POLICY_MODES,
  MODE_HOLDS_FOR_PAYMENT,
  type CertificateReleasePolicyMode,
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
  SettingsSection,
  SettingsRow,
} from './settings-page'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'

type Scope = 'customer' | 'agreement' | 'service' | 'organization'

interface PolicyDTO {
  id: number
  mode: CertificateReleasePolicyMode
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

const MODE_LABEL: Record<CertificateReleasePolicyMode, MessageDescriptor> = {
  release_after_invoice: msg`Após emissão da fatura`,
  release_after_first_installment: msg`Após primeira parcela paga`,
  release_after_full_payment: msg`Após pagamento integral`,
  trusted_customer: msg`Cliente de confiança (sempre liberar)`,
  manual_only: msg`Sem retenção por pagamento`,
}

// What each mode does. `MODE_HOLDS_FOR_PAYMENT` (@calibra-facil/shared) is the
// pinned fact behind it: the API spec asserts it against `evaluateReleaseStatus`.
const MODE_DESCRIPTION: Record<
  CertificateReleasePolicyMode,
  MessageDescriptor
> = {
  release_after_invoice: msg`O cliente acessa o certificado no portal assim que a fatura é emitida.`,
  release_after_first_installment: msg`O certificado é liberado quando a primeira parcela é paga.`,
  release_after_full_payment: msg`O certificado só é liberado depois do pagamento integral.`,
  // Same effect as `manual_only`: the evaluator returns RELEASED for both.
  trusted_customer: msg`Sempre liberado, sem olhar o pagamento: mesmo efeito que “Sem retenção por pagamento”. Use para clientes de confiança.`,
  // The API releases on this mode (evaluateReleaseStatus): it is the fallback
  // with no payment gate, not a hold until someone releases by hand.
  manual_only: msg`O pagamento não segura o certificado: o cliente o acessa assim que ele é aprovado.`,
}

/** The default policy's option hint: what applies without any policy is worth saying there. */
function defaultModeHint(mode: CertificateReleasePolicyMode): string {
  const description = i18n._(MODE_DESCRIPTION[mode])
  return mode === 'manual_only'
    ? t`${description} É também o que vale quando não há política.`
    : description
}

const MODE_KEYS = CERTIFICATE_RELEASE_POLICY_MODES

function isPolicyMode(
  value: string | null,
): value is CertificateReleasePolicyMode {
  return value !== null && MODE_KEYS.some((mode) => mode === value)
}

function isScope(
  value: string | null,
): value is 'customer' | 'agreement' | 'service' {
  return value === 'customer' || value === 'agreement' || value === 'service'
}

const SCOPE_LABEL: Record<Scope, MessageDescriptor> = {
  customer: msg`Cliente`,
  agreement: msg`Contrato`,
  service: msg`Serviço`,
  organization: msg`Organização (padrão)`,
}

function listPoliciesQueryOptions() {
  return queryOptions<{ data: PolicyDTO[] }>({
    queryKey: financeKeys.certificateReleasePolicies,
    queryFn: () => calibraApi.finance.listCertificateReleasePolicies(),
  })
}

const PAGE_TITLE = msg`Liberação ao cliente`
const PAGE_DESCRIPTION = msg`Quando o cliente passa a ver o certificado no portal. A política padrão vale para todos; exceções valem para um cliente, contrato ou serviço.`

function policyTarget(policy: PolicyDTO) {
  return (
    policy.customerName ||
    (policy.customerId
      ? t`Cliente #${{ id: policy.customerId }}`
      : policy.commercialAgreementId
        ? t`Contrato #${{ id: policy.commercialAgreementId }}`
        : policy.serviceCategory || t`Escopo`)
  )
}

/**
 * What changing a policy's mode implies, said before it is saved. Modes that
 * do not hold for payment (`MODE_HOLDS_FOR_PAYMENT`) get the "no wait"
 * sentence; the rest is MODE_DESCRIPTION. `target` is the exception's name, or
 * null for the organization default.
 */
export function modeChangeDescription(
  mode: CertificateReleasePolicyMode,
  target: string | null,
): string {
  const noWait = MODE_HOLDS_FOR_PAYMENT[mode]
    ? ''
    : ` ${
        target === null
          ? t`Nenhum certificado sem exceção passa a esperar fatura ou pagamento.`
          : t`Nenhum certificado de ${target} passa a esperar fatura ou pagamento.`
      }`
  const scopeText =
    target === null
      ? t`todos os certificados sem exceção`
      : t`os certificados de ${target}`
  const description = i18n._(MODE_DESCRIPTION[mode])
  return t`${description}${noWait} Vale para ${scopeText}; o que já está no ciclo de liberação é reavaliado na próxima atualização.`
}

export function CertificateReleasePolicyPage({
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
  const { data, isLoading, error, refetch } = useQuery(
    listPoliciesQueryOptions(),
  )
  // The mode change awaiting confirmation: the default policy or an exception.
  const [modeChange, setModeChange] = useState<{
    policy: PolicyDTO
    mode: CertificateReleasePolicyMode
  } | null>(null)
  const [modeConfirmOpen, setModeConfirmOpen] = useState(false)
  const [archiveTarget, setArchiveTarget] = useState<PolicyDTO | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  // The create dialog serves two jobs: an exception for one scope, or the
  // organization's default when there is none yet (a scope-less policy, which
  // the API accepts once and answers 409 to afterwards).
  const [createKind, setCreateKind] = useState<'exception' | 'default'>(
    'exception',
  )
  const [createOpen, setCreateOpen] = useState(false)
  // One trigger per exception row: a confirmation opened from its mode select
  // hands focus back here, not to <body> (the select's popup is gone by then).
  const modeTriggers = useRef(new Map<number, HTMLElement>())

  function openCreate(kind: 'exception' | 'default') {
    setCreateKind(kind)
    setCreateOpen(true)
  }

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number
      mode?: CertificateReleasePolicyMode
      archived?: boolean
    }) =>
      calibraApi.finance.updateCertificateReleasePolicy({
        params: { id: input.id },
        body: { mode: input.mode, archived: input.archived },
      }),
    onSuccess: () => {
      toast.success(t`Política atualizada`)
      setModeConfirmOpen(false)
      setArchiveOpen(false)
      queryClient.invalidateQueries({
        queryKey: financeKeys.certificateReleasePolicies,
      })
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : t`Erro ao atualizar política`,
      )
    },
  })

  const createMutation = useMutation({
    mutationFn: async (input: {
      mode: CertificateReleasePolicyMode
      customerId?: number | null
      commercialAgreementId?: number | null
      serviceCategory?: string | null
    }) => calibraApi.finance.createCertificateReleasePolicy({ body: input }),
    onSuccess: (_created, input) => {
      toast.success(
        input.customerId == null &&
          input.commercialAgreementId == null &&
          input.serviceCategory == null
          ? t`Política padrão definida`
          : t`Exceção criada`,
      )
      setCreateOpen(false)
      queryClient.invalidateQueries({
        queryKey: financeKeys.certificateReleasePolicies,
      })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t`Erro ao criar exceção`)
    },
  })

  const policies = data?.data ?? []
  const orgDefault = policies.find(
    (policy) => policy.scope === 'organization' && !policy.archivedAt,
  )
  const overrides = policies.filter((policy) => policy.scope !== 'organization')
  const activeOverrides = overrides.filter((policy) => !policy.archivedAt)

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
          what={t`as políticas de liberação`}
          onRetry={() => void refetch()}
        />
      </SettingsPage>
    )
  }

  const modeLabel = modeChange ? i18n._(MODE_LABEL[modeChange.mode]) : ''
  const changeTarget = modeChange
    ? policyTarget(modeChange.policy)
    : t`este escopo`
  const archiveTargetName = archiveTarget
    ? policyTarget(archiveTarget)
    : t`este escopo`
  const overridesCount = plural(
    { exceptions: activeOverrides.length },
    {
      0: '# exceções ativas',
      one: '# exceção ativa',
      other: '# exceções ativas',
    },
  )
  return (
    <SettingsPage
      embedded={embedded}
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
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
          id="politica-padrao"
          title={t`Política padrão`}
          description={t`Aplica-se a todos os certificados sem exceção configurada.`}
        >
          {orgDefault ? (
            <StagedChoice
              aria-label={t`Política padrão da organização`}
              value={orgDefault.mode}
              pending={updateMutation.isPending}
              options={MODE_KEYS.map((mode) => ({
                value: mode,
                label: i18n._(MODE_LABEL[mode]),
                hint: defaultModeHint(mode),
              }))}
              onApply={(mode) => {
                setModeChange({ policy: orgDefault, mode })
                setModeConfirmOpen(true)
              }}
            />
          ) : (
            <SettingsEmpty
              icon={CalibrationCertificateIcon}
              title={t`Sem política padrão`}
              description={t`Sem política, o cliente acessa o certificado assim que ele é aprovado: o pagamento não segura nada. Defina uma política padrão para exigir fatura ou pagamento.`}
              actions={
                <Button variant="outline" onClick={() => openCreate('default')}>
                  {t`Definir política padrão`}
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
              ? t`Sobrescrevem a política padrão para o escopo escolhido. ${overridesCount}.`
              : t`Sobrescrevem a política padrão para o escopo escolhido.`
          }
        >
          {overrides.length === 0 ? (
            <SettingsEmpty
              icon={CalibrationCertificateIcon}
              title={t`Nenhuma exceção`}
              description={
                orgDefault
                  ? t`Todos os certificados seguem a política padrão.`
                  : t`Nenhum cliente, contrato ou serviço tem política própria.`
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
            <RowList aria-label={t`Exceções de liberação`}>
              {overrides.map((policy) => (
                <SettingsRow
                  key={policy.id}
                  title={policyTarget(policy)}
                  badges={
                    <>
                      <Badge variant="outline">
                        {i18n._(SCOPE_LABEL[policy.scope])}
                      </Badge>
                      {policy.archivedAt ? (
                        <StatusBadge tone="neutral">{t`Arquivada`}</StatusBadge>
                      ) : null}
                    </>
                  }
                  subtitle={
                    policy.archivedAt
                      ? t`Arquivada em ${{ date: formatInstant(policy.archivedAt, 'date') }}`
                      : i18n._(MODE_DESCRIPTION[policy.mode])
                  }
                  actionsClassName="max-sm:w-full"
                  actions={
                    <>
                      <Select
                        value={policy.mode}
                        onValueChange={(value) => {
                          // Saved only after the confirmation: switching an
                          // exception to a mode that releases everything is
                          // as consequential as changing the default.
                          if (!isPolicyMode(value) || value === policy.mode) {
                            return
                          }
                          setModeChange({ policy, mode: value })
                          setModeConfirmOpen(true)
                        }}
                        disabled={policy.archivedAt !== null}
                      >
                        <SelectTrigger
                          ref={(node) => {
                            if (node) modeTriggers.current.set(policy.id, node)
                            else modeTriggers.current.delete(policy.id)
                          }}
                          aria-label={t`Modo de liberação de ${{ target: policyTarget(policy) }}`}
                          size="sm"
                          className="w-full sm:w-72"
                        >
                          <span className="truncate">
                            {i18n._(MODE_LABEL[policy.mode])}
                          </span>
                        </SelectTrigger>
                        <SelectContent
                          alignItemWithTrigger={false}
                          className="w-auto min-w-72"
                        >
                          {MODE_KEYS.map((mode) => (
                            <SelectItem key={mode} value={mode}>
                              {i18n._(MODE_LABEL[mode])}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {!policy.archivedAt && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setArchiveTarget(policy)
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
        open={createOpen}
        onOpenChange={setCreateOpen}
        pending={createMutation.isPending}
        onSubmit={(input) => createMutation.mutate(input)}
      />

      <ConfirmActionDialog
        open={modeConfirmOpen}
        onOpenChange={setModeConfirmOpen}
        pending={updateMutation.isPending}
        title={
          modeChange?.policy.scope === 'organization'
            ? t`Mudar a política padrão para “${modeLabel}”?`
            : t`Mudar a política de ${changeTarget} para “${modeLabel}”?`
        }
        description={
          modeChange
            ? modeChangeDescription(
                modeChange.mode,
                modeChange.policy.scope === 'organization'
                  ? null
                  : policyTarget(modeChange.policy),
              )
            : ''
        }
        confirmLabel={t`Mudar política`}
        finalFocus={() =>
          (modeChange && modeTriggers.current.get(modeChange.policy.id)) ?? true
        }
        onConfirm={() => {
          if (modeChange) {
            updateMutation.mutate({
              id: modeChange.policy.id,
              mode: modeChange.mode,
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
        description={t`O escopo volta a seguir a política padrão da organização. A exceção fica no histórico como arquivada.`}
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
  mode: CertificateReleasePolicyMode
  customerId?: number | null
  commercialAgreementId?: number | null
  serviceCategory?: string | null
}

/**
 * The mode a new policy starts on. An exception exists to differ from the
 * default, so it starts on a payment-gated mode (`manual_only` releases
 * without waiting, like having no policy: an exception on it changes
 * nothing). The default, when there is none, starts on what already applies.
 */
const NEW_EXCEPTION_MODE: CertificateReleasePolicyMode = 'release_after_invoice'
const NEW_DEFAULT_MODE: CertificateReleasePolicyMode = 'manual_only'

function CreateOverrideDialog({
  kind,
  open,
  onOpenChange,
  onSubmit,
  pending,
}: {
  kind: 'exception' | 'default'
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
            Escape, success) unmounts it, so scope, mode and error start fresh
            on the next open. */}
        <CreateOverrideForm
          kind={kind}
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
  onCancel,
  onSubmit,
  pending,
}: {
  kind: 'exception' | 'default'
  onCancel: () => void
  onSubmit: (input: CreateOverrideInput) => void
  pending: boolean
}) {
  const [scope, setScope] = useState<'customer' | 'agreement' | 'service'>(
    'customer',
  )
  const [scopeValue, setScopeValue] = useState('')
  const isDefault = kind === 'default'
  const [mode, setMode] = useState<CertificateReleasePolicyMode>(
    isDefault ? NEW_DEFAULT_MODE : NEW_EXCEPTION_MODE,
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
      onSubmit({ mode })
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
        mode,
        customerId: scope === 'customer' ? id : null,
        commercialAgreementId: scope === 'agreement' ? id : null,
      })
    } else {
      onSubmit({
        mode,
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
          {isDefault
            ? t`Definir política padrão`
            : t`Nova exceção de liberação`}
        </DialogTitle>
        <DialogDescription>
          {isDefault
            ? t`Vale para todos os certificados sem exceção configurada.`
            : t`O escopo escolhido deixa de seguir a política padrão e passa a usar o modo abaixo.`}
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
        <Field label={t`Modo de liberação`}>
          <Select
            value={mode}
            onValueChange={(value) => {
              if (isPolicyMode(value)) setMode(value)
            }}
          >
            <SelectTrigger>{i18n._(MODE_LABEL[mode])}</SelectTrigger>
            <SelectContent
              alignItemWithTrigger={false}
              className="w-auto min-w-56"
            >
              {MODE_KEYS.map((option) => (
                <SelectItem key={option} value={option}>
                  {i18n._(MODE_LABEL[option])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-xs">
            {i18n._(MODE_DESCRIPTION[mode])}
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
          {isDefault ? t`Definir política` : t`Criar exceção`}
        </Button>
      </DialogFooter>
    </form>
  )
}
