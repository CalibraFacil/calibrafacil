import { i18n } from '@lingui/core'
import { useRef, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMutation } from '@tanstack/react-query'
import { CloudUploadIcon, Trash2Icon, UserIcon } from 'lucide-react'
import { msg, t } from '@lingui/core/macro'

import { useSettings } from '@/contexts/settings-context'
import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import {
  NoUnsavedChangesGate,
  type UnsavedChangesGate,
} from '@/lib/unsaved-changes-gate'
import { formValuesEqual } from '@/shared/forms/form-equality'
import {
  SettingRow,
  SettingValue,
  SettingsCard,
} from '@calibra-facil/ui/setting-rows'
import { Input } from '@calibra-facil/ui/input'
import { Button } from '@calibra-facil/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@calibra-facil/ui/avatar'
import { Skeleton } from '@calibra-facil/ui/skeleton'

import { SettingsLeaveGuard } from './leave-guard'
import {
  keepFocusWhenDisabled,
  SettingsFormActions,
  useSavedAt,
  SettingsPage,
  SettingsEmpty,
} from './settings-page'

const PAGE_TITLE = msg`Perfil`
const PAGE_DESCRIPTION = msg`Como você aparece para a equipe e para os clientes.`

export function ProfileSettingsPage({
  UnsavedChangesGate = NoUnsavedChangesGate,
}: {
  UnsavedChangesGate?: UnsavedChangesGate
} = {}) {
  const { user, isLoading, isUpdating, updateProfile, clearError } =
    useSettings()

  if (isLoading) {
    return <ProfileSkeleton />
  }

  if (!user) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <SettingsEmpty
          icon={UserIcon}
          title={t`Usuário não encontrado`}
          description={t`Entre novamente para carregar o seu perfil.`}
        />
      </SettingsPage>
    )
  }

  return (
    <ProfileSettingsForm
      key={user.id}
      user={user}
      isUpdating={isUpdating}
      updateProfile={updateProfile}
      clearError={clearError}
      UnsavedChangesGate={UnsavedChangesGate}
    />
  )
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

function ProfileSettingsForm({
  user,
  isUpdating,
  updateProfile,
  clearError,
  UnsavedChangesGate,
}: {
  UnsavedChangesGate: UnsavedChangesGate
  user: NonNullable<ReturnType<typeof useSettings>['user']>
  isUpdating: boolean
  updateProfile: ReturnType<typeof useSettings>['updateProfile']
  clearError: ReturnType<typeof useSettings>['clearError']
}) {
  const savedName = user.name ?? ''
  const [name, setName] = useState(savedName)
  const [formError, setFormError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadButtonRef = useRef<HTMLButtonElement>(null)

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      calibraApi.profileMedia.uploadAvatar(file, { fileName: file.name }),
    onSuccess: async (data) => {
      await updateProfile({ image: data.imageUrl })
      setPreviewUrl(null)
      toast.success(t`Foto do perfil atualizada`)
    },
    onError: (error) => {
      setPreviewUrl(null)
      toast.error(
        error instanceof Error ? error.message : t`Falha ao enviar avatar`,
      )
    },
  })

  const deleteAvatarMutation = useMutation({
    mutationFn: () => calibraApi.profileMedia.deleteAvatar(),
    onSuccess: async () => {
      await updateProfile({ image: '' })
      setPreviewUrl(null)
      setConfirmRemove(false)
      toast.success(t`Foto do perfil removida`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao remover avatar`,
      )
    },
  })

  const busy =
    isUpdating || uploadMutation.isPending || deleteAvatarMutation.isPending
  const dirty = !formValuesEqual(name, savedName)
  const [savedAt, markSaved] = useSavedAt()

  const handleAvatarSelect = (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error(t`Use PNG, JPG ou WebP`)
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error(t`Arquivo muito grande. Máximo 2MB.`)
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      const result = event.target?.result
      setPreviewUrl(typeof result === 'string' ? result : null)
    }
    reader.readAsDataURL(file)
    uploadMutation.mutate(file)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    clearError()

    if (!name.trim()) {
      setFormError(t`Nome é obrigatório`)
      return
    }

    try {
      await updateProfile({ name: name.trim() })
      markSaved()
      toast.success(t`Nome atualizado`)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t`Falha ao atualizar perfil`
      toast.error(message)
    }
  }

  const hasAvatar = Boolean(user.image || previewUrl)

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <form onSubmit={handleSubmit} className="flex flex-col">
        <div className="py-4">
          <SettingsCard>
            <SettingRow
              id="foto"
              label={t`Foto`}
              help={t`Aparece na navegação do laboratório e do portal. PNG, JPG ou WebP, até 2 MB.`}
              control={
                <>
                  <Avatar className="size-10">
                    <AvatarImage
                      src={previewUrl || user.image || ''}
                      alt={user.name ?? ''}
                    />
                    <AvatarFallback>
                      {getInitials(user.name ?? 'U')}
                    </AvatarFallback>
                  </Avatar>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    aria-label={t`Arquivo do avatar`}
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) {
                        handleAvatarSelect(file)
                      }
                      event.currentTarget.value = ''
                    }}
                  />
                  <Button
                    ref={uploadButtonRef}
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={uploadMutation.isPending}
                    {...keepFocusWhenDisabled(busy, uploadMutation.isPending)}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <CloudUploadIcon />
                    {user.image ? t`Trocar foto` : t`Enviar foto`}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy || !hasAvatar}
                    onClick={() => setConfirmRemove(true)}
                  >
                    <Trash2Icon />
                    {t`Remover`}
                  </Button>
                </>
              }
            />
            <SettingRow
              id="identificacao"
              htmlFor="profile-name"
              label={t`Nome`}
              help={
                formError ? (
                  <span role="alert" className="text-destructive-foreground">
                    {formError}
                  </span>
                ) : (
                  t`Como você assina calibrações e revisões.`
                )
              }
              control={
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    setFormError(null)
                  }}
                  readOnly={busy}
                  aria-busy={busy || undefined}
                  aria-invalid={formError ? true : undefined}
                  autoComplete="name"
                  placeholder={t`Seu nome completo`}
                  className="@md/settings:w-72"
                />
              }
            />
            <SettingRow
              label={t`Email`}
              help={t`Sua identidade de acesso. Para usar outro endereço, o administrador do laboratório precisa convidá-lo.`}
              control={<SettingValue>{user.email}</SettingValue>}
            />
          </SettingsCard>
        </div>

        <SettingsFormActions
          dirty={dirty}
          pending={isUpdating}
          submitDisabled={busy}
          submitLabel={t`Salvar alterações`}
          savedAt={savedAt}
          onDiscard={() => {
            setName(savedName)
            setFormError(null)
          }}
        />
      </form>

      <SettingsLeaveGuard
        Gate={UnsavedChangesGate}
        dirty={dirty}
        what={t({
          message: 'do seu perfil',
          comment:
            'Completes "As alterações ___ ainda não foram salvas" (unsaved changes)',
        })}
      />

      <ConfirmActionDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={t`Remover a foto do perfil?`}
        description={t`O arquivo é apagado do armazenamento e você volta a aparecer com as iniciais na navegação. Você pode enviar outra foto depois.`}
        confirmLabel={t`Remover foto`}
        finalFocus={uploadButtonRef}
        destructive
        pending={deleteAvatarMutation.isPending}
        onConfirm={() => deleteAvatarMutation.mutate()}
      />
    </SettingsPage>
  )
}

function ProfileSkeleton() {
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <div className="flex flex-col gap-8" aria-busy="true">
        <div className="flex items-center gap-4">
          <Skeleton className="size-16 rounded-full" />
          <Skeleton className="h-9 w-32" />
        </div>
        <Skeleton className="h-9 w-full max-w-2xl" />
        <Skeleton className="h-9 w-full max-w-2xl" />
      </div>
    </SettingsPage>
  )
}
