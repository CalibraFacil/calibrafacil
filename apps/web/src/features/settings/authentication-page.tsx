import { i18n } from '@lingui/core'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { SsoVerificationRecord } from '@calibra-facil/client-runtime'
import {
  ChevronRightIcon,
  CircleAlertIcon,
  FingerprintPatternIcon,
  MailIcon,
  RefreshCwIcon,
  Trash2Icon,
} from 'lucide-react'
import { msg, t } from '@lingui/core/macro'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import { useSettings } from '@/contexts/settings-context'
import { calibraApi, resolveCloudApiUrl } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { CopyButton } from '@/shared/copy-button'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { DetailsItem, DetailsList } from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Textarea } from '@calibra-facil/ui/textarea'
import { useApiKeysData, useSsoSettingsData } from '@/features/settings/queries'
import { formatInstant } from '@calibra-facil/shared/format'
import { settingsKeys } from '@/features/settings/keys'

import { DnsRecordList, SetupSteps } from './domain-setup'
import { settingsFocusTarget } from './focus'
import {
  SettingsFormRow,
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

type VerificationRecord = SsoVerificationRecord

const PAGE_TITLE = msg`Autenticação`
const PAGE_DESCRIPTION = msg`Como você acessa a conta e como a organização usa login corporativo e chaves de API.`

export function AuthenticationSettingsPage() {
  const { user, isLoading } = useSettings()
  const { data: activeOrg, isPending: isLoadingOrg } = useActiveOrganization()

  if (isLoading || isLoadingOrg) {
    return <AuthenticationSkeleton />
  }

  const organizationType =
    activeOrg && 'type' in activeOrg && typeof activeOrg.type === 'string'
      ? activeOrg.type
      : 'LAB'

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <div className="flex flex-col">
        <SettingsSection
          id="metodos-de-acesso"
          title={t`Métodos de acesso`}
          description={t`Como você entra na sua conta.`}
        >
          <RowList aria-label={t`Métodos de acesso`}>
            <SettingsRow
              media={<RowIcon icon={MailIcon} />}
              title={t`Email e código`}
              subtitle={user?.email ?? t`Email não disponível`}
              badges={
                <StatusBadge tone={user?.emailVerified ? 'ok' : 'warning'}>
                  {user?.emailVerified ? t`Verificado` : t`Não verificado`}
                </StatusBadge>
              }
            />
            <SettingsRow
              media={<RowIcon icon={FingerprintPatternIcon} />}
              title={t`Passkeys`}
              subtitle={t`Entre sem senha com biometria ou o gerenciador de senhas.`}
              actions={
                <Button
                  variant="ghost"
                  size="sm"
                  render={<Link to="/dashboard/settings/passkeys" />}
                >
                  {t`Gerenciar`}
                  <ChevronRightIcon />
                </Button>
              }
            />
          </RowList>
        </SettingsSection>

        {organizationType === 'LAB' ? (
          <>
            <SsoSettingsSection
              key={activeOrg?.id ?? 'no-org'}
              activeOrganizationKey={activeOrg?.id ?? null}
            />
            <ApiKeysSection />
          </>
        ) : (
          <SettingsSection
            id="sso"
            title={t`SSO corporativo`}
            description={t`O login corporativo está disponível só para organizações do tipo laboratório.`}
          >
            <p className="text-muted-foreground text-sm">
              {t`Esta organização não é um laboratório.`}
            </p>
          </SettingsSection>
        )}
      </div>
    </SettingsPage>
  )
}

function RowIcon({ icon: Icon }: { icon: typeof MailIcon }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
      <Icon aria-hidden className="size-4.5" />
    </span>
  )
}

type KeyAction = { kind: 'rotate' | 'revoke'; id: string; name: string }

function ApiKeysSection() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [latestSecret, setLatestSecret] = useState<string | null>(null)
  const [keyAction, setKeyAction] = useState<KeyAction | null>(null)
  const [keyActionOpen, setKeyActionOpen] = useState(false)
  const apiReferenceUrl = resolveCloudApiUrl('/api/public/v2/reference')

  const apiKeysQuery = useApiKeysData()

  const createMutation = useMutation({
    mutationFn: () => calibraApi.apiKeys.create({ body: { name } }),
    onSuccess: async (data) => {
      setLatestSecret(data.secret)
      setName('')
      toast.success(t`API key criada`)
      await queryClient.invalidateQueries({ queryKey: settingsKeys.apiKeys })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao criar API key`,
      )
    },
  })

  const rotateMutation = useMutation({
    mutationFn: (id: string) =>
      calibraApi.apiKeys.rotate({ params: { id: id } }),
    onSuccess: async (data) => {
      setLatestSecret(data.secret)
      setKeyActionOpen(false)
      toast.success(t`API key rotacionada`)
      await queryClient.invalidateQueries({ queryKey: settingsKeys.apiKeys })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao rotacionar API key`,
      )
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      calibraApi.apiKeys.revoke({ params: { id: id } }),
    onSuccess: async () => {
      setKeyActionOpen(false)
      toast.success(t`API key revogada`)
      await queryClient.invalidateQueries({ queryKey: settingsKeys.apiKeys })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao revogar API key`,
      )
    },
  })

  const apiKeys = apiKeysQuery.data?.data ?? []
  const actionPending = rotateMutation.isPending || revokeMutation.isPending

  return (
    <SettingsSection
      id="api-keys"
      title={t`API keys`}
      description={t`Chaves para integrar sistemas externos à API pública do laboratório. A chave nasce com escopos de leitura para clientes, instrumentos, ordens e certificados.`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <p className="min-w-0 text-muted-foreground text-sm">
          {t`A referência técnica interativa da API fica disponível a quem tem uma sessão válida no laboratório.`}
        </p>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={
            <a
              href={apiReferenceUrl}
              target="_blank"
              rel="noreferrer nofollow"
            />
          }
        >
          {t`Abrir referência`}
        </Button>
      </div>

      {latestSecret ? (
        <Alert variant="warning">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>{t`Guarde esta chave agora`}</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              {t`Este segredo é exibido só uma vez. Depois de fechar, não dá para vê-lo de novo.`}
            </p>
            <div className="flex items-start gap-2 rounded-lg border bg-background px-3 py-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xs leading-5 select-all">
                {latestSecret}
              </code>
              <CopyButton value={latestSecret} subject={t`a chave criada`} />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLatestSecret(null)}
            >
              {t`Já guardei`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <form
        className="flex flex-col gap-3 @lg:flex-row @lg:items-end"
        onSubmit={(event) => {
          event.preventDefault()
          createMutation.mutate()
        }}
      >
        <Field label={t`Nome da chave`} className="flex-1">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t`Ex.: ERP principal`}
            disabled={createMutation.isPending}
          />
        </Field>
        {/* Outline: the SSO form above owns the page's filled primary. */}
        <Button
          type="submit"
          variant="outline"
          loading={createMutation.isPending}
          disabled={!name.trim()}
        >
          {t`Criar API key`}
        </Button>
      </form>

      {apiKeysQuery.isPending ? (
        <Skeleton className="h-20 w-full rounded-xl" />
      ) : apiKeysQuery.error && !apiKeysQuery.data ? (
        <SettingsLoadError
          error={apiKeysQuery.error}
          what={t`as API keys`}
          onRetry={() => void apiKeysQuery.refetch()}
          retrying={apiKeysQuery.isRefetching}
        />
      ) : apiKeys.length === 0 ? (
        <SettingsEmpty
          title={t`Nenhuma API key`}
          description={t`As chaves que você criar aparecem aqui, com o último uso e a validade.`}
        />
      ) : (
        <RowList aria-label={t`API keys`}>
          {apiKeys.map((key) => {
            const scopes = key.scopes.join(', ')
            const allowedIps = key.allowedIps?.join(', ') ?? ''
            const lastUsed = key.lastUsedAt
              ? formatInstant(key.lastUsedAt, 'date-time')
              : t`nunca utilizada`
            const validity = key.expiresAt
              ? t`válida até ${{ date: formatInstant(key.expiresAt, 'date') }}`
              : t`sem validade (chave antiga: rotacione para definir uma)`
            return (
              <SettingsRow
                key={key.id}
                title={key.name}
                badges={
                  key.revokedAt ? (
                    <StatusBadge tone="neutral">{t`Revogada`}</StatusBadge>
                  ) : (
                    <StatusBadge tone="ok">{t`Ativa`}</StatusBadge>
                  )
                }
                subtitle={
                  <span className="flex flex-col gap-0.5">
                    <span className="font-mono">{key.keyPrefix}…</span>
                    <span>{t`Escopos: ${scopes}`}</span>
                    <span>
                      {t`Último uso: ${lastUsed}`}
                      {' · '}
                      {validity}
                    </span>
                    {key.allowedIps && key.allowedIps.length > 0 ? (
                      <span>{t`Aceita apenas: ${allowedIps}`}</span>
                    ) : null}
                  </span>
                }
                actions={
                  key.revokedAt ? null : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setKeyAction({
                            kind: 'rotate',
                            id: key.id,
                            name: key.name,
                          })
                          setKeyActionOpen(true)
                        }}
                      >
                        {t`Rotacionar`}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setKeyAction({
                            kind: 'revoke',
                            id: key.id,
                            name: key.name,
                          })
                          setKeyActionOpen(true)
                        }}
                      >
                        {t`Revogar`}
                      </Button>
                    </>
                  )
                }
              />
            )
          })}
        </RowList>
      )}

      <ConfirmActionDialog
        open={keyActionOpen}
        onOpenChange={setKeyActionOpen}
        destructive
        pending={actionPending}
        title={
          keyAction?.kind === 'rotate'
            ? t`Rotacionar “${{ name: keyAction.name }}”?`
            : t`Revogar “${{ name: keyAction?.name ?? '' }}”?`
        }
        description={
          keyAction?.kind === 'rotate'
            ? t`A chave atual para de funcionar na hora e uma nova é gerada, exibida uma única vez. Atualize o sistema que a usa antes de fechar.`
            : t`A chave para de funcionar na hora e não pode ser reativada. Os sistemas que a usam perdem o acesso à API.`
        }
        confirmLabel={
          keyAction?.kind === 'rotate' ? t`Rotacionar chave` : t`Revogar chave`
        }
        finalFocus={settingsFocusTarget}
        onConfirm={() => {
          if (!keyAction) return
          if (keyAction.kind === 'rotate') rotateMutation.mutate(keyAction.id)
          else revokeMutation.mutate(keyAction.id)
        }}
      />
    </SettingsSection>
  )
}

function SsoSettingsSection({
  activeOrganizationKey,
}: {
  activeOrganizationKey: string | null
}) {
  const queryClient = useQueryClient()
  const [providerId, setProviderId] = useState('')
  const [issuer, setIssuer] = useState('')
  const [domain, setDomain] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [scopes, setScopes] = useState('openid, email, profile')
  const [verificationRecord, setVerificationRecord] =
    useState<VerificationRecord | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)

  const ssoQuery = useSsoSettingsData({
    organizationKey: activeOrganizationKey,
    enabled: Boolean(activeOrganizationKey),
  })

  const createProviderMutation = useMutation({
    mutationFn: async () => {
      const parsedScopes = scopes
        .split(',')
        .map((scope) => scope.trim())
        .filter(Boolean)

      return calibraApi.sso.createProvider({
        body: {
          providerId,
          issuer,
          domain,
          clientId,
          clientSecret,
          scopes: parsedScopes,
        },
      })
    },
    onSuccess: async (data) => {
      setVerificationRecord(data.verificationRecord)
      setClientSecret('')
      toast.success(t`Provedor SSO registrado`)
      await queryClient.invalidateQueries({
        queryKey: settingsKeys.ssoSettings(activeOrganizationKey),
      })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao registrar provedor SSO`,
      )
    },
  })

  const requestVerificationMutation = useMutation({
    mutationFn: (targetProviderId: string) =>
      calibraApi.sso.requestDomainVerification({
        params: { providerId: targetProviderId },
      }),
    onSuccess: (data) => {
      setVerificationRecord(data.verificationRecord)
      toast.success(t`Novo token DNS gerado`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao gerar token DNS`,
      )
    },
  })

  const verifyDomainMutation = useMutation({
    mutationFn: (targetProviderId: string) =>
      calibraApi.sso.verifyDomain({ params: { providerId: targetProviderId } }),
    onSuccess: async () => {
      setVerificationRecord(null)
      toast.success(t`Domínio verificado com sucesso`)
      await queryClient.invalidateQueries({
        queryKey: settingsKeys.ssoSettings(activeOrganizationKey),
      })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao verificar domínio`,
      )
    },
  })

  const deleteProviderMutation = useMutation({
    mutationFn: (targetProviderId: string) =>
      calibraApi.sso.deleteProvider({
        params: { providerId: targetProviderId },
      }),
    onSuccess: async () => {
      setVerificationRecord(null)
      setIssuer('')
      setDomain('')
      setClientId('')
      setClientSecret('')
      setRemoveOpen(false)
      toast.success(t`Provedor SSO removido`)
      await queryClient.invalidateQueries({
        queryKey: settingsKeys.ssoSettings(activeOrganizationKey),
      })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao remover provedor SSO`,
      )
    },
  })

  if (!activeOrganizationKey) {
    return (
      <SettingsSection
        id="sso"
        title={t`SSO corporativo`}
        description={t`Login corporativo via OIDC para o laboratório.`}
      >
        <p className="text-muted-foreground text-sm">
          {t`Selecione uma organização para configurar a autenticação corporativa.`}
        </p>
      </SettingsSection>
    )
  }

  if (ssoQuery.isLoading) {
    return <SsoSkeleton />
  }

  if (ssoQuery.isError) {
    return (
      <SettingsSection
        id="sso"
        title={t`SSO corporativo`}
        description={t`Login corporativo via OIDC para o laboratório.`}
      >
        <SettingsLoadError
          error={ssoQuery.error}
          what={t`a configuração do SSO`}
          onRetry={() => void ssoQuery.refetch()}
          retrying={ssoQuery.isRefetching}
        />
      </SettingsSection>
    )
  }

  const data = ssoQuery.data
  if (!data) {
    return <SsoSkeleton />
  }

  const provider = data.provider
  const canManage = data.access.canManage
  const verified = Boolean(provider?.domainVerified)

  return (
    <>
      <SettingsSection
        id="sso"
        title={t`SSO corporativo`}
        description={t`Login corporativo via OIDC para o laboratório. Só o proprietário da organização cadastra, verifica ou remove o provedor.`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {provider ? (
            <StatusBadge tone={verified ? 'ok' : 'warning'}>
              {verified ? t`Domínio verificado` : t`Domínio pendente`}
            </StatusBadge>
          ) : (
            <StatusBadge tone="neutral">{t`Não configurado`}</StatusBadge>
          )}
          {provider ? (
            <Badge variant="outline" className="font-mono">
              {provider.domainHost}
            </Badge>
          ) : null}
        </div>

        {!canManage ? (
          <Alert variant="info">
            <AlertDescription>
              {t`Você pode consultar o estado do SSO, mas só o proprietário da organização cadastra, verifica ou remove o provedor.`}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <p className="font-medium text-sm">{t`URL de callback`}</p>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/32 px-3 py-2">
            <span className="min-w-0 flex-1 break-all font-mono text-xs leading-5">
              {provider?.redirectURI ??
                t`Aparece depois de cadastrar o provedor`}
            </span>
            {provider?.redirectURI ? (
              <CopyButton
                value={provider.redirectURI}
                subject={t`a URL de callback`}
              />
            ) : null}
          </div>
          <p className="text-muted-foreground text-xs">
            {t`Cadastre esta URL no provedor OIDC como redirect/callback URI.`}
          </p>
        </div>

        {provider ? (
          <>
            <DetailsList>
              <DetailsItem label={t`Provider ID`} mono>
                {provider.providerId}
              </DetailsItem>
              <DetailsItem label={t`Issuer`} mono>
                <span className="break-all">{provider.issuer}</span>
              </DetailsItem>
              <DetailsItem label={t`Client ID`} mono>
                {provider.oidcConfig?.clientIdLastFour
                  ? `••••${provider.oidcConfig.clientIdLastFour}`
                  : null}
              </DetailsItem>
              <DetailsItem label={t`Discovery endpoint`} mono>
                <span className="break-all">
                  {provider.oidcConfig?.discoveryEndpoint ?? t`Não disponível`}
                </span>
              </DetailsItem>
              <DetailsItem label={t`Scopes`} mono>
                {(provider.oidcConfig?.scopes ?? []).join(', ') ||
                  t`openid, email, profile`}
              </DetailsItem>
              <DetailsItem label={t`Autenticação do token`} mono>
                {provider.oidcConfig?.tokenEndpointAuthentication ??
                  t`client_secret_basic`}
              </DetailsItem>
            </DetailsList>

            {!verified ? (
              <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
                <SetupSteps
                  aria-label={t`Verificação do domínio`}
                  steps={[
                    {
                      id: 'registered',
                      title: t`Provedor cadastrado`,
                      state: 'done',
                    },
                    {
                      id: 'txt',
                      title: t`Publique o registro TXT no DNS do domínio`,
                      description: verificationRecord
                        ? t`Prove que o domínio é do laboratório com o registro abaixo.`
                        : t`Gere um token DNS para ver o registro a publicar.`,
                      state: 'current',
                    },
                    {
                      id: 'verify',
                      title: t`Verifique o domínio`,
                      description: t`Depois de publicar, confirmamos o registro. Até lá, o login por SSO fica indisponível.`,
                      state: 'todo',
                    },
                  ]}
                />
                {verificationRecord ? (
                  <DnsRecordList
                    aria-label={t`Registro DNS de verificação do SSO`}
                    records={[
                      {
                        type: verificationRecord.type,
                        name: verificationRecord.host,
                        value: verificationRecord.value,
                      },
                    ]}
                  />
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={() =>
                      verifyDomainMutation.mutate(provider.providerId)
                    }
                    loading={verifyDomainMutation.isPending}
                    disabled={!canManage}
                  >
                    {t`Verificar domínio`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      requestVerificationMutation.mutate(provider.providerId)
                    }
                    loading={requestVerificationMutation.isPending}
                    disabled={!canManage}
                  >
                    <RefreshCwIcon />
                    {verificationRecord
                      ? t`Reemitir token DNS`
                      : t`Gerar token DNS`}
                  </Button>
                </div>
              </div>
            ) : null}

            <div>
              <Button
                type="button"
                variant="destructive-outline"
                disabled={
                  !data.access.canDelete || deleteProviderMutation.isPending
                }
                onClick={() => setRemoveOpen(true)}
              >
                <Trash2Icon />
                {t`Remover provedor`}
              </Button>
            </div>
          </>
        ) : (
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              createProviderMutation.mutate()
            }}
          >
            <SettingsFormRow>
              <Field label={t`Provider ID`}>
                <Input
                  value={providerId}
                  onChange={(event) => setProviderId(event.target.value)}
                  placeholder={t`laboratorio-oidc`}
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
              <Field
                label={t`Domínio corporativo`}
                description={t`Pode ser um domínio simples; o sistema normaliza para HTTPS.`}
              >
                <Input
                  value={domain}
                  onChange={(event) => setDomain(event.target.value)}
                  placeholder={t`laboratorio.com.br`}
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
            </SettingsFormRow>
            <SettingsFormRow>
              <Field label={t`Issuer OIDC`}>
                <Input
                  value={issuer}
                  onChange={(event) => setIssuer(event.target.value)}
                  placeholder={t`https://idp.empresa.com/realms/lab`}
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
              <Field label={t`Client ID`}>
                <Input
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
            </SettingsFormRow>
            <Field label={t`Client secret`}>
              <Input
                type="password"
                autoComplete="off"
                value={clientSecret}
                onChange={(event) => setClientSecret(event.target.value)}
                disabled={!canManage || createProviderMutation.isPending}
                required
              />
            </Field>
            <Field
              label={t`Scopes OIDC`}
              description={t`Separe os scopes por vírgula. O padrão é openid, email, profile.`}
            >
              <Textarea
                value={scopes}
                onChange={(event) => setScopes(event.target.value)}
                disabled={!canManage || createProviderMutation.isPending}
                className="font-mono"
                rows={2}
              />
            </Field>
            <div>
              <Button
                type="submit"
                loading={createProviderMutation.isPending}
                disabled={!canManage}
              >
                {t`Configurar SSO`}
              </Button>
            </div>
          </form>
        )}
      </SettingsSection>

      <ConfirmActionDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        destructive
        pending={deleteProviderMutation.isPending}
        title={t`Remover o provedor SSO?`}
        description={t`A configuração OIDC da organização é removida e novos logins por SSO são bloqueados na hora. Os membros continuam entrando com email e código ou passkey. Para voltar ao SSO, será preciso cadastrar o provedor e verificar o domínio de novo.`}
        confirmLabel={t`Remover provedor`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => {
          if (provider) deleteProviderMutation.mutate(provider.providerId)
        }}
      />
    </>
  )
}

function AuthenticationSkeleton() {
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-28 w-full max-w-2xl rounded-xl" />
        <SsoSkeleton />
      </div>
    </SettingsPage>
  )
}

function SsoSkeleton() {
  return (
    <div className="space-y-3 py-8" aria-busy="true">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-24 w-full max-w-2xl rounded-xl" />
      <Skeleton className="h-44 w-full max-w-2xl rounded-xl" />
    </div>
  )
}
