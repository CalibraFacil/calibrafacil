import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { PortalDomainResponse } from '@calibra-facil/client-runtime'
import { useActiveOrganization } from '@calibra-facil/auth/client'
import {
  AlertCircleIcon,
  Delete02Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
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

const STATUS: Record<Status, { label: string; tone: SignalTone }> = {
  not_configured: { label: 'Não configurado', tone: 'neutral' },
  waiting_dns: { label: 'Aguardando DNS', tone: 'warning' },
  token_mismatch: { label: 'TXT divergente', tone: 'critical' },
  ready_to_verify: { label: 'Pronto para verificar', tone: 'info' },
  verified: { label: 'Verificado, falta ativar', tone: 'info' },
  active: { label: 'Ativo', tone: 'ok' },
}

const READINESS: Record<
  PortalDomainResponse['statusSummary']['readiness'],
  { label: string; tone: SignalTone }
> = {
  active: { label: 'Em produção', tone: 'ok' },
  ready: { label: 'Pronto', tone: 'info' },
  not_ready: { label: 'Não pronto', tone: 'neutral' },
}

const PAGE_TITLE = 'Domínio do portal'
const PAGE_DESCRIPTION =
  'O endereço em que os seus clientes acessam o portal, com a identidade do laboratório. O sistema do laboratório continua no domínio principal.'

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
      title: 'Informe o endereço do portal',
      description: 'Só o hostname, como portal.suaempresa.com.br.',
      state: state(0),
    },
    {
      id: 'txt',
      title: 'Publique o registro TXT no seu DNS',
      description:
        'Copie o nome e o valor abaixo. A propagação leva de alguns minutos a algumas horas.',
      state: state(1),
    },
    {
      id: 'verify',
      title: 'Verifique o DNS',
      description: 'Confirmamos que o TXT publicado é o esperado.',
      state: state(2),
    },
    {
      id: 'activate',
      title: 'Ative o domínio',
      description: 'O portal passa a responder no seu endereço.',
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
      toast.success('Domínio salvo. Publique o registro TXT e verifique.')
      await refresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao salvar domínio',
      )
    },
  })

  const verifyMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.portalDomains.verify()
    },
    onSuccess: () => {
      toast.success('Domínio verificado')
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao verificar domínio',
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
      toast.success('Domínio ativado')
      await refresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao ativar domínio',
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
      toast.success('Domínio removido')
      await refresh()
    },
    onError: () => {
      toast.error('Falha ao remover domínio')
    },
  })

  if (domainQuery.isLoading) {
    return <PortalDomainSkeleton />
  }

  if (domainQuery.isError) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <SettingsLoadError
          error={domainQuery.error}
          what="o domínio do portal"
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
  const readiness = READINESS[payload.statusSummary.readiness]
  const orgName = activeOrg?.name ?? 'CalibraFácil'
  const orgLogo = activeOrg?.logo ?? null
  const canActivate = payload.statusSummary.canActivate

  return (
    <SettingsPage
      title={PAGE_TITLE}
      description={PAGE_DESCRIPTION}
      titleAdornment={
        <>
          <StatusBadge tone={STATUS[status].tone}>
            {STATUS[status].label}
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
            Ativar domínio
          </Button>
        ) : undefined
      }
      actions={
        domain
          ? [
              {
                label: 'Verificar DNS',
                icon: RefreshIcon,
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
                label: 'Remover domínio',
                icon: Delete02Icon,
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
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden />
          <AlertTitle>O TXT publicado não é o esperado</AlertTitle>
          <AlertDescription>
            Encontramos um valor diferente no DNS. Corrija o registro abaixo e
            verifique de novo.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col">
        <SettingsSection
          title="Passo a passo"
          description={payload.statusSummary.message}
        >
          <SetupSteps steps={setupSteps(status)} />
        </SettingsSection>

        <SettingsSection
          title="Endereço do portal"
          description="O hostname em que o portal responde. Trocar o hostname gera um novo token de verificação."
        >
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              createMutation.mutate()
            }}
          >
            <Field
              label="Hostname"
              description={
                domain
                  ? `Atual: ${domain.hostname}`
                  : 'Use só o hostname, por exemplo portal.suaempresa.com.br.'
              }
            >
              <Input
                className="font-mono"
                value={hostname}
                onChange={(event) => setHostname(event.target.value)}
                placeholder={domain?.hostname ?? 'portal.suaempresa.com.br'}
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
                {domain ? 'Atualizar domínio' : 'Salvar domínio'}
              </Button>
            </div>
          </form>
        </SettingsSection>

        {domain ? (
          <SettingsSection
            title="Registro DNS"
            description="Publique este TXT no DNS do domínio para liberar a verificação."
          >
            <DnsRecordList
              aria-label="Registro TXT do portal"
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
                TXT encontrados na última verificação
              </p>
              {diagnostics.observedValues.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {diagnostics.observedValues.map((value, index) => {
                    const matches = value === diagnostics.expectedValue
                    return (
                      <li
                        key={value}
                        className="flex items-start gap-2 rounded-lg border bg-muted/32 px-3 py-2"
                      >
                        <span className="min-w-0 flex-1 break-all font-mono text-xs leading-5">
                          {value}
                        </span>
                        <StatusBadge tone={matches ? 'ok' : 'warning'}>
                          {matches ? 'Confere' : 'Diferente'}
                        </StatusBadge>
                        <CopyButton
                          value={value}
                          subject={`o TXT encontrado ${index + 1} de ${diagnostics.observedValues.length}`}
                        />
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">
                  Nenhum TXT encontrado até o momento. Depois de publicar, use
                  “Verificar DNS”.
                </p>
              )}
            </div>
          </SettingsSection>
        ) : null}

        <SettingsSection
          title="Como o cliente vê"
          description="A identidade do portal vem do logotipo e do nome da organização."
        >
          <div className="rounded-xl border bg-muted/32 p-6">
            <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-center">
              <PortalBrandPreviewMark logo={orgLogo} name={orgName} />
              <p className="font-semibold text-lg tracking-tight">{orgName}</p>
              <p className="text-muted-foreground text-sm">Portal do cliente</p>
            </div>
          </div>
          {!orgLogo ? (
            <Alert variant="info">
              <AlertDescription>
                Envie o logotipo da organização para personalizar o portal.{' '}
                <Link
                  to="/dashboard/settings/organization"
                  className="font-medium underline"
                >
                  Configurar identidade
                </Link>
              </AlertDescription>
            </Alert>
          ) : null}
        </SettingsSection>

        <SettingsSection
          title="Situação"
          description="O endereço em uso e o estado da verificação."
        >
          <DetailsList>
            <DetailsItem label="URL atual do portal" mono>
              {payload.portalBaseUrl}
            </DetailsItem>
            <DetailsItem label="Domínio configurado" mono>
              {domain?.hostname}
            </DetailsItem>
            <DetailsItem label="Última verificação">
              {formatInstant(domain?.lastVerifiedAt ?? null, 'date-time')}
            </DetailsItem>
            <DetailsItem label="Verificado em">
              {formatInstant(domain?.verifiedAt ?? null, 'date-time')}
            </DetailsItem>
            <DetailsItem label="Ativado em">
              {formatInstant(domain?.activatedAt ?? null, 'date-time')}
            </DetailsItem>
            <DetailsItem label="Pode ativar">
              <StatusBadge tone={canActivate ? 'ok' : 'neutral'}>
                {canActivate ? 'Sim' : 'Ainda não'}
              </StatusBadge>
            </DetailsItem>
          </DetailsList>
        </SettingsSection>
      </div>

      <ConfirmActionDialog
        open={activateOpen}
        onOpenChange={setActivateOpen}
        pending={activateMutation.isPending}
        title={`Ativar ${domain?.hostname ?? 'o domínio'} como endereço do portal?`}
        description="Os links do portal enviados aos clientes passam a usar este endereço. O endereço anterior do portal continua funcionando."
        confirmLabel="Ativar domínio"
        finalFocus={settingsFocusTarget}
        onConfirm={() => activateMutation.mutate()}
      />

      <ConfirmActionDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        destructive
        pending={deleteMutation.isPending}
        title={`Remover ${domain?.hostname ?? 'o domínio'}?`}
        description="O portal deixa de responder neste endereço e volta ao endereço padrão da plataforma. O registro TXT continua no seu DNS e pode ser apagado por lá."
        confirmLabel="Remover domínio"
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
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-32 w-full max-w-2xl rounded-xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
      </div>
    </SettingsPage>
  )
}
