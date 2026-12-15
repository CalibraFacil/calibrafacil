import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  KeyRoundIcon,
  ListChecksIcon,
  SignatureIcon,
  StampIcon,
  TimerIcon,
  UserCheckIcon,
  type LucideIcon,
} from 'lucide-react'
import type { SigningProfileState } from '@calibra-facil/client-runtime'
import type { SigningProfile } from '@calibra-facil/shared/signing-profile'
import { formatInstant } from '@calibra-facil/shared/format'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Input } from '@calibra-facil/ui/input'
import { Field } from '@calibra-facil/ui/field'
import { DigitalSignatureIcon } from '@calibra-facil/ui/metrology-icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'

import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { settingsKeys } from '@/features/settings/keys'
import {
  needsTimestampAuthority,
  signingProfileCopy,
  trustListName,
  usesCertificate,
} from '@/features/settings/signing-profile'
import { parseTimestampAuthorityUrl } from '@/features/settings/signing-profile-form'

import { RowList, SettingsRow, SettingsSection } from './settings-page'

const PROFILE_ICONS: Record<
  SigningProfile,
  LucideIcon | typeof DigitalSignatureIcon
> = {
  icp_brasil: DigitalSignatureIcon,
  eu_seal_qualified_certificate: StampIcon,
  pades_advanced: KeyRoundIcon,
  named_release: UserCheckIcon,
  esign_simple: SignatureIcon,
}

function RowIcon({
  icon: Icon,
}: {
  icon: LucideIcon | typeof DigitalSignatureIcon
}) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
      <Icon aria-hidden className="size-5" />
    </span>
  )
}

function trustListSubtitle(
  entry: SigningProfileState['trustLists'][number],
  ukLab: boolean,
): string {
  const listNumber = entry.sequenceNumber ?? '—'
  const listDate = formatInstant(entry.builtAt, 'date')
  if (entry.list === 'uk') {
    return t`O emissor do selo é conferido na lista de confiança do Reino Unido nº ${listNumber}, copiada em ${listDate}.`
  }
  return ukLab
    ? t`O Reino Unido reconhece os prestadores qualificados da UE: o emissor também é conferido na lista europeia de listas de confiança nº ${listNumber}, copiada em ${listDate}.`
    : t`O emissor do selo é conferido na lista europeia de listas de confiança nº ${listNumber}, copiada em ${listDate}.`
}

export function SigningProfileSection({
  state,
}: {
  state: SigningProfileState
}) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState<SigningProfile | null>(null)
  const [tsaDraft, setTsaDraft] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (body: {
      profile: SigningProfile | null
      tsaUrl: string | null
    }) => calibraApi.signingCertificates.setProfile({ body }),
    onSuccess: async (_result, body) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: settingsKeys.signingProfile,
        }),
        queryClient.invalidateQueries({
          queryKey: settingsKeys.signingCertificatesAllUnits,
        }),
      ])
      setConfirming(null)
      setTsaDraft(null)
      toast.success(
        body.profile !== state.stored
          ? t`Perfil de assinatura atualizado`
          : t`Autoridade de carimbo do tempo atualizada`,
      )
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const current = state.current
  const confirmingCopy = confirming ? signingProfileCopy(confirming) : null
  const confirmingName = confirmingCopy?.name ?? ''
  const tsa = tsaDraft === null ? null : parseTimestampAuthorityUrl(tsaDraft)
  const ukLab = state.trustLists.some((entry) => entry.list === 'uk')

  return (
    <SettingsSection
      id="perfil-de-assinatura"
      title={t`Perfil de assinatura`}
      description={t`Como os certificados de calibração deste laboratório são assinados. Vale para todas as unidades; certificados já emitidos não mudam.`}
    >
      <RowList aria-label={t`Perfis de assinatura disponíveis`}>
        {state.allowed.map((profile) => {
          const copy = signingProfileCopy(profile)
          const inUse = profile === current
          return (
            <SettingsRow
              key={profile}
              data-testid={`signing-profile-${profile}`}
              media={<RowIcon icon={PROFILE_ICONS[profile]} />}
              title={copy.name}
              badges={
                <>
                  {inUse ? (
                    <StatusBadge tone="ok">{t`Em uso`}</StatusBadge>
                  ) : null}
                  {profile === state.countryDefault ? (
                    <Badge variant="outline">{t`Padrão do país`}</Badge>
                  ) : null}
                </>
              }
              subtitle={<span className="text-pretty">{copy.summary}</span>}
              actions={
                inUse ? null : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirming(profile)}
                  >
                    {t`Usar este perfil`}
                  </Button>
                )
              }
            />
          )
        })}
        {needsTimestampAuthority(current) ? (
          <SettingsRow
            data-testid="signing-tsa"
            media={<RowIcon icon={TimerIcon} />}
            title={t`Autoridade de carimbo do tempo`}
            badges={
              !state.tsaUrl && !state.serverTsaConfigured ? (
                <StatusBadge tone="critical">{t`Não configurada`}</StatusBadge>
              ) : null
            }
            subtitle={
              <span className="break-all">
                {state.tsaUrl
                  ? state.tsaUrl
                  : state.serverTsaConfigured
                    ? t`A autoridade configurada no servidor`
                    : t`Sem autoridade de carimbo do tempo, a emissão falha neste perfil.`}
              </span>
            }
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTsaDraft(state.tsaUrl ?? '')}
              >
                {t`Alterar`}
              </Button>
            }
          />
        ) : null}
        {current === 'eu_seal_qualified_certificate'
          ? state.trustLists.map((entry) => (
              <SettingsRow
                key={entry.list}
                data-testid={`signing-${entry.list}-trust-list`}
                media={<RowIcon icon={ListChecksIcon} />}
                title={trustListName(entry.list)}
                subtitle={trustListSubtitle(entry, ukLab)}
              />
            ))
          : null}
      </RowList>

      <ConfirmActionDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setConfirming(null)
        }}
        pending={mutation.isPending}
        title={t`Usar “${confirmingName}”?`}
        description={
          <>
            {t`Os certificados aprovados a partir de agora seguem este perfil. Os certificados já emitidos não mudam.`}
            {confirming && usesCertificate(confirming)
              ? ` ${t`Cada unidade precisa de um certificado válido para este perfil antes de emitir.`}`
              : ''}
          </>
        }
        confirmLabel={t`Usar este perfil`}
        onConfirm={() => {
          if (confirming) {
            mutation.mutate({ profile: confirming, tsaUrl: state.tsaUrl })
          }
        }}
      />

      <Dialog
        open={tsaDraft !== null}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setTsaDraft(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (tsa?.ok) {
                mutation.mutate({ profile: state.stored, tsaUrl: tsa.url })
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>{t`Autoridade de carimbo do tempo`}</DialogTitle>
              <DialogDescription>
                {t`O endereço RFC 3161 que carimba cada assinatura. Em branco, o laboratório usa a autoridade configurada no servidor, se houver.`}
              </DialogDescription>
            </DialogHeader>
            <Field
              label={t`Endereço (URL)`}
              error={tsa && !tsa.ok ? tsa.error : undefined}
            >
              <Input
                type="url"
                inputMode="url"
                value={tsaDraft ?? ''}
                onChange={(event) => setTsaDraft(event.target.value)}
                disabled={mutation.isPending}
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={mutation.isPending}
                onClick={() => setTsaDraft(null)}
              >
                {t`Cancelar`}
              </Button>
              <Button
                type="submit"
                loading={mutation.isPending}
                disabled={!tsa?.ok}
              >
                {t`Salvar`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  )
}
