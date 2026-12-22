import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CircleAlertIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { MassStandardSetIcon } from '@calibra-facil/ui/metrology-icons'
import { toast } from '@calibra-facil/ui/toast-facade'
import { MassCompositionProfileCreateSchema } from '@calibra-facil/schemas'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import type {
  MassCompositionProfileDto,
  MassCompositionProfileWriteInput,
} from '@calibra-facil/client-runtime'

import {
  useCompositionProfilesCatalog,
  useCreateCompositionProfile,
  useDeleteCompositionProfile,
  useUpdateCompositionProfile,
} from '@/features/standards/queries'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { Label } from '@calibra-facil/ui/label'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { EmptyState } from '@calibra-facil/ui/empty'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import {
  NUMERIC_CELL,
  ValueTable,
  headingWithUnit,
  sharedValue,
} from '@/shared/value-table'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'

function fmtNum(value: number | null | undefined): string {
  if (value == null) return '—'
  if (value === 0) return '0'
  return String(Number.parseFloat(value.toPrecision(9)))
}

function numToStr(value: number | null | undefined): string {
  return value == null ? '' : String(value)
}

function emptyToNull(value: string): string | null {
  return value.trim() === '' ? null : value
}

function groupByClass(
  profiles: readonly MassCompositionProfileDto[],
): Array<{ profileClass: string; rows: MassCompositionProfileDto[] }> {
  const map = new Map<string, MassCompositionProfileDto[]>()
  for (const profile of profiles) {
    const list = map.get(profile.profileClass)
    if (list) list.push(profile)
    else map.set(profile.profileClass, [profile])
  }
  return [...map.entries()]
    .map(([profileClass, rows]) => ({
      profileClass,
      rows: [...rows].sort((a, b) => a.nominalG - b.nominalG),
    }))
    .sort((a, b) => a.profileClass.localeCompare(b.profileClass))
}

type DialogState =
  | { mode: 'new' }
  | { mode: 'edit'; profile: MassCompositionProfileDto }
  | null

function classHeading(profileClass: string) {
  return t`Classe ${profileClass}`
}

function profileCount(count: number) {
  return plural(count, { 0: '0 perfis', one: '# perfil', other: '# perfis' })
}

export function StandardsCompositionProfilesPage() {
  const { data, isLoading, error, refetch } = useCompositionProfilesCatalog()
  const [dialog, setDialog] = useState<DialogState>(null)
  const [deleting, setDeleting] = useState<{
    profile: MassCompositionProfileDto
    open: boolean
  } | null>(null)
  const deleteMutation = useDeleteCompositionProfile()
  const closeDelete = () =>
    setDeleting((current) => (current ? { ...current, open: false } : null))

  const profiles = data?.data ?? []
  const groups = groupByClass(profiles)
  const profileTotal = profiles.length
  const groupTotal = groups.length
  const classList = groups.map((group) => group.profileClass).join(', ')
  const deletingKey = deleting?.profile.profileKey ?? ''
  const deletingClass = deleting?.profile.profileClass ?? ''

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: t`Padrões de referência`,
          render: <Link to="/dashboard/standards" />,
        }}
        title={t`Perfis de composição`}
        description={t`Pesos padrão por classe (M1, F1, M2…) usados para compor a massa de referência durante a calibração.`}
        meta={
          profiles.length > 0
            ? [
                {
                  icon: MassStandardSetIcon,
                  label: plural(profileTotal, {
                    0: '# perfis',
                    one: '# perfil',
                    other: '# perfis',
                  }),
                },
                {
                  label: t`${plural(groupTotal, {
                    0: '# classes',
                    one: '# classe',
                    other: '# classes',
                  })}: ${classList}`,
                },
              ]
            : undefined
        }
        primaryAction={
          <Button onClick={() => setDialog({ mode: 'new' })}>
            <PlusIcon />
            {t`Novo perfil`}
          </Button>
        }
      />

      {error ? (
        <Alert variant="error">
          <CircleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar o catálogo`}</AlertTitle>
          <AlertDescription>
            <p>{error.message}</p>
            <div>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                {t`Tentar novamente`}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : isLoading ? (
        <CatalogSkeleton />
      ) : profiles.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={MassStandardSetIcon}
            title={t`Catálogo vazio`}
            description={t`Cadastre os pesos de cada classe (M1, F1…) uma vez; as calibrações de massa usam o catálogo para montar a referência.`}
            actions={
              <Button onClick={() => setDialog({ mode: 'new' })}>
                <PlusIcon />
                {t`Novo perfil`}
              </Button>
            }
          />
        </div>
      ) : (
        groups.map((group) => (
          <section
            key={group.profileClass}
            aria-labelledby={`profiles-${group.profileClass}`}
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline gap-2">
              <h2
                id={`profiles-${group.profileClass}`}
                className="font-semibold text-base"
              >
                {classHeading(group.profileClass)}
              </h2>
              <span className="text-muted-foreground text-sm tabular-nums">
                {profileCount(group.rows.length)}
              </span>
            </div>
            <ProfileTable
              profileClass={group.profileClass}
              rows={group.rows}
              onEdit={(profile) => setDialog({ mode: 'edit', profile })}
              onDelete={(profile) => setDeleting({ profile, open: true })}
            />
          </section>
        ))
      )}

      {dialog ? (
        <ProfileFormDialog
          key={dialog.mode === 'edit' ? dialog.profile.id : 'new'}
          state={dialog}
          onClose={() => setDialog(null)}
        />
      ) : null}

      <ConfirmActionDialog
        open={deleting?.open === true}
        onOpenChange={(open) => {
          if (!open) closeDelete()
        }}
        title={
          deleting ? t`Remover o perfil ${deletingKey}?` : t`Remover perfil?`
        }
        description={
          deleting ? (
            <Trans>
              O perfil <span className="font-mono">{deletingKey}</span> (classe{' '}
              {deletingClass}) deixa de aparecer no catálogo e nas montagens de
              composição. Dá para refazer recriando o perfil.
            </Trans>
          ) : null
        }
        confirmLabel={t`Remover perfil`}
        destructive
        pending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleting) return
          deleteMutation.mutate(deleting.profile.id, {
            onSuccess: () => {
              toast.success(t`Perfil removido`)
              closeDelete()
            },
            onError: (mutationError) => toast.error(mutationError.message),
          })
        }}
      />
    </PageContainer>
  )
}

function editLabel(profileKey: string) {
  return t`Editar ${profileKey}`
}

function removeLabel(profileKey: string) {
  return t`Remover ${profileKey}`
}

function ProfileTable({
  profileClass,
  rows,
  onEdit,
  onDelete,
}: {
  profileClass: string
  rows: MassCompositionProfileDto[]
  onEdit: (profile: MassCompositionProfileDto) => void
  onDelete: (profile: MassCompositionProfileDto) => void
}) {
  const unit = sharedValue(rows.map((profile) => profile.unit))
  const k = sharedValue(rows.map((profile) => profile.coverageFactor))
  const kLabel = k === undefined ? undefined : fmtNum(k)
  const tableLabel = t`Perfis da classe ${profileClass}`
  return (
    <ValueTable label={tableLabel} minWidth="min-w-[52rem]">
      <TableHeader>
        <TableRow>
          <TableHead>{t`Perfil`}</TableHead>
          <TableHead numeric>
            {headingWithUnit(
              t({ message: 'Valor', context: 'measured value' }),
              unit,
            )}
          </TableHead>
          <TableHead numeric>
            {headingWithUnit(t`Incerteza U`, unit, kLabel)}
          </TableHead>
          {unit === undefined ? (
            <TableHead>
              {t({ message: 'Unidade', context: 'unit of measure' })}
            </TableHead>
          ) : null}
          <TableHead numeric>{headingWithUnit(t`Erro máx.`, unit)}</TableHead>
          <TableHead numeric>
            {headingWithUnit(t`Limite de deriva`, unit)}
          </TableHead>
          <TableHead numeric>{headingWithUnit(t`Empuxo`, unit)}</TableHead>
          {kLabel === undefined ? <TableHead numeric>k</TableHead> : null}
          <TableHead numeric>{t`Qtd.`}</TableHead>
          <TableHead className="w-24">
            <span className="sr-only">{t`Ações`}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((profile) => (
          <TableRow key={profile.id}>
            <TableCell className="font-medium font-mono">
              {profile.profileKey}
            </TableCell>
            <TableCell numeric className={NUMERIC_CELL}>
              {fmtNum(profile.value)}
            </TableCell>
            <TableCell numeric className={NUMERIC_CELL}>
              {fmtNum(profile.uncertainty)}
            </TableCell>
            {unit === undefined ? (
              <TableCell
                empty={t`Sem unidade`}
                className="text-muted-foreground"
              >
                {profile.unit || <EmptyValue />}
              </TableCell>
            ) : null}
            <TableCell numeric className={NUMERIC_CELL}>
              {fmtNum(profile.maxError)}
            </TableCell>
            <TableCell numeric className={NUMERIC_CELL}>
              {fmtNum(profile.drift)}
            </TableCell>
            <TableCell numeric className={NUMERIC_CELL}>
              {fmtNum(profile.buoyancy)}
            </TableCell>
            {kLabel === undefined ? (
              <TableCell numeric className={NUMERIC_CELL}>
                {fmtNum(profile.coverageFactor)}
              </TableCell>
            ) : null}
            <TableCell
              empty={t`Sem quantidade`}
              numeric
              className={NUMERIC_CELL}
            >
              {profile.quantityAvailable ?? <EmptyValue />}
            </TableCell>
            <TableCell>
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={editLabel(profile.profileKey)}
                  onClick={() => onEdit(profile)}
                >
                  <PencilIcon className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={removeLabel(profile.profileKey)}
                  className="text-muted-foreground hover:text-destructive-foreground"
                  onClick={() => onDelete(profile)}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ValueTable>
  )
}

type ProfileFormState = {
  profileClass: string
  profileKey: string
  nominal: string
  nominalG: string
  unit: string
  value: string
  uncertainty: string
  maxError: string
  drift: string
  buoyancy: string
  coverageFactor: string
  quantityAvailable: string
}

function initialFormState(
  profile: MassCompositionProfileDto | null,
): ProfileFormState {
  return {
    profileClass: profile?.profileClass ?? '',
    profileKey: profile?.profileKey ?? '',
    nominal: profile?.nominal ?? '',
    nominalG: numToStr(profile?.nominalG),
    unit: profile?.unit ?? 'g',
    value: numToStr(profile?.value),
    uncertainty: numToStr(profile?.uncertainty),
    maxError: numToStr(profile?.maxError),
    drift: numToStr(profile?.drift),
    buoyancy: numToStr(profile?.buoyancy),
    coverageFactor: numToStr(profile?.coverageFactor),
    quantityAvailable: numToStr(profile?.quantityAvailable),
  }
}

function toWriteInput(form: ProfileFormState): Record<string, unknown> {
  return {
    profileClass: form.profileClass.trim(),
    profileKey: form.profileKey.trim(),
    nominal: form.nominal.trim(),
    nominalG: form.nominalG,
    unit: form.unit.trim() || 'g',
    value: form.value,
    uncertainty: form.uncertainty,
    maxError: emptyToNull(form.maxError),
    drift: emptyToNull(form.drift),
    buoyancy: emptyToNull(form.buoyancy),
    coverageFactor: emptyToNull(form.coverageFactor),
    quantityAvailable: emptyToNull(form.quantityAvailable),
  }
}

function ProfileFormDialog({
  state,
  onClose,
}: {
  state: { mode: 'new' } | { mode: 'edit'; profile: MassCompositionProfileDto }
  onClose: () => void
}) {
  const isEdit = state.mode === 'edit'
  const [form, setForm] = useState<ProfileFormState>(
    initialFormState(isEdit ? state.profile : null),
  )
  const [formError, setFormError] = useState<string | null>(null)
  const createMutation = useCreateCompositionProfile()
  const updateMutation = useUpdateCompositionProfile()
  const isPending = createMutation.isPending || updateMutation.isPending

  const set =
    (field: keyof ProfileFormState) =>
    (event: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: event.target.value }))

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    setFormError(null)

    const parsed = MassCompositionProfileCreateSchema.safeParse(
      toWriteInput(form),
    )
    if (!parsed.success) {
      setFormError(
        translateUiText(
          parsed.error.issues[0]?.message ?? t`Verifique os campos do perfil.`,
        ),
      )
      return
    }
    const input: MassCompositionProfileWriteInput = parsed.data

    const onSuccess = () => {
      toast.success(isEdit ? t`Perfil atualizado` : t`Perfil criado`)
      onClose()
    }

    if (isEdit) {
      updateMutation.mutate(
        { id: state.profile.id, input },
        { onSuccess, onError: (error) => toast.error(error.message) },
      )
    } else {
      createMutation.mutate(input, {
        onSuccess,
        onError: (error) => toast.error(error.message),
      })
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t`Editar perfil de composição`
              : t`Novo perfil de composição`}
          </DialogTitle>
          <DialogDescription>
            {t`Valores em gramas (unidade canônica). Cada perfil é único por classe e nominal.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t`Classe`} required>
              <Input
                value={form.profileClass}
                onChange={set('profileClass')}
                placeholder="M1"
                required
              />
            </Field>
            <Field label={t`Perfil (identificador)`} required>
              <Input
                value={form.profileKey}
                onChange={set('profileKey')}
                placeholder={t`20kg-M1`}
                required
              />
            </Field>
            <Field label={t`Nominal (descrição)`} required>
              <Input
                value={form.nominal}
                onChange={set('nominal')}
                placeholder={t`20 kg`}
                required
              />
            </Field>
            <Field label={t`Nominal em gramas`} required>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                value={form.nominalG}
                onChange={set('nominalG')}
                placeholder="20000"
                required
              />
            </Field>
            <Field label={t`Valor (g)`} required>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                value={form.value}
                onChange={set('value')}
                required
              />
            </Field>
            <Field label={t`Incerteza U (g)`} required>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                value={form.uncertainty}
                onChange={set('uncertainty')}
                required
              />
            </Field>
            <Field label={t`Erro máximo (g)`}>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                value={form.maxError}
                onChange={set('maxError')}
              />
            </Field>
            <Field label={t`Limite de deriva (g)`}>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                value={form.drift}
                onChange={set('drift')}
              />
            </Field>
            <Field label={t`Empuxo (g)`}>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                value={form.buoyancy}
                onChange={set('buoyancy')}
              />
            </Field>
            <Field label={t`Fator de abrangência (k)`}>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                value={form.coverageFactor}
                onChange={set('coverageFactor')}
              />
            </Field>
            <Field label={t`Qtd. disponível`}>
              <Input
                type="number"
                step="1"
                inputMode="numeric"
                value={form.quantityAvailable}
                onChange={set('quantityAvailable')}
              />
            </Field>
            <Field
              label={t({ message: 'Unidade', context: 'unit of measure' })}
            >
              <Input value={form.unit} onChange={set('unit')} placeholder="g" />
            </Field>
          </div>

          {formError ? (
            <p role="alert" className="text-destructive-foreground text-sm">
              {formError}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              {t`Cancelar`}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? t`Salvando…` : isEdit ? t`Salvar` : t`Criar perfil`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  label,
  required = false,
  children,
}: {
  label: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">
        {label}
        {required ? (
          <span className="text-destructive-foreground"> *</span>
        ) : null}
      </Label>
      {children}
    </div>
  )
}

function CatalogSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
