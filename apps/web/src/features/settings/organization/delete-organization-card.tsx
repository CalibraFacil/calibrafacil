import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Delete02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { signOut } from '@calibra-facil/auth/client'
import { calibraApi } from '@/utils/api'
import { parseSoftDeleteOrganizationForm } from '@/features/settings/organization/delete-organization-form'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@calibra-facil/ui/alert-dialog'
import { Button } from '@calibra-facil/ui/button'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { SOFT_DELETE_REASON_MIN_LENGTH } from '@calibra-facil/schemas'
import { Input } from '@calibra-facil/ui/input'
import { Textarea } from '@calibra-facil/ui/textarea'

import { DangerRow } from '../danger-row'

/**
 * Danger zone of the organization settings. Records retention:
 * "excluir" is a soft delete. The laboratory's regulated records are kept for
 * the retention period (10 years by default, never below 5), the laboratory is
 * locked and its API keys are revoked. Owner only (the API enforces it too).
 */
export function DeleteOrganizationCard({
  organizationName,
}: {
  organizationName: string
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [confirmName, setConfirmName] = useState('')
  const [reason, setReason] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)

  const parsed = parseSoftDeleteOrganizationForm({
    organizationName,
    confirmName,
    reason,
  })

  const handleOpenChange = (next: boolean) => {
    if (isDeleting) return
    if (!next) {
      setConfirmName('')
      setReason('')
    }
    setOpen(next)
  }

  const handleDelete = async () => {
    if (!parsed.ok) {
      toast.error(parsed.error)
      return
    }

    setIsDeleting(true)
    try {
      await calibraApi.organizationLifecycle.softDelete({ body: parsed.value })
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Falha ao excluir a organização',
      )
      setIsDeleting(false)
      return
    }

    toast.success('Organização excluída. Os registros foram mantidos.')
    // The laboratory is locked from now on: end this session and leave.
    await signOut().catch(() => undefined)
    // Nothing cached may outlive the organization it belonged to.
    queryClient.clear()
    window.location.replace('/sign-in')
  }

  return (
    <DangerRow
      title="Excluir organização"
      description="A organização é bloqueada e deixa de aparecer para os membros. Só o proprietário pode excluir. Os registros regulados continuam guardados durante o período de retenção."
      action={
        <AlertDialog open={open} onOpenChange={handleOpenChange}>
          <AlertDialogTrigger
            render={
              <Button variant="destructive-outline">
                <HugeiconsIcon icon={Delete02Icon} />
                Excluir organização
              </Button>
            }
          />
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir {organizationName}?</AlertDialogTitle>
              <AlertDialogDescription>
                Os registros regulados são mantidos durante o período de
                retenção (10 anos por padrão, nunca menos de 5) e só podem ser
                removidos depois dele. A organização será bloqueada e esta
                sessão será encerrada.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {/* Every line below is what `softDeleteLabOrganization`
                (apps/api/src/domains/org/records-retention.ts) and
                docs/architecture/records-retention.md say happens:
                - "Ninguém consegue entrar": the organization is SUSPENDED, so
                  `requireOrganization` (middleware/permission.ts) answers 403
                  to every member, and the sign-in lookups skip it.
                - "chaves de API revogadas": the same transaction revokes every
                  active key and writes the audit rows.
                - kept: the evidence foreign keys are RESTRICT and the purge job
                  only runs when an operator enables it; the public verification page ignores the
                  organization's lifecycle.
                Not claimed: the client portal. It checks the CLIENT
                organization, which this does not touch. */}
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-destructive/32 bg-destructive/4 p-3">
                <p className="font-medium">O que muda agora</p>
                <ul className="mt-1.5 list-disc space-y-1 ps-4 text-muted-foreground">
                  <li>Ninguém da equipe consegue entrar</li>
                  <li>As chaves de API são revogadas</li>
                </ul>
              </div>
              <div className="rounded-lg border bg-muted/32 p-3">
                <p className="font-medium">O que é mantido</p>
                <ul className="mt-1.5 list-disc space-y-1 ps-4 text-muted-foreground">
                  <li>Calibrações, certificados e trilhas de auditoria</li>
                  <li>
                    Certificados emitidos continuam verificáveis na página
                    pública de verificação
                  </li>
                </ul>
              </div>
            </div>
            <FieldGroup className="py-2">
              <Field>
                <FieldLabel htmlFor="delete-reason">
                  Motivo da exclusão
                </FieldLabel>
                <Textarea
                  id="delete-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Ex.: encerramento das atividades do laboratório"
                  disabled={isDeleting}
                  aria-describedby="delete-reason-hint"
                />
                <FieldDescription id="delete-reason-hint">
                  Mínimo de {SOFT_DELETE_REASON_MIN_LENGTH} caracteres.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="delete-confirm-name">
                  Digite <strong>{organizationName}</strong> para confirmar
                </FieldLabel>
                <Input
                  id="delete-confirm-name"
                  value={confirmName}
                  onChange={(event) => setConfirmName(event.target.value)}
                  placeholder={organizationName}
                  disabled={isDeleting}
                />
              </Field>
            </FieldGroup>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>
                Cancelar
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                disabled={isDeleting || !parsed.ok}
                variant="destructive"
              >
                {isDeleting ? 'Excluindo...' : 'Excluir e bloquear'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      }
    />
  )
}
