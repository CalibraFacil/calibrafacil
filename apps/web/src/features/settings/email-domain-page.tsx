import { i18n } from '@lingui/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { EmailDomainResponse } from '@calibra-facil/client-runtime'
import { CircleAlertIcon, RefreshCwIcon, Trash2Icon } from 'lucide-react'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { calibraApi } from '@/utils/api'
import {
  normalizeEmailDnsRecords,
  suggestSendingSubdomain,
} from '@/features/settings/email-domain-records'
import { useEmailDomainData } from '@/features/settings/queries'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { formValuesEqual } from '@/shared/forms/form-equality'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DetailsItem, DetailsList } from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { formatInstant } from '@calibra-facil/shared/format'
import { settingsKeys } from '@/features/settings/keys'

import { DnsRecordList, SetupSteps, type SetupStep } from './domain-setup'
import { settingsFocusTarget } from './focus'
import {
  SaveStatus,
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
  useSavedAt,
} from './settings-page'

type Status = EmailDomainResponse['statusSummary']['status']

const STATUS = (): Record<Status, { label: string; tone: SignalTone }> => ({
  not_configured: { label: t`Não configurado`, tone: 'neutral' },
  waiting_verification: { label: t`Aguardando verificação`, tone: 'warning' },
  verified: { label: t`Verificado, falta ativar`, tone: 'info' },
  active: { label: t`Ativo`, tone: 'ok' },
})

const PAGE_TITLE = msg`Domínio de e-mail`
const PAGE_DESCRIPTION = msg`Envie os e-mails de OS, orçamentos e portal a partir do domínio do laboratório. Você publica alguns registros de DNS e pronto, sem criar conta em outro serviço. Sem configuração, tudo sai do remetente padrão da plataforma.`

/**
 * One step is current at a time: publishing the records and verifying them are
 * one step ("Publicar e verificar"), since the page cannot tell the two apart
 * (it only knows whether the provider has confirmed the records).
 */
export function setupSteps(status: Status): ReadonlyArray<SetupStep> {
  const reached: Record<Status, number> = {
    not_configured: 0,
    waiting_verification: 1,
    verified: 2,
    active: 3,
  }
  const state = (index: number): SetupStep['state'] =>
    index < reached[status]
      ? 'done'
      : index === reached[status]
        ? 'current'
        : 'todo'
  return [
    {
      id: 'domain',
      title: t`Informe o domínio e o remetente`,
      description: t`Gere os registros de DNS para um subdomínio dedicado ao envio.`,
      state: state(0),
    },
    {
      id: 'dns',
      title: t`Publique os registros e verifique`,
      description: t`Publique-os no serviço onde você gerencia o DNS do laboratório (a propagação leva de alguns minutos a algumas horas) e selecione “Verificar novamente”.`,
      state: state(1),
    },
    {
      id: 'activate',
      title: t`Ative o envio`,
      description: t`Os e-mails passam a sair do seu domínio.`,
      state: state(2),
    },
  ]
}

export function EmailDomainSettingsPage() {
  const queryClient = useQueryClient()
  const domainQuery = useEmailDomainData()

  const [hostname, setHostname] = useState('')
  const [fromLocalPart, setFromLocalPart] = useState<string | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [activateOpen, setActivateOpen] = useState(false)
  const [savedAt, markSaved] = useSavedAt()
  const savedDomain = domainQuery.data?.domain
  const sendingHostname = savedDomain?.hostname ?? hostname
  const savedLocalPart = savedDomain?.fromAddress.split('@')[0] ?? 'contato'
  const sendingLocalPart = fromLocalPart ?? savedLocalPart

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: settingsKeys.emailDomain })
  }

  const createMutation = useMutation({
    mutationFn: async () =>
      calibraApi.emailDomains.create({
        body: {
          hostname: sendingHostname,
          fromLocalPart: sendingLocalPart,
        },
      }),
    onSuccess: async () => {
      if (savedDomain) markSaved()
      toast.success(
        savedDomain
          ? t`Remetente salvo`
          : t`Registros gerados. Publique-os no seu DNS e verifique.`,
      )
      setFromLocalPart(null)
      await refresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao salvar remetente`,
      )
    },
  })

  const verifyMutation = useMutation({
    mutationFn: async () => calibraApi.emailDomains.verify(),
    onSuccess: (result) => {
      if (result.statusSummary.status === 'waiting_verification') {
        toast.info(t`O serviço de envio ainda não confirmou os registros DNS.`)
      } else {
        toast.success(t`Verificação atualizada`)
      }
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao verificar domínio`,
      )
    },
    // Whatever the outcome, the per-record states and the last check time moved.
    onSettled: refresh,
  })

  const activateMutation = useMutation({
    mutationFn: async () => calibraApi.emailDomains.activate(),
    onSuccess: async () => {
      setActivateOpen(false)
      toast.success(t`Envio pelo seu domínio ativado`)
      await refresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao ativar domínio`,
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async () => calibraApi.emailDomains.delete(),
    onSuccess: async () => {
      setHostname('')
      setFromLocalPart(null)
      setRemoveOpen(false)
      toast.success(
        t`Configuração removida. Os e-mails voltam ao remetente padrão.`,
      )
      await refresh()
    },
    onError: () => {
      toast.error(t`Falha ao remover configuração`)
    },
  })

  if (domainQuery.isLoading) {
    return <EmailDomainSkeleton />
  }

  if (domainQuery.isError) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <SettingsLoadError
          error={domainQuery.error}
          what={t`o domínio de e-mail`}
          onRetry={() => void domainQuery.refetch()}
          retrying={domainQuery.isRefetching}
        />
      </SettingsPage>
    )
  }

  const payload = domainQuery.data
  if (!payload) {
    return <EmailDomainSkeleton />
  }

  const domain = payload.domain
  const activateHostname = domain?.hostname ?? t`este domínio`
  const fromAddress = domain?.fromAddress ?? t`este endereço`
  const removeName = domain?.hostname ?? t`a configuração`
  const status = payload.statusSummary.status
  const keyHealth = payload.statusSummary.keyHealth
  const dnsRecords = normalizeEmailDnsRecords(domain?.dnsRecords)
  const subdomainSuggestion = domain ? null : suggestSendingSubdomain(hostname)
  const senderDirty = domain
    ? !formValuesEqual(sendingLocalPart, savedLocalPart)
    : true
  const canActivate = payload.statusSummary.canActivate

  // While the provider has not confirmed the records, publishing them is what
  // the person has to do next: the DNS records come before the sender form.
  const dnsFirst = dnsRecords.length > 0 && status === 'waiting_verification'
  const senderSection = (
    <>
      {domain?.mode !== 'byok' ? (
        <SettingsSection
          id="remetente"
          title={t`Remetente`}
          description={t`Use um subdomínio dedicado, como certificados.seulaboratorio.com.br. Para trocar de domínio, remova a configuração atual e crie outra.`}
        >
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              createMutation.mutate()
            }}
          >
            <Field
              label={t`Domínio de envio`}
              description={t`Um subdomínio separa a reputação dos e-mails do sistema da do domínio que a sua equipe usa no dia a dia.`}
            >
              <Input
                className="font-mono"
                value={sendingHostname}
                onChange={(event) => setHostname(event.target.value)}
                placeholder={t`certificados.seulaboratorio.com.br`}
                autoComplete="off"
                spellCheck={false}
                disabled={Boolean(domain) || createMutation.isPending}
              />
            </Field>
            {subdomainSuggestion ? (
              <p className="-mt-3 text-sm text-warning-foreground">
                {t`Você digitou o domínio principal.`}{' '}
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => setHostname(subdomainSuggestion)}
                >
                  {t`Usar ${subdomainSuggestion}`}
                </button>
              </p>
            ) : null}

            <Field
              label={t`Endereço do remetente`}
              description={t`Os clientes veem este endereço e o nome do laboratório. As respostas vão para o e-mail de contato da organização.`}
            >
              <div className="flex items-center gap-2">
                <Input
                  value={sendingLocalPart}
                  onChange={(event) => setFromLocalPart(event.target.value)}
                  className="max-w-44 font-mono"
                  disabled={createMutation.isPending}
                />
                <span className="min-w-0 truncate font-mono text-muted-foreground text-sm">
                  @{sendingHostname.trim() || t`seu-dominio`}
                </span>
              </div>
            </Field>

            <div className="flex items-center gap-3">
              <Button
                type="submit"
                loading={createMutation.isPending}
                disabled={
                  !sendingHostname.trim() ||
                  !sendingLocalPart.trim() ||
                  !senderDirty
                }
              >
                {domain ? t`Salvar remetente` : t`Gerar registros DNS`}
              </Button>
              {domain ? (
                <span className="text-muted-foreground text-sm">
                  <SaveStatus dirty={senderDirty} savedAt={savedAt} />
                </span>
              ) : null}
            </div>
          </form>
        </SettingsSection>
      ) : (
        <SettingsSection
          id="remetente"
          title={t`Remetente`}
          description={t`Esta configuração usa a sua própria conta do serviço de envio.`}
        >
          <p className="text-muted-foreground text-sm">
            {t`Sua configuração anterior continua funcionando. A remoção não exclui o domínio da sua conta no serviço de envio.`}
          </p>
        </SettingsSection>
      )}
    </>
  )

  const dnsSection =
    dnsRecords.length > 0 ? (
      <SettingsSection
        title={t`Registros DNS`}
        description={t`Gerados pelo serviço de envio. Copie exatamente como estão, sem alterar nada.`}
      >
        <DnsRecordList records={dnsRecords} />
        <Alert>
          <AlertDescription>
            {t`Se o seu DNS recusar algum registro por conflito de nome, confira se já existe outro registro com o mesmo nome. Um host não pode ter um CNAME junto de outros tipos de registro.`}
          </AlertDescription>
        </Alert>
      </SettingsSection>
    ) : null

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
      titleAdornment={
        <>
          <StatusBadge tone={STATUS()[status].tone}>
            {STATUS()[status].label}
          </StatusBadge>
          {keyHealth.status !== 'ok' ? (
            <StatusBadge tone="critical">
              {keyHealth.status === 'invalid'
                ? t`Serviço de envio indisponível`
                : t`Limite de envio atingido`}
            </StatusBadge>
          ) : null}
        </>
      }
      primaryAction={
        domain && canActivate && status !== 'active' ? (
          <Button
            onClick={() => setActivateOpen(true)}
            loading={activateMutation.isPending}
          >
            {t`Ativar envio`}
          </Button>
        ) : undefined
      }
      actions={
        domain
          ? [
              {
                label: t`Verificar novamente`,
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
                label: t`Remover configuração`,
                icon: Trash2Icon,
                destructive: true,
                onClick: () => setRemoveOpen(true),
                disabled: deleteMutation.isPending,
              },
            ]
          : undefined
      }
    >
      {!payload.replyToEmail ? (
        <Alert variant="warning">
          <CircleAlertIcon aria-hidden />
          <AlertDescription>
            <Trans>
              Defina o e-mail de contato do laboratório em{' '}
              <Link
                to="/dashboard/settings/organization"
                className="font-medium underline"
              >
                identidade da organização
              </Link>{' '}
              para receber as respostas dos seus clientes.
            </Trans>
          </AlertDescription>
        </Alert>
      ) : null}

      {keyHealth.status !== 'ok' && domain ? (
        <Alert variant="error">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>
            {keyHealth.status === 'invalid'
              ? t`O acesso ao serviço de envio foi recusado. Confira a RESEND_API_KEY na configuração do servidor.`
              : t`O serviço de envio atingiu o limite de uso. Aguarde e tente novamente.`}
          </AlertTitle>
          {keyHealth.lastError ? (
            <AlertDescription className="break-all font-mono text-xs">
              {keyHealth.lastError}
            </AlertDescription>
          ) : null}
        </Alert>
      ) : null}

      <div className="flex flex-col">
        <SettingsSection
          title={t`Passo a passo`}
          description={payload.statusSummary.message}
        >
          <SetupSteps steps={setupSteps(status)} />
        </SettingsSection>

        {dnsFirst ? (
          <>
            {dnsSection}
            {senderSection}
          </>
        ) : (
          <>
            {senderSection}
            {dnsSection}
          </>
        )}

        {domain ? (
          <SettingsSection
            title={t`Situação atual`}
            description={t`O que está configurado e quando foi verificado.`}
          >
            <DetailsList>
              <DetailsItem label={t`Domínio`} mono>
                {domain.hostname}
              </DetailsItem>
              <DetailsItem label={t`Remetente atual`}>
                {status === 'active'
                  ? domain.fromAddress
                  : t`Remetente padrão da plataforma`}
              </DetailsItem>
              <DetailsItem label={t`Remetente configurado`} mono>
                {domain.fromAddress}
              </DetailsItem>
              <DetailsItem label={t`Respostas vão para`}>
                {payload.replyToEmail ?? t`Não configurado`}
              </DetailsItem>
              {domain.mode === 'byok' ? (
                <DetailsItem label={t`Chave de API`} mono>
                  {domain.apiKeyMasked}
                </DetailsItem>
              ) : null}
              <DetailsItem label={t`Última verificação`}>
                {formatInstant(domain.lastVerifiedAt ?? null, 'date-time')}
              </DetailsItem>
              <DetailsItem label={t`Verificado em`}>
                {formatInstant(domain.verifiedAt, 'date-time')}
              </DetailsItem>
              <DetailsItem label={t`Ativado em`}>
                {formatInstant(domain.activatedAt ?? null, 'date-time')}
              </DetailsItem>
            </DetailsList>
          </SettingsSection>
        ) : null}
      </div>

      <ConfirmActionDialog
        open={activateOpen}
        onOpenChange={setActivateOpen}
        pending={activateMutation.isPending}
        title={t`Ativar o envio por ${activateHostname}?`}
        description={t`A partir de agora os e-mails de OS, orçamentos e portal saem de ${fromAddress}, no lugar do remetente padrão da plataforma.`}
        confirmLabel={t`Ativar envio`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => activateMutation.mutate()}
      />

      <ConfirmActionDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        destructive
        pending={deleteMutation.isPending}
        title={t`Remover ${removeName}?`}
        description={
          domain?.mode === 'byok'
            ? t`Os e-mails voltam a sair do remetente padrão da plataforma. Os registros DNS que você publicou continuam no seu DNS e podem ser apagados por lá. A remoção não exclui o domínio da sua conta no serviço de envio.`
            : t`Os e-mails voltam a sair do remetente padrão da plataforma. Os registros DNS que você publicou continuam no seu DNS e podem ser apagados por lá.`
        }
        confirmLabel={t`Remover configuração`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => deleteMutation.mutate()}
      />
    </SettingsPage>
  )
}

function EmailDomainSkeleton() {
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
