import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { SsoVerificationRecord } from '@calibra-facil/client-runtime'
import {
  AlertCircleIcon,
  ArrowRight01Icon,
  Delete02Icon,
  FingerPrintIcon,
  Mail01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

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

const PAGE_TITLE = 'Autenticação'
const PAGE_DESCRIPTION =
  'Como você acessa a conta e como a organização usa login corporativo e chaves de API.'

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
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <div className="flex flex-col">
        <SettingsSection
          title="Métodos de acesso"
          description="Como você entra na sua conta."
        >
          <RowList aria-label="Métodos de acesso">
            <SettingsRow
              media={<RowIcon icon={Mail01Icon} />}
              title="Email e código"
              subtitle={user?.email ?? 'Email não disponível'}
              badges={
                <StatusBadge tone={user?.emailVerified ? 'ok' : 'warning'}>
                  {user?.emailVerified ? 'Verificado' : 'Não verificado'}
                </StatusBadge>
              }
            />
            <SettingsRow
              media={<RowIcon icon={FingerPrintIcon} />}
              title="Passkeys"
              subtitle="Entre sem senha com biometria ou o gerenciador de senhas."
              actions={
                <Button
                  variant="ghost"
                  size="sm"
                  render={<Link to="/dashboard/settings/passkeys" />}
                >
                  Gerenciar
                  <HugeiconsIcon icon={ArrowRight01Icon} />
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
            title="SSO corporativo"
            description="O login corporativo está disponível só para organizações do tipo laboratório."
          >
            <p className="text-muted-foreground text-sm">
              Esta organização não é um laboratório.
            </p>
          </SettingsSection>
        )}
      </div>
    </SettingsPage>
  )
}

function RowIcon({ icon }: { icon: typeof Mail01Icon }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
      <HugeiconsIcon icon={icon} aria-hidden className="size-4.5" />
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
      toast.success('API key criada')
      await queryClient.invalidateQueries({ queryKey: settingsKeys.apiKeys })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao criar API key',
      )
    },
  })

  const rotateMutation = useMutation({
    mutationFn: (id: string) =>
      calibraApi.apiKeys.rotate({ params: { id: id } }),
    onSuccess: async (data) => {
      setLatestSecret(data.secret)
      setKeyActionOpen(false)
      toast.success('API key rotacionada')
      await queryClient.invalidateQueries({ queryKey: settingsKeys.apiKeys })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao rotacionar API key',
      )
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      calibraApi.apiKeys.revoke({ params: { id: id } }),
    onSuccess: async () => {
      setKeyActionOpen(false)
      toast.success('API key revogada')
      await queryClient.invalidateQueries({ queryKey: settingsKeys.apiKeys })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao revogar API key',
      )
    },
  })

  const apiKeys = apiKeysQuery.data?.data ?? []
  const actionPending = rotateMutation.isPending || revokeMutation.isPending

  return (
    <SettingsSection
      title="API keys"
      description="Chaves para integrar sistemas externos à API pública do laboratório. A chave nasce com escopos de leitura para clientes, ativos, ordens e certificados."
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <p className="min-w-0 text-muted-foreground text-sm">
          A referência técnica interativa da API fica disponível a quem tem uma
          sessão válida no laboratório.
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
          Abrir referência
        </Button>
      </div>

      {latestSecret ? (
        <Alert variant="warning">
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden />
          <AlertTitle>Guarde esta chave agora</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              Este segredo é exibido só uma vez. Depois de fechar, não dá para
              vê-lo de novo.
            </p>
            <div className="flex items-start gap-2 rounded-lg border bg-background px-3 py-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xs leading-5 select-all">
                {latestSecret}
              </code>
              <CopyButton value={latestSecret} subject="a chave criada" />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLatestSecret(null)}
            >
              Já guardei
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
        <Field label="Nome da chave" className="flex-1">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: ERP principal"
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
          Criar API key
        </Button>
      </form>

      {apiKeysQuery.isPending ? (
        <Skeleton className="h-20 w-full rounded-xl" />
      ) : apiKeysQuery.error && !apiKeysQuery.data ? (
        <SettingsLoadError
          error={apiKeysQuery.error}
          what="as API keys"
          onRetry={() => void apiKeysQuery.refetch()}
          retrying={apiKeysQuery.isRefetching}
        />
      ) : apiKeys.length === 0 ? (
        <SettingsEmpty
          title="Nenhuma API key"
          description="As chaves que você criar aparecem aqui, com o último uso e a validade."
        />
      ) : (
        <RowList aria-label="API keys">
          {apiKeys.map((key) => (
            <SettingsRow
              key={key.id}
              title={key.name}
              badges={
                key.revokedAt ? (
                  <StatusBadge tone="neutral">Revogada</StatusBadge>
                ) : (
                  <StatusBadge tone="ok">Ativa</StatusBadge>
                )
              }
              subtitle={
                <span className="flex flex-col gap-0.5">
                  <span className="font-mono">{key.keyPrefix}…</span>
                  <span>Escopos: {key.scopes.join(', ')}</span>
                  <span>
                    Último uso:{' '}
                    {key.lastUsedAt
                      ? formatInstant(key.lastUsedAt, 'date-time')
                      : 'nunca utilizada'}
                    {' · '}
                    {key.expiresAt
                      ? `válida até ${formatInstant(key.expiresAt, 'date')}`
                      : 'sem validade (chave antiga: rotacione para definir uma)'}
                  </span>
                  {key.allowedIps && key.allowedIps.length > 0 ? (
                    <span>Aceita apenas: {key.allowedIps.join(', ')}</span>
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
                      Rotacionar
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
                      Revogar
                    </Button>
                  </>
                )
              }
            />
          ))}
        </RowList>
      )}

      <ConfirmActionDialog
        open={keyActionOpen}
        onOpenChange={setKeyActionOpen}
        destructive
        pending={actionPending}
        title={
          keyAction?.kind === 'rotate'
            ? `Rotacionar “${keyAction.name}”?`
            : `Revogar “${keyAction?.name ?? ''}”?`
        }
        description={
          keyAction?.kind === 'rotate'
            ? 'A chave atual para de funcionar na hora e uma nova é gerada, exibida uma única vez. Atualize o sistema que a usa antes de fechar.'
            : 'A chave para de funcionar na hora e não pode ser reativada. Os sistemas que a usam perdem o acesso à API.'
        }
        confirmLabel={
          keyAction?.kind === 'rotate' ? 'Rotacionar chave' : 'Revogar chave'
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
      toast.success('Provedor SSO registrado')
      await queryClient.invalidateQueries({
        queryKey: settingsKeys.ssoSettings(activeOrganizationKey),
      })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Falha ao registrar provedor SSO',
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
      toast.success('Novo token DNS gerado')
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao gerar token DNS',
      )
    },
  })

  const verifyDomainMutation = useMutation({
    mutationFn: (targetProviderId: string) =>
      calibraApi.sso.verifyDomain({ params: { providerId: targetProviderId } }),
    onSuccess: async () => {
      setVerificationRecord(null)
      toast.success('Domínio verificado com sucesso')
      await queryClient.invalidateQueries({
        queryKey: settingsKeys.ssoSettings(activeOrganizationKey),
      })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao verificar domínio',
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
      toast.success('Provedor SSO removido')
      await queryClient.invalidateQueries({
        queryKey: settingsKeys.ssoSettings(activeOrganizationKey),
      })
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Falha ao remover provedor SSO',
      )
    },
  })

  if (!activeOrganizationKey) {
    return (
      <SettingsSection
        title="SSO corporativo"
        description="Login corporativo via OIDC para o laboratório."
      >
        <p className="text-muted-foreground text-sm">
          Selecione uma organização para configurar a autenticação corporativa.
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
        title="SSO corporativo"
        description="Login corporativo via OIDC para o laboratório."
      >
        <SettingsLoadError
          error={ssoQuery.error}
          what="a configuração do SSO"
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
        title="SSO corporativo"
        description="Login corporativo via OIDC para o laboratório. Só o proprietário da organização cadastra, verifica ou remove o provedor."
      >
        <div className="flex flex-wrap items-center gap-2">
          {provider ? (
            <StatusBadge tone={verified ? 'ok' : 'warning'}>
              {verified ? 'Domínio verificado' : 'Domínio pendente'}
            </StatusBadge>
          ) : (
            <StatusBadge tone="neutral">Não configurado</StatusBadge>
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
              Você pode consultar o estado do SSO, mas só o proprietário da
              organização cadastra, verifica ou remove o provedor.
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <p className="font-medium text-sm">URL de callback</p>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/32 px-3 py-2">
            <span className="min-w-0 flex-1 break-all font-mono text-xs leading-5">
              {provider?.redirectURI ??
                'Aparece depois de cadastrar o provedor'}
            </span>
            {provider?.redirectURI ? (
              <CopyButton
                value={provider.redirectURI}
                subject="a URL de callback"
              />
            ) : null}
          </div>
          <p className="text-muted-foreground text-xs">
            Cadastre esta URL no provedor OIDC como redirect/callback URI.
          </p>
        </div>

        {provider ? (
          <>
            <DetailsList>
              <DetailsItem label="Provider ID" mono>
                {provider.providerId}
              </DetailsItem>
              <DetailsItem label="Issuer" mono>
                <span className="break-all">{provider.issuer}</span>
              </DetailsItem>
              <DetailsItem label="Client ID" mono>
                {provider.oidcConfig?.clientIdLastFour
                  ? `••••${provider.oidcConfig.clientIdLastFour}`
                  : null}
              </DetailsItem>
              <DetailsItem label="Discovery endpoint" mono>
                <span className="break-all">
                  {provider.oidcConfig?.discoveryEndpoint ?? 'Não disponível'}
                </span>
              </DetailsItem>
              <DetailsItem label="Scopes" mono>
                {(provider.oidcConfig?.scopes ?? []).join(', ') ||
                  'openid, email, profile'}
              </DetailsItem>
              <DetailsItem label="Autenticação do token" mono>
                {provider.oidcConfig?.tokenEndpointAuthentication ??
                  'client_secret_basic'}
              </DetailsItem>
            </DetailsList>

            {!verified ? (
              <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
                <SetupSteps
                  aria-label="Verificação do domínio"
                  steps={[
                    {
                      id: 'registered',
                      title: 'Provedor cadastrado',
                      state: 'done',
                    },
                    {
                      id: 'txt',
                      title: 'Publique o registro TXT no DNS do domínio',
                      description: verificationRecord
                        ? 'Prove que o domínio é do laboratório com o registro abaixo.'
                        : 'Gere um token DNS para ver o registro a publicar.',
                      state: 'current',
                    },
                    {
                      id: 'verify',
                      title: 'Verifique o domínio',
                      description:
                        'Depois de publicar, confirmamos o registro. Até lá, o login por SSO fica indisponível.',
                      state: 'todo',
                    },
                  ]}
                />
                {verificationRecord ? (
                  <DnsRecordList
                    aria-label="Registro DNS de verificação do SSO"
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
                    Verificar domínio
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
                    <HugeiconsIcon icon={RefreshIcon} />
                    {verificationRecord
                      ? 'Reemitir token DNS'
                      : 'Gerar token DNS'}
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
                <HugeiconsIcon icon={Delete02Icon} />
                Remover provedor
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
              <Field label="Provider ID">
                <Input
                  value={providerId}
                  onChange={(event) => setProviderId(event.target.value)}
                  placeholder="laboratorio-oidc"
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
              <Field
                label="Domínio corporativo"
                description="Pode ser um domínio simples; o sistema normaliza para HTTPS."
              >
                <Input
                  value={domain}
                  onChange={(event) => setDomain(event.target.value)}
                  placeholder="laboratorio.com.br"
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
            </SettingsFormRow>
            <SettingsFormRow>
              <Field label="Issuer OIDC">
                <Input
                  value={issuer}
                  onChange={(event) => setIssuer(event.target.value)}
                  placeholder="https://idp.empresa.com/realms/lab"
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
              <Field label="Client ID">
                <Input
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  className="font-mono"
                  disabled={!canManage || createProviderMutation.isPending}
                  required
                />
              </Field>
            </SettingsFormRow>
            <Field label="Client secret">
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
              label="Scopes OIDC"
              description="Separe os scopes por vírgula. O padrão é openid, email, profile."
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
                Configurar SSO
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
        title="Remover o provedor SSO?"
        description="A configuração OIDC da organização é removida e novos logins por SSO são bloqueados na hora. Os membros continuam entrando com email e código ou passkey. Para voltar ao SSO, será preciso cadastrar o provedor e verificar o domínio de novo."
        confirmLabel="Remover provedor"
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
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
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
