import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgeCheckIcon, ExternalLinkIcon, ScaleIcon, XIcon } from 'lucide-react'
import type { AssetModelApproval } from '@calibra-facil/contracts'
import { AssetModelApprovalInputSchema } from '@calibra-facil/schemas'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import {
  isModelApprovalKind,
  legalIntervalPresetById,
  MODEL_APPROVAL_REGISTRY,
  modelApprovalKindsForCountry,
  type ModelApprovalKind,
} from '@calibra-facil/shared/country/legal-metrology'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import {
  computeLegalDueDate,
  legalDueStatus,
  legalRequestByDate,
} from '@calibra-facil/shared/legal-due-date'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import { PropertyRow } from '@/components/record/property-rows'
import { legalRuleFromForm, regulatedFormFieldsFromAsset } from '@/features/assets/forms'
import { assetKeys } from '@/features/assets/keys'
import { useAssetModelApprovalsData } from '@/features/assets/queries'
import type { AssetDetail } from '@/features/assets/types'
import {
  confirmWithAuthorityText,
  legalDueStatusLabel,
  legalPresetLabel,
  modelApprovalKindName,
} from '@/shared/legal-metrology/labels'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { calibraApi } from '@/utils/api'

const LINK_CLASS = 'inline-flex items-center gap-1 text-link hover:underline'

export function LegalVerificationProperty({ asset }: { asset: AssetDetail }) {
  if (asset.metrologyRegime !== 'LEGAL' || !asset.regulatedInterval) {
    return null
  }
  const stored = asset.regulatedInterval
  const preset = legalIntervalPresetById(stored.presetId)
  const rule = legalRuleFromForm(regulatedFormFieldsFromAsset(asset))
  const last = asset.lastCalibrationDate
    ? asset.lastCalibrationDate.slice(0, 10)
    : null
  const computed = rule
    ? computeLegalDueDate(rule, { lastVerification: last })
    : null
  const dueDate = asset.nextLegalVerificationDate
    ? asset.nextLegalVerificationDate.slice(0, 10)
    : null
  const windowOpens =
    computed && computed.dueDate === dueDate ? computed.windowOpens : null
  const status = legalDueStatus({
    due: { dueDate, windowOpens },
    today: labCalendarDayKey(new Date()),
    requestLead: preset?.requestLead ?? null,
  })
  const requestBy = legalRequestByDate(dueDate, preset?.requestLead)
  const noDueDate = rule?.kind === 'not_nationally_fixed'
  const statusLabel = legalDueStatusLabel(status)
  const dueText = dueDate ? formatCalendarDate(dueDate) : null
  const tone =
    status === 'overdue'
      ? 'critical'
      : status === 'request_now' || status === 'window_open'
        ? 'warning'
        : undefined

  const details: string[] = []
  if (statusLabel) details.push(statusLabel)
  if (windowOpens && dueDate) {
    const opens = formatCalendarDate(windowOpens)
    const closes = formatCalendarDate(dueDate)
    details.push(t`Janela de ${opens} a ${closes}`)
  } else if (requestBy) {
    const requestText = formatCalendarDate(requestBy)
    details.push(t`Peça até ${requestText}`)
  }

  return (
    <PropertyRow
      icon={<ScaleIcon />}
      label={t`Verificação legal`}
      valueTone={tone}
      sub={
        <span className="flex flex-col gap-0.5">
          {details.length > 0 ? <span>{details.join(' · ')}</span> : null}
          <span>
            {preset ? legalPresetLabel(preset.id) : stored.regulationReference}
          </span>
          {stored.sourceUrl ? (
            <a
              className={LINK_CLASS}
              href={stored.sourceUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              {stored.regulationReference}
              <ExternalLinkIcon aria-hidden className="size-3" />
            </a>
          ) : null}
          {stored.confirmWithAuthority ? (
            <span className="text-warning-foreground">
              {confirmWithAuthorityText()}
            </span>
          ) : null}
        </span>
      }
    >
      {noDueDate ? (
        t`Sem data legal`
      ) : dueText ? (
        <span className="tabular-nums">{t`Até ${dueText}`}</span>
      ) : (
        t`Sem a última verificação`
      )}
    </PropertyRow>
  )
}

function kindOf(value: string): ModelApprovalKind {
  return isModelApprovalKind(value) ? value : 'OTHER'
}

function approvalLink(approval: AssetModelApproval) {
  if (approval.url) return approval.url
  const lookup = MODEL_APPROVAL_REGISTRY[kindOf(approval.kind)].lookups[0]
  return lookup?.url ?? null
}

function AddModelApprovalDialog({
  assetId,
  country,
  onClose,
}: {
  assetId: number
  country: string | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const kinds = modelApprovalKindsForCountry(country)
  const firstKind = kinds[0] ?? 'OTHER'
  const [kind, setKind] = useState<ModelApprovalKind>(firstKind)
  const [number, setNumber] = useState('')
  const [issuer, setIssuer] = useState(
    MODEL_APPROVAL_REGISTRY[firstKind].defaultIssuer ?? '',
  )
  const [url, setUrl] = useState('')
  const [errors, setErrors] = useState<{ number?: string; url?: string }>({})
  const info = MODEL_APPROVAL_REGISTRY[kind]

  const save = useMutation({
    mutationFn: async () => {
      const parsed = AssetModelApprovalInputSchema.safeParse({
        kind,
        number,
        issuer,
        url,
      })
      if (!parsed.success) {
        const next: { number?: string; url?: string } = {}
        for (const issue of parsed.error.issues) {
          const field = issue.path[0]
          if (field === 'number' || field === 'url') {
            next[field] ??= translateUiText(issue.message)
          }
        }
        setErrors(next)
        return null
      }
      setErrors({})
      return calibraApi.assetModelApprovals.create({
        params: { id: String(assetId) },
        body: parsed.data,
      })
    },
    onSuccess: (saved) => {
      if (!saved) return
      void queryClient.invalidateQueries({
        queryKey: assetKeys.modelApprovals(assetId),
      })
      toast.success(t`Aprovação de modelo registrada`)
      onClose()
    },
    onError: () => toast.error(t`Não foi possível registrar a aprovação`),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose()
      }}
    >
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t`Registrar aprovação de modelo`}</DialogTitle>
            <DialogDescription>
              {t`Anote o número e o link do certificado. Nenhum registro de aprovação fora do Brasil é lido automaticamente.`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-5">
            <Field label={t`Tipo`}>
              <Select
                value={kind}
                onValueChange={(value) => {
                  if (!value) return
                  const next = kindOf(value)
                  setKind(next)
                  setIssuer(MODEL_APPROVAL_REGISTRY[next].defaultIssuer ?? '')
                }}
              >
                <SelectTrigger>
                  {modelApprovalKindName(kind, info.localName)}
                </SelectTrigger>
                <SelectContent>
                  {kinds.map((option) => (
                    <SelectItem key={option} value={option}>
                      {modelApprovalKindName(
                        option,
                        MODEL_APPROVAL_REGISTRY[option].localName,
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={t`Número`}
              error={errors.number}
              description={
                info.numberExample ? t`Ex.: ${info.numberExample}` : undefined
              }
            >
              <Input
                className="font-mono"
                value={number}
                autoComplete="off"
                onChange={(event) => setNumber(event.target.value)}
              />
            </Field>
            <Field label={t`Quem emitiu`}>
              <Input
                value={issuer}
                autoComplete="off"
                onChange={(event) => setIssuer(event.target.value)}
              />
            </Field>
            <Field
              label={t`Link do certificado`}
              error={errors.url}
              description={
                info.lookups.length > 0 ? (
                  <span className="flex flex-wrap gap-x-3">
                    {t`Consultar em`}
                    {info.lookups.map((lookup) =>
                      lookup.url ? (
                        <a
                          key={lookup.title}
                          className={LINK_CLASS}
                          href={lookup.url}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          {lookup.title}
                          <ExternalLinkIcon aria-hidden className="size-3" />
                        </a>
                      ) : null,
                    )}
                  </span>
                ) : undefined
              }
            >
              <Input
                type="url"
                placeholder={t`https://…`}
                value={url}
                autoComplete="off"
                onChange={(event) => setUrl(event.target.value)}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={save.isPending}
            >
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={save.isPending}>
              {t`Registrar`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ModelApprovalsProperty({
  asset,
  country,
  canEdit,
}: {
  asset: AssetDetail
  country: string | null
  canEdit: boolean
}) {
  const queryClient = useQueryClient()
  const availability = useOperationAvailability('assetModelApprovals', 'list')
  const approvals = useAssetModelApprovalsData(asset.id, availability.available)
  const [adding, setAdding] = useState(false)
  const remove = useMutation({
    mutationFn: (approvalId: number) =>
      calibraApi.assetModelApprovals.delete({
        params: { id: String(asset.id), approvalId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: assetKeys.modelApprovals(asset.id),
      })
      toast.success(t`Aprovação removida`)
    },
    onError: () => toast.error(t`Não foi possível remover a aprovação`),
  })
  const rows = approvals.data ?? []
  const legal = asset.metrologyRegime === 'LEGAL'

  return (
    <>
      <PropertyRow
        icon={<BadgeCheckIcon />}
        label={t`Aprovação do modelo`}
        valueTone={rows.length === 0 && legal ? 'warning' : undefined}
        sub={
          canEdit ? (
            <button
              type="button"
              className="text-link hover:underline"
              onClick={() => setAdding(true)}
            >
              {rows.length === 0
                ? t`Registrar aprovação`
                : t`Registrar outra`}
            </button>
          ) : null
        }
      >
        {rows.length === 0 ? (
          t`Não consta`
        ) : (
          <ul className="flex flex-col gap-1">
            {rows.map((approval) => {
              const kind = kindOf(approval.kind)
              const name = modelApprovalKindName(
                kind,
                MODEL_APPROVAL_REGISTRY[kind].localName,
              )
              const link = approvalLink(approval)
              return (
                <li key={approval.id} className="flex items-start gap-1">
                  <span className="min-w-0">
                    <span className="block text-muted-foreground text-xs">
                      {name}
                    </span>
                    {link ? (
                      <a
                        className={`${LINK_CLASS} font-mono`}
                        href={link}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {approval.number}
                        <ExternalLinkIcon aria-hidden className="size-3" />
                      </a>
                    ) : (
                      <span className="font-mono">{approval.number}</span>
                    )}
                  </span>
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t`Remover ${approval.number}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(approval.id)}
                    >
                      <XIcon />
                    </Button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </PropertyRow>
      {adding ? (
        <AddModelApprovalDialog
          assetId={asset.id}
          country={country}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </>
  )
}
