import { i18n } from '@lingui/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { PortalDomainResponse } from '@calibra-facil/client-runtime'
import { useActiveOrganization } from '@calibra-facil/auth/client'
import { CircleAlertIcon, RefreshCwIcon, Trash2Icon } from 'lucide-react'
import { msg, t } from '@lingui/core/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { calibraApi } from '@/utils/api'
import { usePortalDomainData } from '@/features/settings/queries'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DetailsItem, DetailsList } from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { formatInstant } from '@calibra-facil/shared/format'
import { settingsKeys } from '@/features/settings/keys'
import { CopyButton } from '@/shared/copy-button'

import { DnsRecordList, SetupSteps, type SetupStep } from './domain-setup'
import { settingsFocusTarget } from './focus'
import {
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
} from './settings-page'

type Status = PortalDomainResponse['statusSummary']['status']

const STATUS = (): Record<Status, { label: string; tone: SignalTone }> => ({
  not_configured: { label: t`Não configurado`, tone: 'neutral' },
  waiting_dns: { label: t`Aguardando DNS`, tone: 'warning' },
  token_mismatch: { label: t`TXT divergente`, tone: 'critical' },
  ready_to_verify: { label: t`Pronto para verificar`, tone: 'info' },
  verified: { label: t`Verificado, falta ativar`, tone: 'info' },
  active: { label: t`Ativo`, tone: 'ok' },
})

const READINESS = (): Record<
  PortalDomainResponse['statusSummary']['readiness'],
  { label: string; tone: SignalTone }
> => ({
  active: { label: t`Em produção`, tone: 'ok' },
  ready: { label: t`Pronto`, tone: 'info' },
  not_ready: { label: t`Não pronto`, tone: 'neutral' },
})

const PAGE_TITLE = msg`Domínio do portal`
const PAGE_DESCRIPTION = msg`O endereço em que os seus clientes acessam o portal, com a identidade do laboratório. O sistema do laboratório continua no domínio principal.`

function setupSteps(status: Status): ReadonlyArray<SetupStep> {
  const reached: Record<Status, number> = {
    not_configured: 0,
    waiting_dns: 1,
    token_mismatch: 1,
    ready_to_verify: 2,
    verified: 3,
    active: 4,
  }
  const at = reached[status]
  const state = (index: number): SetupStep['state'] =>
    index < at ? 'done' : index === at ? 'current' : 'todo'
  return [
    {
      id: 'hostname',
      title: t`Informe o endereço do portal`,
      description: t`Só o hostname, como portal.suaempresa.com.br.`,
      state: state(0),
    },
    {
      id: 'txt',
      title: t`Publique o registro TXT no seu DNS`,
      description: t`Copie o nome e o valor abaixo. A propagação leva de alguns minutos a algumas horas.`,
      state: state(1),
    },
    {
      id: 'verify',
      title: t`Verifique o DNS`,
      description: t`Confirmamos que o TXT publicado é o esperado.`,
      state: state(2),
    },
    {
      id: 'activate',
      title: t`Ative o domínio`,
      description: t`O portal passa a responder no seu endereço.`,
      state: state(3),
    },
  ]
}

export function PortalDomainSettingsPage() {
  const queryClient = useQueryClient()
  const [hostname, setHostname] = useState('')
  const [removeOpen, setRemoveOpen] = useState(false)
  const [activateOpen, setActivateOpen] = useState(false)

  const domainQuery = usePortalDomainData()
  const { data: activeOrg } = useActiveOrganization()

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: settingsKeys.portalDomain })
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.portalDomains.create({ body: { hostname } })
    },
    onSuccess: async () => {
      setHostname('')
      toast.success(t`Domínio salvo. Publique o registro TXT e verifique.`)
      await refresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao salvar domínio`,
      )
    },
  })

  const verifyMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.portalDomains.verify()
    },
    onSuccess: () => {
      toast.success(t`Domínio verificado`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao verificar domínio`,
      )
    },
    // A refused check is the one that changes the diagnostics ("TXT
    // encontrados agora"): refresh whatever the outcome.
    onSettled: refresh,
  })

  const activateMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.portalDomains.activate()
    },
    onSuccess: async () => {
      setActivateOpen(false)
      toast.success(t`Domínio ativado`)
      await refresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao ativar domínio`,
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.portalDomains.delete()
    },
    onSuccess: async () => {
      setHostname('')
      setRemoveOpen(false)
      toast.success(t`Domínio removido`)
      await refresh()
    },
    onError: () => {
      toast.error(t`Falha ao remover domínio`)
    },
  })

  if (domainQuery.isLoading) {
    return <PortalDomainSkeleton />
  }

  if (domainQuery.isError) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <SettingsLoadError
          error={domainQuery.error}
          what={t`o domínio do portal`}
          onRetry={() => void domainQuery.refetch()}
          retrying={domainQuery.isRefetching}
        />
      </SettingsPage>
    )
  }

  const payload = domainQuery.data
  if (!payload) {
    return <PortalDomainSkeleton />
  }

  const domain = payload.domain
  const status = payload.statusSummary.status
  const diagnostics = payload.statusSummary.diagnostics
  const readiness = READINESS()[payload.statusSummary.readiness]
  const orgName = activeOrg?.name ?? 'CalibraFácil'
  const domainName = domain?.hostname ?? t`o domínio`
  const orgLogo = activeOrg?.logo ?? null
  const canActivate = payload.statusSummary.canActivate

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
      titleAdornment={
        <>
          <StatusBadge tone={STATUS()[status].tone}>
            {STATUS()[status].label}
          </StatusBadge>
          <StatusBadge tone={readiness.tone}>{readiness.label}</StatusBadge>
        </>
      }
      primaryAction={
        domain && canActivate && status !== 'active' ? (
          <Button
            onClick={() => setActivateOpen(true)}
            loading={activateMutation.isPending}
          >
            {t`Ativar domínio`}
          </Button>
        ) : undefined
      }
      actions={
        domain
          ? [
              {
                label: t`Verificar DNS`,
                icon: RefreshCwIcon,
                onClick: () => verifyMutation.mutate(),
                disabled: verifyMutation.isPending,
              },
            ]
          : undefined
      }
      menuActions={
        domain
          ? [
              {
                label: t`Remover domínio`,
                icon: Trash2Icon,
                destructive: true,
                onClick: () => setRemoveOpen(true),
                disabled: deleteMutation.isPending,
              },
            ]
          : undefined
      }
    >
      {status === 'token_mismatch' ? (
        <Alert variant="error">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>{t`O TXT publicado não é o esperado`}</AlertTitle>
          <AlertDescription>
            {t`Encontramos um valor diferente no DNS. Corrija o registro abaixo e verifique de novo.`}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col">
        <SettingsSection
          title={t`Passo a passo`}
          description={payload.statusSummary.message}
        >
          <SetupSteps steps={setupSteps(status)} />
        </SettingsSection>

        <SettingsSection
          title={t`Endereço do portal`}
          description={t`O hostname em que o portal responde. Trocar o hostname gera um novo token de verificação.`}
        >
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              createMutation.mutate()
            }}
          >
            <Field
              label={t`Hostname`}
              description={
                domain
                  ? t`Atual: ${{ hostname: domain.hostname }}`
                  : t`Use só o hostname, por exemplo portal.suaempresa.com.br.`
              }
            >
              <Input
                className="font-mono"
                value={hostname}
                onChange={(event) => setHostname(event.target.value)}
                placeholder={domain?.hostname ?? t`portal.suaempresa.com.br`}
                autoComplete="off"
                spellCheck={false}
                disabled={createMutation.isPending}
              />
            </Field>
            <div>
              <Button
                type="submit"
                loading={createMutation.isPending}
                disabled={!hostname.trim()}
              >
                {domain ? t`Atualizar domínio` : t`Salvar domínio`}
              </Button>
            </div>
          </form>
        </SettingsSection>

        {domain ? (
          <SettingsSection
            title={t`Registro DNS`}
            description={t`Publique este TXT no DNS do domínio para liberar a verificação.`}
          >
            <DnsRecordList
              aria-label={t`Registro TXT do portal`}
              records={[
                {
                  type: 'TXT',
                  name: diagnostics.host ?? '',
                  value: diagnostics.expectedValue ?? '',
                },
              ]}
            />
            <div className="flex flex-col gap-2">
              <p className="font-medium text-sm">
                {t`TXT encontrados na última verificação`}
              </p>
              {diagnostics.observedValues.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {diagnostics.observedValues.map((value, index) => {
                    const matches = value === diagnostics.expectedValue
                    const position = index + 1
                    const total = diagnostics.observedValues.length
                    return (
                      <li
                        key={value}
                        className="flex items-start gap-2 rounded-lg border bg-muted/32 px-3 py-2"
                      >
                        <span className="min-w-0 flex-1 break-all font-mono text-xs leading-5">
                          {value}
                        </span>
                        <StatusBadge tone={matches ? 'ok' : 'warning'}>
                          {matches ? t`Confere` : t`Diferente`}
                        </StatusBadge>
                        <CopyButton
                          value={value}
                          subject={t`o TXT encontrado ${position} de ${total}`}
                        />
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {t`Nenhum TXT encontrado até o momento. Depois de publicar, use “Verificar DNS”.`}
                </p>
              )}
            </div>
          </SettingsSection>
        ) : null}

        <SettingsSection
          title={t`Como o cliente vê`}
          description={t`A identidade do portal vem do logotipo e do nome da organização.`}
        >
          <div className="rounded-xl border bg-muted/32 p-6">
            <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-center">
              <PortalBrandPreviewMark logo={orgLogo} name={orgName} />
              <p className="font-semibold text-lg tracking-tight">{orgName}</p>
              <p className="text-muted-foreground text-sm">{t`Portal do cliente`}</p>
            </div>
          </div>
          {!orgLogo ? (
            <Alert variant="info">
              <AlertDescription>
                {t`Envie o logotipo da organização para personalizar o portal.`}{' '}
                <Link
                  to="/dashboard/settings/organization"
                  className="font-medium underline"
                >
                  {t`Configurar identidade`}
                </Link>
              </AlertDescription>
            </Alert>
          ) : null}
        </SettingsSection>

        <SettingsSection
          title={t`Situação`}
          description={t`O endereço em uso e o estado da verificação.`}
        >
          <DetailsList>
            <DetailsItem label={t`URL atual do portal`} mono>
              {payload.portalBaseUrl}
            </DetailsItem>
            <DetailsItem label={t`Domínio configurado`} mono>
              {domain?.hostname}
            </DetailsItem>
            <DetailsItem label={t`Última verificação`}>
              {formatInstant(domain?.lastVerifiedAt ?? null, 'date-time')}
            </DetailsItem>
            <DetailsItem label={t`Verificado em`}>
              {formatInstant(domain?.verifiedAt ?? null, 'date-time')}
            </DetailsItem>
            <DetailsItem label={t`Ativado em`}>
              {formatInstant(domain?.activatedAt ?? null, 'date-time')}
            </DetailsItem>
            <DetailsItem label={t`Pode ativar`}>
              <StatusBadge tone={canActivate ? 'ok' : 'neutral'}>
                {canActivate ? t`Sim` : t`Ainda não`}
              </StatusBadge>
            </DetailsItem>
          </DetailsList>
        </SettingsSection>
      </div>

      <ConfirmActionDialog
        open={activateOpen}
        onOpenChange={setActivateOpen}
        pending={activateMutation.isPending}
        title={t`Ativar ${domainName} como endereço do portal?`}
        description={t`Os links do portal enviados aos clientes passam a usar este endereço. O endereço anterior do portal continua funcionando.`}
        confirmLabel={t`Ativar domínio`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => activateMutation.mutate()}
      />

      <ConfirmActionDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        destructive
        pending={deleteMutation.isPending}
        title={t`Remover ${domainName}?`}
        description={t`O portal deixa de responder neste endereço e volta ao endereço padrão da plataforma. O registro TXT continua no seu DNS e pode ser apagado por lá.`}
        confirmLabel={t`Remover domínio`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => deleteMutation.mutate()}
      />
    </SettingsPage>
  )
}

function PortalBrandPreviewMark({
  logo,
  name,
}: {
  logo: string | null
  name: string
}) {
  if (logo) {
    return (
      <span className="inline-flex size-12 items-center justify-center overflow-hidden rounded-lg border bg-background">
        <img src={logo} alt={name} className="size-full object-contain" />
      </span>
    )
  }

  return (
    <span className="inline-flex size-12 items-center justify-center rounded-lg border bg-background font-semibold text-lg text-muted-foreground">
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

function PortalDomainSkeleton() {
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-32 w-full max-w-2xl rounded-xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
      </div>
    </SettingsPage>
  )
}
