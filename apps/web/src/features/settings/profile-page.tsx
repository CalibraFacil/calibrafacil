import { useRef, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMutation } from '@tanstack/react-query'
import { CloudUploadIcon, Trash2Icon, UserIcon } from 'lucide-react'

import { useSettings } from '@/contexts/settings-context'
import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import {
  NoUnsavedChangesGate,
  type UnsavedChangesGate,
} from '@/lib/unsaved-changes-gate'
import { formValuesEqual } from '@/shared/forms/form-equality'
import { Field } from '@calibra-facil/ui/field'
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
  SettingsSection,
  SettingsEmpty,
} from './settings-page'

const PAGE_TITLE = 'Perfil'
const PAGE_DESCRIPTION = 'Como você aparece para a equipe e para os clientes.'

export function ProfileSettingsPage({
  UnsavedChangesGate = NoUnsavedChangesGate,
}: {
  /** Router-owned guard for the unsaved name (injected by the route). */
  UnsavedChangesGate?: UnsavedChangesGate
} = {}) {
  const { user, isLoading, isUpdating, updateProfile, clearError } =
    useSettings()

  if (isLoading) {
    return <ProfileSkeleton />
  }

  if (!user) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <SettingsEmpty
          icon={UserIcon}
          title="Usuário não encontrado"
          description="Entre novamente para carregar o seu perfil."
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
  // Where focus goes once "Remover" (disabled: no photo left) has done its job.
  const uploadButtonRef = useRef<HTMLButtonElement>(null)

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      calibraApi.profileMedia.uploadAvatar(file, { fileName: file.name }),
    onSuccess: async (data) => {
      await updateProfile({ image: data.imageUrl })
      setPreviewUrl(null)
      toast.success('Avatar atualizado')
    },
    onError: (error) => {
      setPreviewUrl(null)
      toast.error(
        error instanceof Error ? error.message : 'Falha ao enviar avatar',
      )
    },
  })

  const deleteAvatarMutation = useMutation({
    mutationFn: () => calibraApi.profileMedia.deleteAvatar(),
    onSuccess: async () => {
      await updateProfile({ image: '' })
      setPreviewUrl(null)
      setConfirmRemove(false)
      toast.success('Avatar removido')
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao remover avatar',
      )
    },
  })

  const busy =
    isUpdating || uploadMutation.isPending || deleteAvatarMutation.isPending
  const dirty = !formValuesEqual(name, savedName)
  const [savedAt, markSaved] = useSavedAt()

  const handleAvatarSelect = (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Use PNG, JPG ou WebP')
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error('Arquivo muito grande. Máximo 2MB.')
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
      setFormError('Nome é obrigatório')
      return
    }

    try {
      await updateProfile({ name: name.trim() })
      markSaved()
      toast.success('Perfil atualizado com sucesso!')
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Falha ao atualizar perfil'
      toast.error(message)
    }
  }

  const hasAvatar = Boolean(user.image || previewUrl)

  return (
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <form onSubmit={handleSubmit} className="flex flex-col">
        <SettingsSection
          id="foto"
          title="Foto"
          description="Aparece na navegação do laboratório e do portal. PNG, JPG ou WebP, até 2 MB."
        >
          <div className="flex flex-wrap items-center gap-4">
            <Avatar className="size-16">
              <AvatarImage
                src={previewUrl || user.image || ''}
                alt={user.name ?? ''}
              />
              <AvatarFallback className="text-lg">
                {getInitials(user.name ?? 'U')}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-label="Arquivo do avatar"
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
                loading={uploadMutation.isPending}
                {...keepFocusWhenDisabled(busy, uploadMutation.isPending)}
                onClick={() => fileInputRef.current?.click()}
              >
                <CloudUploadIcon />
                {user.image ? 'Trocar foto' : 'Enviar foto'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy || !hasAvatar}
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2Icon />
                Remover
              </Button>
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          id="identificacao"
          title="Identificação"
          description="O nome aparece em calibrações, revisões e assinaturas."
        >
          <Field label="Nome" error={formError}>
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setFormError(null)
              }}
              // Not `disabled`: that would drop focus from the field while
              // the name saves.
              readOnly={busy}
              aria-busy={busy || undefined}
              autoComplete="name"
              placeholder="Seu nome completo"
            />
          </Field>
          <Field
            label="Email"
            description="O email é a sua identidade de acesso e não pode ser alterado aqui. Fale com o suporte para trocá-lo."
          >
            <Input value={user.email} disabled readOnly />
          </Field>
        </SettingsSection>

        <SettingsFormActions
          dirty={dirty}
          pending={isUpdating}
          submitDisabled={busy}
          submitLabel="Salvar alterações"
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
        what="do seu perfil"
      />

      <ConfirmActionDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Remover a foto do perfil?"
        description="O arquivo é apagado do armazenamento e você volta a aparecer com as iniciais na navegação. Você pode enviar outra foto depois."
        confirmLabel="Remover foto"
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
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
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
