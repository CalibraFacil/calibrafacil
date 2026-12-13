import { t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { CheckIcon, CopyIcon } from 'lucide-react'

import { getPortalBaseUrl } from '@/app/config/runtime'
import {
  CustomerCreateForm,
  type CreatedCustomer,
  getCustomerInvitationId,
} from '@/features/customers/components/customer-create-form'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Input } from '@calibra-facil/ui/input'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'

export function NewClientPage() {
  const navigate = useNavigate()

  const [showInviteDialog, setShowInviteDialog] = useState(false)
  const [invitationId, setInvitationId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const getInviteUrl = () => {
    if (!invitationId) return ''
    return `${getPortalBaseUrl()}/accept-invite?token=${invitationId}`
  }

  const handleCopyLink = async () => {
    const url = getInviteUrl()
    await navigator.clipboard.writeText(url)
    setCopied(true)
    toast.success(t`Link copiado!`)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleCloseDialog = () => {
    setShowInviteDialog(false)
    navigate({ to: '/dashboard/clients' })
  }

  const handleSaved = (customer: CreatedCustomer) => {
    const newInvitationId = getCustomerInvitationId(customer)
    if (newInvitationId) {
      setInvitationId(newInvitationId)
      setShowInviteDialog(true)
    } else {
      toast.success(t`Cliente criado com sucesso!`)
      navigate({ to: '/dashboard/clients' })
    }
  }

  return (
    <PageContainer>
      <PageHeader
        back={{ label: t`Clientes`, render: <Link to="/dashboard/clients" /> }}
        title={t`Novo cliente`}
        description={t`Cadastre os dados do cliente. Quando um e-mail é informado, o convite para o portal é enviado automaticamente.`}
      />

      <CustomerCreateForm
        onSaved={handleSaved}
        onCancel={() => navigate({ to: '/dashboard/clients' })}
      />

      {/* Invitation Link Dialog */}
      <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t`Cliente criado com sucesso`}</DialogTitle>
            <DialogDescription>
              {t`Um link de convite foi gerado para o cliente acessar o portal. Copie e envie para o cliente.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Field>
              <FieldLabel htmlFor="invite-link">{t`Link de convite`}</FieldLabel>
              <div className="flex min-w-0 gap-2">
                <Input
                  id="invite-link"
                  name="inviteLink"
                  value={getInviteUrl()}
                  readOnly
                  className="font-mono text-xs"
                  aria-describedby="invite-link-description"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleCopyLink}
                  aria-label={t`Copiar link de convite`}
                >
                  {copied ? (
                    <CheckIcon className="size-4" aria-hidden="true" />
                  ) : (
                    <CopyIcon className="size-4" aria-hidden="true" />
                  )}
                </Button>
              </div>
              <FieldDescription id="invite-link-description" aria-live="polite">
                {copied
                  ? t`Link copiado.`
                  : t`Este link permite que o cliente crie uma conta e acesse o portal.`}
              </FieldDescription>
            </Field>
          </div>

          <DialogFooter>
            <Button onClick={handleCloseDialog}>{t`Concluir`}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
