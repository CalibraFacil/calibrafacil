import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { authClientErrorMessage } from '@calibra-facil/auth/error-messages'
import { FingerPrintIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { Button } from '@calibra-facil/ui/button'
import { Badge } from '@calibra-facil/ui/badge'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldError, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { settingsFocusTarget } from '@/features/settings/focus'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
} from '@/features/settings/settings-page'

import {
  useAddPasskey,
  useDeletePasskey,
  useRenamePasskey,
  useUserPasskeys,
} from './queries'
import { defaultPasskeyName, parsePasskeyNameForm } from './forms'
import { passkeyProviderLabel } from './provider-labels'
import { isWebAuthnSupported } from './webauthn'
import { type UserPasskey } from './types'
import { formatInstant } from '@calibra-facil/shared/format'

function formatCreatedAt(value: string | null): string | null {
  const text = formatInstant(value, 'date-medium-natural', { empty: '' })
  return text || null
}

const messageOf = authClientErrorMessage

export function PasskeysSettingsPage() {
  const webAuthnSupported = isWebAuthnSupported()
  const passkeysQuery = useUserPasskeys()
  const addPasskey = useAddPasskey()
  const renamePasskey = useRenamePasskey()
  const deletePasskey = useDeletePasskey()

  const [renameTarget, setRenameTarget] = useState<UserPasskey | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<UserPasskey | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const passkeys = passkeysQuery.data ?? []

  async function handleAdd() {
    try {
      await addPasskey.mutateAsync(defaultPasskeyName(new Date()))
      toast.success('Passkey criada com sucesso.')
    } catch (error) {
      toast.error(messageOf(error, 'Não foi possível criar a passkey.'))
    }
  }

  function openRename(passkey: UserPasskey) {
    setRenameTarget(passkey)
    setRenameValue(passkey.name ?? '')
    setRenameError(null)
  }

  async function handleRenameSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!renameTarget) return

    const parsed = parsePasskeyNameForm({ name: renameValue })
    if (!parsed.success) {
      setRenameError(parsed.message)
      return
    }

    try {
      await renamePasskey.mutateAsync({
        id: renameTarget.id,
        name: parsed.data.name,
      })
      toast.success('Passkey renomeada.')
      setRenameTarget(null)
    } catch (error) {
      setRenameError(messageOf(error, 'Não foi possível renomear a passkey.'))
    }
  }

  async function handleDelete(id: string) {
    try {
      await deletePasskey.mutateAsync(id)
      setDeleteOpen(false)
      toast.success('Passkey removida.')
    } catch (error) {
      toast.error(messageOf(error, 'Não foi possível remover a passkey.'))
    }
  }

  return (
    <SettingsPage
      title="Passkeys"
      description="Entre sem senha usando Face ID, Touch ID, Windows Hello ou o gerenciador de senhas. As passkeys ficam no seu dispositivo ou no seu gerenciador, nunca nos nossos servidores."
      // The empty state carries its own call to action; one per screen.
      primaryAction={
        passkeys.length > 0 ? (
          <Button
            type="button"
            onClick={handleAdd}
            disabled={!webAuthnSupported}
            loading={addPasskey.isPending}
          >
            <HugeiconsIcon icon={PlusSignIcon} />
            Adicionar passkey
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {!webAuthnSupported ? (
          <Alert>
            <AlertTitle>Passkeys indisponíveis neste navegador</AlertTitle>
            <AlertDescription>
              Abra o CalibraFácil em um navegador atualizado e em uma conexão
              segura (HTTPS) para criar e usar passkeys.
            </AlertDescription>
          </Alert>
        ) : null}

        {passkeysQuery.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </div>
        ) : passkeysQuery.isError ? (
          <SettingsLoadError
            error={passkeysQuery.error}
            what="suas passkeys"
            onRetry={() => void passkeysQuery.refetch()}
            retrying={passkeysQuery.isFetching}
          />
        ) : passkeys.length === 0 ? (
          <SettingsEmpty
            icon={FingerPrintIcon}
            title="Nenhuma passkey ainda"
            description="Crie uma passkey para entrar mais rápido e com mais segurança, sem precisar de senha ou código por email."
            actions={
              <Button
                type="button"
                onClick={handleAdd}
                disabled={!webAuthnSupported}
                loading={addPasskey.isPending}
              >
                Criar passkey
              </Button>
            }
          />
        ) : (
          <RowList aria-label="Passkeys">
            {passkeys.map((passkey) => {
              const provider = passkeyProviderLabel(passkey.aaguid)
              const displayName = passkey.name?.trim() || provider
              const createdAt = formatCreatedAt(passkey.createdAt)
              return (
                <li
                  key={passkey.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
                      <HugeiconsIcon
                        icon={FingerPrintIcon}
                        className="size-5"
                      />
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-medium leading-none">
                        {displayName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="secondary">{provider}</Badge>
                        <Badge variant="outline">
                          {passkey.backedUp
                            ? 'Sincronizada'
                            : 'Neste dispositivo'}
                        </Badge>
                        {createdAt ? (
                          <span>Adicionada em {createdAt}</span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Renomear a passkey ${displayName}`}
                      onClick={() => openRename(passkey)}
                    >
                      Renomear
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive-foreground hover:text-destructive-foreground"
                      aria-label={`Remover a passkey ${displayName}`}
                      onClick={() => {
                        setDeleteTarget(passkey)
                        setDeleteOpen(true)
                      }}
                    >
                      Remover
                    </Button>
                  </div>
                </li>
              )
            })}
          </RowList>
        )}
      </div>

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null)
        }}
      >
        <DialogContent>
          <form onSubmit={handleRenameSubmit}>
            <DialogHeader>
              <DialogTitle>Renomear passkey</DialogTitle>
              <DialogDescription>
                Dê um nome que ajude a reconhecer este dispositivo ou
                gerenciador.
              </DialogDescription>
            </DialogHeader>
            <Field className="my-4">
              <FieldLabel htmlFor="passkey-name">Nome</FieldLabel>
              <Input
                id="passkey-name"
                value={renameValue}
                onChange={(event) => {
                  setRenameValue(event.target.value)
                  setRenameError(null)
                }}
                autoFocus
              />
              {renameError ? <FieldError>{renameError}</FieldError> : null}
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenameTarget(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={renamePasskey.isPending}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        destructive
        pending={deletePasskey.isPending}
        title="Remover esta passkey?"
        description={`Você não poderá mais entrar com “${
          deleteTarget
            ? deleteTarget.name?.trim() ||
              passkeyProviderLabel(deleteTarget.aaguid)
            : 'esta passkey'
        }”. Garanta que ainda tem outra forma de acesso antes de remover.`}
        confirmLabel="Remover passkey"
        finalFocus={settingsFocusTarget}
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget.id)
        }}
      />
    </SettingsPage>
  )
}
