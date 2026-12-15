import { useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, isValid, parse } from 'date-fns'
import { plural, t } from '@lingui/core/macro'
import {
  BadgeCheckIcon,
  CloudUploadIcon,
  TriangleAlertIcon,
} from 'lucide-react'

import type { LaboratoryAccreditation } from '@calibra-facil/contracts'
import {
  ACCREDITATION_BODY_NAME_MAX_LENGTH,
  ACCREDITATION_NUMBER_MAX_LENGTH,
  ACCREDITATION_NUMBER_PREFIX,
  getAccreditationStatus,
  normalizeAccreditationNumber,
  type AccreditationStatus,
} from '@calibra-facil/shared/accreditation'
import {
  GLOBAL_ACI_MARK_TARGET_DATE,
  accreditationMarkRules,
} from '@calibra-facil/shared/accreditation-marks'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@calibra-facil/ui/input-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Switch } from '@calibra-facil/ui/switch'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { DateInput } from '@/components/ui/date-input'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { calibraApi } from '@/utils/api'

import { AccreditationSealPreview } from '../accreditation-seal-preview'
import {
  accreditationDraftProblem,
  accreditationDraftsEqual,
  accreditationPayload,
  accreditationRowTitle,
  bodyOptions,
  createAccreditationDraft,
  defaultBodyForCountry,
  labelPlacement,
  numberFormatHint,
  orderWithFirst,
  primaryAccreditationId,
  withBody,
  type AccreditationDraft,
} from '../accreditations-model'
import { useOrganizationUnitsData } from '../queries'
import {
  RowList,
  SettingsEmpty,
  SettingsFormRow,
  SettingsRow,
  SettingsSection,
} from '../settings-page'

const ACCEPTED_IMAGES = 'image/png,image/jpeg,image/webp'

function accreditationsQueryKey(organizationId: string) {
  return ['organization-accreditations', organizationId] as const
}

function draftToDate(value: string): Date | undefined {
  if (!value) return undefined
  const parsed = parse(value, 'yyyy-MM-dd', new Date())
  return isValid(parsed) ? parsed : undefined
}

function dateToDraft(date: Date | undefined): string {
  return date && isValid(date) ? format(date, 'yyyy-MM-dd') : ''
}

function statusBadge(status: AccreditationStatus): {
  label: string
  tone: SignalTone
} {
  switch (status) {
    case 'active':
      return { label: t`Em vigência`, tone: 'ok' }
    case 'expired':
      return { label: t`Fora da vigência`, tone: 'critical' }
    case 'incomplete':
      return { label: t`Incompleta`, tone: 'warning' }
    case 'inactive':
      return { label: t`Desligada`, tone: 'neutral' }
  }
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function rowSubtitle(
  accreditation: LaboratoryAccreditation,
  unitName: string | null,
): string {
  const from = accreditation.validFrom
    ? formatCalendarDate(accreditation.validFrom, 'date')
    : null
  const until = accreditation.validUntil
    ? formatCalendarDate(accreditation.validUntil, 'date')
    : null
  const validity =
    from && until
      ? t`vigente de ${from} a ${until}`
      : until
        ? t`vigente até ${until}`
        : from
          ? t`vigente desde ${from}`
          : null
  const lines = plural(accreditation.scopeLineCount, {
    0: 'nenhuma linha de escopo',
    one: '# linha de escopo',
    other: '# linhas de escopo',
  })
  return [
    accreditation.scopeLabel,
    unitName ? t`unidade ${unitName}` : null,
    validity,
    lines,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function AccreditationsSection({
  organizationId,
  country,
  canManage,
}: {
  organizationId: string
  country: string | null
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const queryKey = accreditationsQueryKey(organizationId)
  const query = useQuery({
    queryKey,
    queryFn: () => calibraApi.accreditations.list(),
  })
  const unitsQuery = useOrganizationUnitsData({
    organizationId,
    enabled: true,
  })
  const units = unitsQuery.data?.data ?? []
  const [editing, setEditing] = useState<
    { kind: 'new' } | { kind: 'edit'; id: number } | null
  >(null)
  const [removing, setRemoving] = useState<LaboratoryAccreditation | null>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey })
  }

  const reorder = useMutation({
    mutationFn: (ids: number[]) =>
      calibraApi.accreditations.reorder({ body: { ids } }),
    onSuccess: (list) => {
      queryClient.setQueryData(queryKey, list)
      toast.success(t`Acreditação principal alterada`)
    },
    onError: (error) =>
      toast.error(errorMessage(error, t`Falha ao reordenar as acreditações`)),
  })

  const remove = useMutation({
    mutationFn: (id: number) =>
      calibraApi.accreditations.remove({ params: { id } }),
    onSuccess: async () => {
      setRemoving(null)
      await refresh()
      toast.success(t`Acreditação removida`)
    },
    onError: (error) =>
      toast.error(errorMessage(error, t`Falha ao remover a acreditação`)),
  })

  const accreditations = query.data?.accreditations ?? []
  const primaryId = primaryAccreditationId(accreditations)
  const editingAccreditation =
    editing?.kind === 'edit'
      ? (accreditations.find((entry) => entry.id === editing.id) ?? null)
      : null

  return (
    <SettingsSection
      id="acreditacao"
      title={t`Acreditações`}
      description={t`Cada acreditação do laboratório, com o organismo, o número e a vigência. Um organismo que dá um número por grandeza tem uma linha por número. Fora da vigência, os certificados saem sem a acreditação.`}
    >
      {query.isPending ? (
        <Skeleton className="h-20 w-full" />
      ) : accreditations.length === 0 ? (
        <SettingsEmpty
          titleAs="h3"
          title={t`Nenhuma acreditação cadastrada`}
          description={t`Sem acreditação, os certificados saem sem símbolo de acreditação.`}
          actions={
            canManage ? (
              <Button
                ref={addButtonRef}
                type="button"
                variant="outline"
                onClick={() => setEditing({ kind: 'new' })}
              >
                {t`Adicionar acreditação`}
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <RowList data-testid="accreditation-list">
            {accreditations.map((accreditation) => {
              const badge = statusBadge(accreditation.status)
              const unitName =
                accreditation.unitId === null
                  ? null
                  : (units.find((unit) => unit.id === accreditation.unitId)
                      ?.name ?? null)
              return (
                <SettingsRow
                  key={accreditation.id}
                  data-testid="accreditation-row"
                  media={
                    <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/32">
                      {accreditation.markImageUrl ? (
                        <img
                          src={accreditation.markImageUrl}
                          alt=""
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <BadgeCheckIcon
                          aria-hidden
                          className="size-5 text-muted-foreground"
                        />
                      )}
                    </div>
                  }
                  title={accreditationRowTitle(accreditation)}
                  badges={
                    <>
                      <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                      {accreditation.id === primaryId &&
                      accreditations.length > 1 ? (
                        <StatusBadge tone="info">{t`Principal`}</StatusBadge>
                      ) : null}
                    </>
                  }
                  subtitle={rowSubtitle(accreditation, unitName)}
                  actions={
                    canManage ? (
                      <>
                        {accreditation.id !== primaryId &&
                        accreditation.active ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            loading={reorder.isPending}
                            onClick={() =>
                              reorder.mutate(
                                orderWithFirst(
                                  accreditations,
                                  accreditation.id,
                                ),
                              )
                            }
                          >
                            {t`Tornar principal`}
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setEditing({ kind: 'edit', id: accreditation.id })
                          }
                        >
                          {t`Editar`}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setRemoving(accreditation)}
                        >
                          {t`Remover`}
                        </Button>
                      </>
                    ) : null
                  }
                />
              )
            })}
          </RowList>
          {canManage ? (
            <div>
              <Button
                ref={addButtonRef}
                type="button"
                variant="outline"
                onClick={() => setEditing({ kind: 'new' })}
              >
                {t`Adicionar acreditação`}
              </Button>
            </div>
          ) : null}
        </>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogPopup className="max-w-2xl">
          {editing ? (
            <AccreditationForm
              key={editing.kind === 'edit' ? editing.id : 'new'}
              accreditation={editingAccreditation}
              country={country}
              units={units.map((unit) => ({ id: unit.id, name: unit.name }))}
              onSaved={async (saved, close) => {
                queryClient.setQueryData(queryKey, {
                  accreditations: accreditations.some(
                    (entry) => entry.id === saved.id,
                  )
                    ? accreditations.map((entry) =>
                        entry.id === saved.id ? saved : entry,
                      )
                    : [...accreditations, saved],
                })
                await refresh()
                if (close) setEditing(null)
                else setEditing({ kind: 'edit', id: saved.id })
              }}
            />
          ) : null}
        </DialogPopup>
      </Dialog>

      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={t`Remover esta acreditação?`}
        description={t`Os certificados emitidos daqui em diante deixam de trazer este número. Certificados já emitidos não mudam. As linhas de escopo ligadas a ela passam para a acreditação principal.`}
        confirmLabel={t`Remover acreditação`}
        finalFocus={addButtonRef}
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (removing) remove.mutate(removing.id)
        }}
      />
    </SettingsSection>
  )
}

function AccreditationForm({
  accreditation,
  country,
  units,
  onSaved,
}: {
  accreditation: LaboratoryAccreditation | null
  country: string | null
  units: Array<{ id: number; name: string }>
  onSaved: (
    saved: LaboratoryAccreditation,
    close: boolean,
  ) => Promise<void> | void
}) {
  const [baseline] = useState(() =>
    createAccreditationDraft(accreditation, defaultBodyForCountry(country)),
  )
  const [draft, setDraft] = useState<AccreditationDraft>(baseline)
  const [showProblem, setShowProblem] = useState(false)
  const set = <K extends keyof AccreditationDraft>(
    key: K,
    value: AccreditationDraft[K],
  ) => setDraft((current) => ({ ...current, [key]: value }))

  const save = useMutation({
    mutationFn: (close: boolean) => {
      const body = accreditationPayload(draft)
      if (!body) throw new Error(t`Corrija os campos marcados.`)
      const request = accreditation
        ? calibraApi.accreditations.update({
            params: { id: accreditation.id },
            body,
          })
        : calibraApi.accreditations.create({ body })
      return request.then((saved) => ({ saved, close }))
    },
    onSuccess: async ({ saved, close }) => {
      toast.success(
        accreditation ? t`Acreditação salva` : t`Acreditação adicionada`,
      )
      await onSaved(saved, close)
    },
    onError: (error) =>
      toast.error(errorMessage(error, t`Falha ao salvar a acreditação`)),
  })

  const problem = accreditationDraftProblem(draft)
  const formatHint = numberFormatHint(draft)
  const placement = labelPlacement(draft.bodyCode)
  const rules = draft.bodyCode ? accreditationMarkRules(draft.bodyCode) : null
  const options = bodyOptions(country)
  const selectedBody = options.find((entry) => entry.code === draft.bodyCode)
  const dirty = !accreditationDraftsEqual(draft, baseline)
  const isNew = accreditation === null

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (problem) {
      setShowProblem(true)
      return
    }
    save.mutate(!isNew)
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-col">
      <DialogHeader>
        <DialogTitle>
          {isNew ? t`Nova acreditação` : accreditationRowTitle(accreditation)}
        </DialogTitle>
        <DialogDescription>
          {t`Como consta no certificado de acreditação emitido pelo organismo.`}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-6">
        <label
          htmlFor="accreditation-active"
          className="flex cursor-pointer items-center justify-between gap-3"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-medium text-sm">{t`Acreditação ativa`}</span>
            <span className="text-muted-foreground text-sm">
              {draft.active
                ? t`Os certificados saem com esta acreditação durante a vigência.`
                : t`Desligada, os certificados não trazem este número. Os dados ficam guardados.`}
            </span>
          </span>
          <Switch
            id="accreditation-active"
            checked={draft.active}
            onCheckedChange={(checked) => set('active', checked)}
          />
        </label>

        <SettingsFormRow>
          <Field
            label={t`Organismo de acreditação`}
            error={
              showProblem && problem === 'body'
                ? t`Escolha o organismo`
                : undefined
            }
          >
            <Select
              value={draft.bodyCode || null}
              onValueChange={(value) => {
                const code = options.find((entry) => entry.code === value)?.code
                if (code) setDraft((current) => withBody(current, code))
              }}
            >
              <SelectTrigger aria-label={t`Organismo de acreditação`}>
                <SelectValue>
                  {selectedBody
                    ? selectedBody.code === 'other'
                      ? t`Outro organismo`
                      : selectedBody.name
                    : t`Escolha o organismo`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {options.map((entry) => (
                  <SelectItem key={entry.code} value={entry.code}>
                    {entry.code === 'other'
                      ? t`Outro organismo`
                      : `${entry.name} — ${entry.fullName}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {draft.bodyCode === 'other' ? (
            <Field
              label={t`Nome do organismo`}
              error={
                showProblem && problem === 'body_name'
                  ? t`Informe o nome do organismo`
                  : undefined
              }
            >
              <Input
                value={draft.bodyName}
                maxLength={ACCREDITATION_BODY_NAME_MAX_LENGTH}
                onChange={(event) => set('bodyName', event.target.value)}
                placeholder={t`Como aparece no certificado de acreditação`}
              />
            </Field>
          ) : (
            <Field
              label={t`Grandeza ou escopo`}
              description={t`Quando o organismo dá um número por grandeza, diga qual: Massa, Temperatura…`}
            >
              <Input
                value={draft.scopeLabel}
                maxLength={120}
                onChange={(event) => set('scopeLabel', event.target.value)}
              />
            </Field>
          )}
        </SettingsFormRow>

        <Field
          label={t`Número de acreditação`}
          description={
            draft.bodyCode === 'cgcre'
              ? t`Só o número; o prefixo CAL é fixo no selo.`
              : formatHint
                ? t`Diferente do formato usual deste organismo (ex.: ${formatHint.example}). Confira: o número sai como você digitar.`
                : t`Exatamente como o organismo o emitiu, com pontos, letras e traços.`
          }
          error={
            showProblem && problem === 'number'
              ? t`Informe o número da acreditação`
              : problem === 'number_characters'
                ? t`O número de acreditação aceita letras, números, espaços e os separadores . , - / ( ) # :`
                : undefined
          }
        >
          {draft.bodyCode === 'cgcre' ? (
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText className="font-semibold">
                  {ACCREDITATION_NUMBER_PREFIX}
                </InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                inputMode="numeric"
                className="font-mono tabular-nums"
                value={draft.number}
                onChange={(event) =>
                  set(
                    'number',
                    normalizeAccreditationNumber(event.target.value),
                  )
                }
                placeholder="0123"
              />
            </InputGroup>
          ) : (
            <Input
              className="font-mono"
              value={draft.number}
              maxLength={ACCREDITATION_NUMBER_MAX_LENGTH}
              onChange={(event) => set('number', event.target.value)}
              placeholder={rules?.numberFormat?.example ?? ''}
            />
          )}
        </Field>

        {draft.bodyCode &&
        (draft.bodyCode === 'cgcre' || !accreditation?.markImageUrl) ? (
          <div className="flex justify-center rounded-lg border bg-muted/32 p-4">
            <AccreditationSealPreview
              status={getAccreditationStatus({
                accreditationActive: draft.active,
                accreditationNumber: draft.number,
                accreditationBodyCode: draft.bodyCode,
                accreditationBody: draft.bodyName,
                accreditationValidFrom: draft.validFrom || null,
                accreditationValidUntil: draft.validUntil || null,
              })}
              accreditationNumber={draft.number}
              bodyCode={draft.bodyCode}
              bodyName={draft.bodyName}
            />
          </div>
        ) : null}

        {units.length > 1 ? (
          <Field
            label={t`Vale para`}
            description={t`Uma acreditação de um só endereço vale só para a unidade daquele endereço.`}
          >
            <Select
              value={draft.unitId === null ? 'all' : String(draft.unitId)}
              onValueChange={(value) =>
                set(
                  'unitId',
                  value === 'all' || typeof value !== 'string'
                    ? null
                    : Number(value),
                )
              }
            >
              <SelectTrigger aria-label={t`Vale para`}>
                <SelectValue>
                  {draft.unitId === null
                    ? t`Todas as unidades`
                    : (units.find((unit) => unit.id === draft.unitId)?.name ??
                      t({ message: 'Unidade', context: 'organization unit' }))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t`Todas as unidades`}</SelectItem>
                {units.map((unit) => (
                  <SelectItem key={unit.id} value={String(unit.id)}>
                    {unit.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}

        <SettingsFormRow columns={3}>
          <Field
            label={t`Data da acreditação`}
            description={
              draft.bodyCode === 'ema'
                ? t`A ema pede esta data ao lado de cada número.`
                : undefined
            }
          >
            <DateInput
              value={draftToDate(draft.grantedAt)}
              onChange={(date) => set('grantedAt', dateToDraft(date))}
            />
          </Field>
          <Field label={t`Início da vigência`}>
            <DateInput
              value={draftToDate(draft.validFrom)}
              onChange={(date) => set('validFrom', dateToDraft(date))}
            />
          </Field>
          <Field
            label={t`Fim da vigência`}
            description={t`Vazio = sem controle de vigência.`}
            error={
              problem === 'dates'
                ? t`O início da vigência não pode ser posterior ao fim`
                : undefined
            }
          >
            <DateInput
              value={draftToDate(draft.validUntil)}
              onChange={(date) => set('validUntil', dateToDraft(date))}
            />
          </Field>
        </SettingsFormRow>

        <Field
          label={t`Endereço do escopo publicado`}
          description={t`A página do organismo com o escopo do laboratório, se houver.`}
        >
          <Input
            type="url"
            value={draft.scopeUrl}
            onChange={(event) => set('scopeUrl', event.target.value)}
            placeholder={t`https://www.organismo.org/escopo`}
          />
        </Field>

        <div className="flex flex-col gap-4 border-t pt-5">
          <span className="font-medium text-sm">{t`Símbolos`}</span>
          {accreditation ? (
            <div className="grid gap-4 @lg:grid-cols-2">
              <MarkUpload
                accreditation={accreditation}
                slot="mark"
                title={t`Símbolo do organismo`}
                description={
                  draft.bodyCode === 'cgcre'
                    ? t`A Cgcre usa o selo desenhado pelo app; a imagem não é usada.`
                    : t`A imagem que o organismo forneceu. Sem ela, o certificado traz o nome do organismo e o número em texto.`
                }
                onChanged={(saved) => onSaved(saved, false)}
              />
              <MarkUpload
                accreditation={accreditation}
                slot="combined"
                title={t`Selo combinado de reconhecimento mútuo`}
                description={t`O selo ILAC MRA dá lugar ao selo Global ACI a partir de ${GLOBAL_ACI_MARK_TARGET_DATE}, conforme o organismo avisar. Envie o arquivo que ele forneceu.`}
                onChanged={(saved) => onSaved(saved, false)}
              />
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              {t`Salve a acreditação para enviar as imagens dos símbolos.`}
            </p>
          )}
          <label
            htmlFor="accreditation-combined-authorized"
            className="flex cursor-pointer items-center justify-between gap-3"
          >
            <span className="flex flex-col gap-0.5">
              <span className="text-sm">
                {t`O organismo autorizou o selo combinado`}
              </span>
              <span className="text-muted-foreground text-sm">
                {t`Sem essa autorização por escrito, o selo combinado não sai nos certificados. Nunca sai nas etiquetas.`}
              </span>
            </span>
            <Switch
              id="accreditation-combined-authorized"
              checked={draft.combinedMarkAuthorized}
              onCheckedChange={(checked) =>
                set('combinedMarkAuthorized', checked)
              }
            />
          </label>
          {rules?.sizeHint ? (
            <p className="text-muted-foreground text-sm">
              {translateUiText(rules.sizeHint)}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border-t pt-5">
          <label
            htmlFor="accreditation-on-labels"
            className="flex cursor-pointer items-center justify-between gap-3"
          >
            <span className="flex flex-col gap-0.5">
              <span className="font-medium text-sm">
                {t`Símbolo nas etiquetas de calibração`}
              </span>
              <span className="text-muted-foreground text-sm">
                {placement === 'forbidden'
                  ? t`Este organismo não permite o símbolo de acreditação nas etiquetas de calibração.`
                  : t`A etiqueta traz o organismo e o número quando o certificado sai com a acreditação.`}
              </span>
            </span>
            <Switch
              id="accreditation-on-labels"
              checked={draft.markOnLabels && placement !== 'forbidden'}
              disabled={placement === 'forbidden'}
              onCheckedChange={(checked) => set('markOnLabels', checked)}
            />
          </label>
          {placement === 'unknown' && draft.bodyCode ? (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertDescription>
                {t`Não encontramos a regra deste organismo para etiquetas. Confirme com ele antes de ligar.`}
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      </DialogPanel>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          {isNew ? t`Cancelar` : t`Fechar`}
        </DialogClose>
        <Button
          type="submit"
          loading={save.isPending}
          disabled={!isNew && !dirty}
        >
          {isNew ? t`Adicionar acreditação` : t`Salvar acreditação`}
        </Button>
      </DialogFooter>
    </form>
  )
}

function MarkUpload({
  accreditation,
  slot,
  title,
  description,
  onChanged,
}: {
  accreditation: LaboratoryAccreditation
  slot: 'mark' | 'combined'
  title: string
  description: ReactNode
  onChanged: (saved: LaboratoryAccreditation) => Promise<void> | void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const imageUrl =
    slot === 'mark'
      ? accreditation.markImageUrl
      : accreditation.combinedMarkImageUrl
  const upload = useMutation({
    mutationFn: (file: File) =>
      calibraApi.accreditations.uploadMark({
        id: accreditation.id,
        slot,
        file,
        fileName: file.name,
      }),
    onSuccess: async (saved) => {
      toast.success(t`Imagem enviada`)
      await onChanged(saved)
    },
    onError: (error) =>
      toast.error(errorMessage(error, t`Falha ao enviar a imagem do símbolo`)),
  })
  const remove = useMutation({
    mutationFn: () =>
      calibraApi.accreditations.deleteMark({
        params: { id: accreditation.id, slot },
      }),
    onSuccess: async (saved) => {
      toast.success(t`Imagem removida`)
      await onChanged(saved)
    },
    onError: (error) =>
      toast.error(errorMessage(error, t`Falha ao remover a imagem do símbolo`)),
  })
  const busy = upload.isPending || remove.isPending

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <span className="font-medium text-sm">{title}</span>
      <span className="text-muted-foreground text-xs">{description}</span>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/32">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt=""
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <BadgeCheckIcon
              aria-hidden
              className="size-5 text-muted-foreground"
            />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_IMAGES}
            className="hidden"
            aria-label={title}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) upload.mutate(file)
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={upload.isPending}
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <CloudUploadIcon />
            {imageUrl ? t`Trocar` : t`Enviar`}
          </Button>
          {imageUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => remove.mutate()}
            >
              {t`Remover`}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
