import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldAlertIcon, Trash2Icon, UsersIcon } from 'lucide-react'
import type { CustomerContact } from '@calibra-facil/contracts'
import {
  MARKETING_CONSENT_BASES,
  MARKETING_CONSENT_SOURCES,
  MARKETING_CONSENT_STATUSES,
  type MarketingConsentBasis,
  type MarketingConsentSource,
  type MarketingConsentStatus,
} from '@calibra-facil/shared/country/privacy-vocabulary'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { RecordTimeline } from '@calibra-facil/ui/record-timeline'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'

import { LegalHoldDialog } from '@/shared/privacy/legal-hold-dialog'
import {
  consentBasisLabel,
  consentSourceLabel,
  consentStatusLabel,
} from '@/shared/privacy/labels'
import { calibraApi } from '@/utils/api'
import {
  ClientPanel,
  ClientPanelBody,
} from '@/features/customers/components/client-detail-ui'
import { customerKeys } from '@/features/customers/keys'

import {
  parseContactForm,
  type ContactForm,
  type ContactPayload,
} from '../forms'

const contactsKey = customerKeys.contacts
const holdsKey = customerKeys.legalHolds

function ContactDialog({
  customerId,
  editing,
  onClose,
}: {
  customerId: string
  editing: CustomerContact | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<ContactForm>({
    name: editing?.name ?? '',
    email: editing?.email ?? '',
    phone: editing?.phone ?? '',
    jobTitle: editing?.jobTitle ?? '',
    isPrimary: editing?.isPrimary ?? false,
  })
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (body: ContactPayload) =>
      editing
        ? calibraApi.customerContacts.update({
            params: { id: customerId, contactId: editing.id },
            body,
          })
        : calibraApi.customerContacts.create({
            params: { id: customerId },
            body,
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contactsKey(customerId) })
      toast.success(t`Contato salvo`)
      onClose()
    },
    onError: (failure) => toast.error(failure.message),
  })
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const parsed = parseContactForm(form)
            if (!parsed.ok) {
              setError(parsed.error)
              return
            }
            save.mutate(parsed.value)
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {editing ? t`Editar contato` : t`Novo contato`}
            </DialogTitle>
            <DialogDescription>
              {t`Uma pessoa do cliente. Os e-mails de serviço (ordem recebida, certificado pronto, vencimento) não dependem do consentimento para comunicações comerciais.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel className="grid gap-4 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="contact-name">{t`Nome`}</FieldLabel>
              <Input
                id="contact-name"
                value={form.name}
                aria-invalid={error !== null || undefined}
                onChange={(event) => {
                  setForm({ ...form, name: event.target.value })
                  setError(null)
                }}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="contact-email">{t`E-mail`}</FieldLabel>
              <Input
                id="contact-email"
                type="email"
                value={form.email}
                onChange={(event) => {
                  setForm({ ...form, email: event.target.value })
                  setError(null)
                }}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="contact-phone">{t`Telefone`}</FieldLabel>
              <Input
                id="contact-phone"
                value={form.phone}
                onChange={(event) =>
                  setForm({ ...form, phone: event.target.value })
                }
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="contact-job-title">{t`Cargo`}</FieldLabel>
              <Input
                id="contact-job-title"
                value={form.jobTitle}
                onChange={(event) =>
                  setForm({ ...form, jobTitle: event.target.value })
                }
              />
            </Field>
            <Field className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.isPrimary}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, isPrimary: checked === true })
                  }
                />
                {t`Contato principal`}
              </label>
            </Field>
            {error ? (
              <FieldError className="sm:col-span-2">{error}</FieldError>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={save.isPending}>
              {t`Salvar contato`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

function ConsentDialog({
  customerId,
  contact,
  onClose,
}: {
  customerId: string
  contact: CustomerContact
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<MarketingConsentStatus>(
    contact.marketingStatus === 'granted' ? 'withdrawn' : 'granted',
  )
  const [basis, setBasis] = useState<MarketingConsentBasis>('consent')
  const [source, setSource] = useState<MarketingConsentSource>('form')
  const [detail, setDetail] = useState('')
  const history = useQuery({
    queryKey: customerKeys.contactConsent(customerId, contact.id),
    queryFn: () =>
      calibraApi.customerContacts.consentHistory({
        params: { id: customerId, contactId: contact.id },
      }),
  })
  const record = useMutation({
    mutationFn: () =>
      calibraApi.customerContacts.recordConsent({
        params: { id: customerId, contactId: contact.id },
        body: {
          status,
          basis: status === 'granted' ? basis : null,
          source,
          sourceDetail: detail.trim() === '' ? null : detail,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contactsKey(customerId) })
      toast.success(t`Consentimento registrado`)
      onClose()
    },
    onError: (failure) => toast.error(failure.message),
  })
  const name = contact.name ?? ''
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            record.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t`Comunicações comerciais: ${name}`}</DialogTitle>
            <DialogDescription>
              {t`Registre de onde veio a decisão e quando. Cada registro fica no histórico; e-mails de serviço não mudam.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="consent-status">{t`Decisão`}</FieldLabel>
              <Select
                value={status}
                onValueChange={(value) => {
                  const next = MARKETING_CONSENT_STATUSES.find(
                    (candidate) => candidate === value,
                  )
                  if (next) setStatus(next)
                }}
              >
                <SelectTrigger id="consent-status">
                  {consentStatusLabel(status)}
                </SelectTrigger>
                <SelectContent>
                  {MARKETING_CONSENT_STATUSES.map((candidate) => (
                    <SelectItem key={candidate} value={candidate}>
                      {consentStatusLabel(candidate)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {status === 'granted' ? (
              <Field>
                <FieldLabel htmlFor="consent-basis">{t`Base`}</FieldLabel>
                <Select
                  value={basis}
                  onValueChange={(value) => {
                    const next = MARKETING_CONSENT_BASES.find(
                      (candidate) => candidate === value,
                    )
                    if (next) setBasis(next)
                  }}
                >
                  <SelectTrigger id="consent-basis">
                    {consentBasisLabel(basis)}
                  </SelectTrigger>
                  <SelectContent>
                    {MARKETING_CONSENT_BASES.map((candidate) => (
                      <SelectItem key={candidate} value={candidate}>
                        {consentBasisLabel(candidate)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            <Field>
              <FieldLabel htmlFor="consent-source">{t`Origem`}</FieldLabel>
              <Select
                value={source}
                onValueChange={(value) => {
                  const next = MARKETING_CONSENT_SOURCES.find(
                    (candidate) => candidate === value,
                  )
                  if (next) setSource(next)
                }}
              >
                <SelectTrigger id="consent-source">
                  {consentSourceLabel(source)}
                </SelectTrigger>
                <SelectContent>
                  {MARKETING_CONSENT_SOURCES.map((candidate) => (
                    <SelectItem key={candidate} value={candidate}>
                      {consentSourceLabel(candidate)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="consent-detail">{t`Detalhe`}</FieldLabel>
              <Input
                id="consent-detail"
                value={detail}
                onChange={(event) => setDetail(event.target.value)}
              />
              <FieldDescription>
                {t`Por exemplo: formulário do site, e-mail de 12/03.`}
              </FieldDescription>
            </Field>
            {(history.data?.events ?? []).length > 0 ? (
              <RecordTimeline
                label={t`Histórico`}
                title={t`Histórico`}
                className="border-t pt-4"
                entries={(history.data?.events ?? []).map((event) => ({
                  id: String(event.id),
                  type: 'status',
                  title: event.basis
                    ? `${consentStatusLabel(event.status)} · ${consentBasisLabel(event.basis)}`
                    : consentStatusLabel(event.status),
                  actor: event.recordedBy ?? undefined,
                  at: event.recordedAt,
                  meta: consentSourceLabel(event.source),
                }))}
              />
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={record.isPending}>
              {t`Registrar`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

function marketingBadge(contact: CustomerContact) {
  if (contact.anonymisedAt) return null
  if (contact.marketingAllowed) {
    return (
      <StatusBadge tone="ok">{t`Aceita comunicações comerciais`}</StatusBadge>
    )
  }
  if (
    contact.marketingStatus === 'withdrawn' ||
    contact.marketingStatus === 'refused'
  ) {
    return (
      <StatusBadge tone="neutral">{t`Sem comunicações comerciais`}</StatusBadge>
    )
  }
  return (
    <StatusBadge tone="neutral">{t`Sem consentimento registrado`}</StatusBadge>
  )
}

export function CustomerContactsPanel({
  customerId,
  customerNumericId,
  customerName,
}: {
  customerId: string
  customerNumericId: number
  customerName: string
}) {
  const queryClient = useQueryClient()
  const contacts = useQuery({
    queryKey: contactsKey(customerId),
    queryFn: () =>
      calibraApi.customerContacts.list({ params: { id: customerId } }),
  })
  const holds = useQuery({
    queryKey: holdsKey(customerNumericId),
    queryFn: () =>
      calibraApi.privacy.legalHolds({
        query: {
          subjectKind: 'customer',
          subjectId: String(customerNumericId),
          status: 'active',
        },
      }),
    retry: false,
  })
  const [editing, setEditing] = useState<CustomerContact | null | 'new'>(null)
  const [consentFor, setConsentFor] = useState<CustomerContact | null>(null)
  const [holding, setHolding] = useState(false)
  const remove = useMutation({
    mutationFn: (contactId: number) =>
      calibraApi.customerContacts.delete({
        params: { id: customerId, contactId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contactsKey(customerId) })
      toast.success(t`Contato removido`)
    },
    onError: (failure) => toast.error(failure.message),
  })
  const placeHold = useMutation({
    mutationFn: (reason: string) =>
      calibraApi.privacy.placeLegalHold({
        body: {
          subjectKind: 'customer',
          subjectId: String(customerNumericId),
          reason,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: holdsKey(customerNumericId),
      })
      void queryClient.invalidateQueries({ queryKey: contactsKey(customerId) })
      setHolding(false)
      toast.success(t`Retenção legal registrada`)
    },
    onError: (failure) => toast.error(failure.message),
  })
  const rows = contacts.data?.contacts ?? []
  const activeHolds = holds.data?.holds ?? []
  return (
    <ClientPanel
      title={t`Contatos`}
      description={t`As pessoas do cliente e o consentimento de cada uma para comunicações comerciais, separado dos e-mails de serviço.`}
      action={
        <div className="flex flex-wrap gap-2">
          {holds.data && activeHolds.length === 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setHolding(true)}>
              {t`Retenção legal`}
            </Button>
          ) : null}
          <Button size="sm" onClick={() => setEditing('new')}>
            {t`Novo contato`}
          </Button>
        </div>
      }
    >
      <ClientPanelBody className="flex flex-col gap-4">
        {activeHolds.length > 0 ? (
          <Alert variant="warning">
            <ShieldAlertIcon aria-hidden />
            <AlertTitle>{t`Retenção legal ativa`}</AlertTitle>
            <AlertDescription>
              {activeHolds.map((hold) => hold.reason).join(' · ')}
            </AlertDescription>
          </Alert>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState
            titleAs="h3"
            icon={UsersIcon}
            title={t`Nenhum contato`}
            description={t`Cadastre as pessoas com quem o laboratório fala neste cliente.`}
          />
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {rows.map((contact) => (
              <li
                key={contact.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <div className="min-w-44 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-medium text-sm">
                    {contact.anonymisedAt
                      ? t`Contato anonimizado`
                      : contact.name}
                    {contact.isPrimary ? (
                      <Badge variant="outline">{t`Principal`}</Badge>
                    ) : null}
                    {marketingBadge(contact)}
                    {contact.onLegalHold ? (
                      <StatusBadge tone="warning">{t`Retenção legal`}</StatusBadge>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-muted-foreground text-xs tabular-nums">
                    {[contact.jobTitle, contact.email, contact.phone]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                {contact.anonymisedAt ? null : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConsentFor(contact)}
                    >
                      {t`Consentimento`}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditing(contact)}
                    >
                      {t`Editar`}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t`Remover contato`}
                      disabled={remove.isPending || contact.onLegalHold}
                      onClick={() => remove.mutate(contact.id)}
                    >
                      <Trash2Icon />
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </ClientPanelBody>
      {editing ? (
        <ContactDialog
          key={editing === 'new' ? 'new' : editing.id}
          customerId={customerId}
          editing={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {consentFor ? (
        <ConsentDialog
          key={consentFor.id}
          customerId={customerId}
          contact={consentFor}
          onClose={() => setConsentFor(null)}
        />
      ) : null}
      {holding ? (
        <LegalHoldDialog
          subjectLabel={customerName}
          pending={placeHold.isPending}
          onSubmit={(reason) => placeHold.mutate(reason)}
          onClose={() => setHolding(false)}
        />
      ) : null}
    </ClientPanel>
  )
}
