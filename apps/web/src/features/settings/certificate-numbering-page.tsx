import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import type {
  CertificateNumberingConfig,
  CertificateNumberingProfileResponse,
  CertificateNumberingResetScope,
} from '@calibra-facil/client-runtime'

import { calibraApi } from '@/utils/api'
import {
  NoUnsavedChangesGate,
  type UnsavedChangesGate,
} from '@/lib/unsaved-changes-gate'
import { formValuesEqual } from '@/shared/forms/form-equality'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Input } from '@calibra-facil/ui/input'
import { Field } from '@calibra-facil/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'
import { useHasPermission } from '@/components/permission-gate'
import { useCertificateNumberingProfileData } from '@/features/settings/queries'
import { settingsKeys } from '@/features/settings/keys'

import { SettingsLeaveGuard } from './leave-guard'
import {
  SettingsFormActions,
  SettingsFormRow,
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = 'Numeração de certificados'
const PAGE_DESCRIPTION =
  'Como o laboratório gera o número e o nome de cada certificado. Certificados já emitidos mantêm a numeração que receberam.'

type ResetScope = CertificateNumberingResetScope

type FormState = {
  name: string
  labCode: string
  projectCode: string
  numberTemplate: string
  certificateNameTemplate: string
  resetScope: ResetScope
  startAt: string
  increment: string
  padding: string
}

const fallbackForm: FormState = {
  name: 'Padrão',
  labCode: 'CAL',
  projectCode: '',
  numberTemplate: '{labCode}-{yyyy}-{seq}',
  certificateNameTemplate: 'Certificado {number}',
  resetScope: 'year',
  startAt: '1',
  increment: '1',
  padding: '4',
}

const examples = [
  'LAB01-2026-000123',
  'CHEM/BR/2026/0456',
  'MICROBIO-APR-26-789',
]

/** The `{seq}` token every number format must carry (the server refuses one without). */
const SEQUENCE_TOKEN = '{seq}'

function formFromConfig(response: {
  profile: { name: string; config: CertificateNumberingConfig }
}): FormState {
  const config = response.profile.config
  return {
    name: response.profile.name || 'Padrão',
    labCode: config.labCode,
    projectCode: config.projectCode ?? '',
    numberTemplate: config.numberTemplate,
    certificateNameTemplate: config.certificateNameTemplate,
    resetScope: config.sequence.resetScope,
    startAt: String(config.sequence.startAt),
    increment: String(config.sequence.increment),
    padding: String(config.sequence.padding),
  }
}

function buildPayload(form: FormState) {
  return {
    name: form.name.trim() || 'Padrão',
    config: {
      labCode: form.labCode.trim() || 'CAL',
      projectCode: form.projectCode.trim() || null,
      numberTemplate: form.numberTemplate.trim() || '{labCode}-{yyyy}-{seq}',
      certificateNameTemplate:
        form.certificateNameTemplate.trim() || 'Certificado {number}',
      sequence: {
        resetScope: form.resetScope,
        startAt: Number(form.startAt || 1),
        increment: Number(form.increment || 1),
        padding: Number(form.padding || 4),
      },
    },
  }
}

export function CertificateNumberingSettingsPage({
  UnsavedChangesGate = NoUnsavedChangesGate,
}: {
  /** Router-owned guard for the unsaved profile (injected by the route). */
  UnsavedChangesGate?: UnsavedChangesGate
} = {}) {
  const { data, isLoading, error, refetch, isRefetching } =
    useCertificateNumberingProfileData()

  // Not keyed on the profile's version: a save updates the form in place, so
  // it keeps focus and nothing typed meanwhile is thrown away.
  if (data) {
    return (
      <CertificateNumberingForm
        data={data}
        UnsavedChangesGate={UnsavedChangesGate}
      />
    )
  }

  if (isLoading) return <CertificateNumberingSkeleton />

  return (
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <SettingsLoadError
        error={error}
        what="o perfil de numeração"
        onRetry={() => void refetch()}
        retrying={isRefetching}
      />
    </SettingsPage>
  )
}

function CertificateNumberingForm({
  data,
  UnsavedChangesGate,
}: {
  data: CertificateNumberingProfileResponse
  UnsavedChangesGate: UnsavedChangesGate
}) {
  const queryClient = useQueryClient()
  // The profile is organization-wide: unit admins can read it, not change it.
  const canSave = useHasPermission({ settings: ['update'] })
  const baseline = useMemo(() => formFromConfig(data), [data])
  const [form, setForm] = useState<FormState>(baseline)
  // A refetch that brings a different saved profile moves an untouched form
  // along with it; a form being edited keeps what the person typed.
  const [seenBaseline, setSeenBaseline] = useState(baseline)
  if (seenBaseline !== baseline) {
    setSeenBaseline(baseline)
    if (formValuesEqual(form, seenBaseline)) setForm(baseline)
  }
  const preview = useMemo(() => buildLocalPreview(form), [form])
  const dirty = !formValuesEqual(form, baseline)
  const templateError =
    form.numberTemplate.trim() !== '' &&
    !form.numberTemplate.includes(SEQUENCE_TOKEN)
      ? `O formato do número precisa conter ${SEQUENCE_TOKEN}.`
      : null
  const tokenHint = `Tokens: ${(data.supportedTokens.length > 0
    ? data.supportedTokens.filter((token) => token !== '{number}')
    : ['{labCode}', '{yyyy}', '{mon}', SEQUENCE_TOKEN]
  ).join(', ')}. ${SEQUENCE_TOKEN} é obrigatório.`

  const saveMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.certificateNumbering.updateProfile({
        body: buildPayload(form),
      })
    },
    onSuccess: (saved) => {
      // The saved profile becomes the baseline in place (what the server kept,
      // normalized), so the form neither remounts nor reads as unsaved.
      queryClient.setQueryData<CertificateNumberingProfileResponse>(
        settingsKeys.certificateNumberingProfile,
        (current) =>
          current ? { ...current, profile: saved.profile } : current,
      )
      setForm(formFromConfig(saved))
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.certificateNumberingProfile,
      })
      toast.success('Perfil de numeração salvo')
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar')
    },
  })
  // Fields stay readable but frozen during the save: what is typed meanwhile
  // would be replaced by the saved profile when it lands.
  const frozen = saveMutation.isPending

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  return (
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      {canSave ? null : (
        <Alert variant="info">
          <AlertDescription>
            Só o administrador da organização altera a numeração. Você pode
            consultar o perfil atual e o exemplo.
          </AlertDescription>
        </Alert>
      )}

      <StatStrip columns={3} aria-label="Exemplo de numeração">
        <SignalTile
          label="Exemplo de número"
          icon={CalibrationCertificateIcon}
          value={
            <span className="break-all text-base sm:text-2xl">
              {preview.number}
            </span>
          }
          hint="Sequência ilustrativa"
        />
        <SignalTile
          label="Nome do certificado"
          value={<span className="font-sans text-base">{preview.name}</span>}
        />
        <SignalTile
          label="Chave da sequência"
          value={<span className="text-base">{preview.sequenceKey}</span>}
          hint="Uma sequência independente por chave"
        />
      </StatStrip>

      <form
        className="flex flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          if (templateError || frozen) return
          saveMutation.mutate()
        }}
      >
        <SettingsSection
          title="Perfil"
          description="Identifica o perfil e o laboratório nos números emitidos."
          disabled={!canSave}
        >
          <SettingsFormRow>
            <Field label="Nome do perfil">
              <Input
                value={form.name}
                readOnly={frozen}
                onChange={(event) => set('name', event.target.value)}
              />
            </Field>
            <Field label="Código do laboratório">
              <Input
                className="font-mono"
                value={form.labCode}
                readOnly={frozen}
                onChange={(event) => set('labCode', event.target.value)}
                placeholder="LAB01"
              />
            </Field>
          </SettingsFormRow>
        </SettingsSection>

        <SettingsSection
          title="Formato"
          description="Modelos com tokens entre chaves. O exemplo acima mostra o resultado."
          disabled={!canSave}
        >
          <Field
            label="Formato do número"
            description={tokenHint}
            error={templateError}
          >
            <Input
              className="font-mono"
              value={form.numberTemplate}
              readOnly={frozen}
              onChange={(event) => set('numberTemplate', event.target.value)}
              placeholder="{labCode}-{yyyy}-{seq}"
            />
          </Field>
          <Field
            label="Nome do certificado"
            description="Use {number} para inserir o número gerado."
          >
            <Input
              className="font-mono"
              value={form.certificateNameTemplate}
              readOnly={frozen}
              onChange={(event) =>
                set('certificateNameTemplate', event.target.value)
              }
              placeholder="Certificado {number}"
            />
          </Field>
          <div className="space-y-2 rounded-xl border bg-muted/32 p-3.5">
            <p className="font-medium text-sm">Formatos de exemplo</p>
            <div className="flex flex-wrap gap-2">
              {examples.map((example) => (
                <span
                  key={example}
                  className="rounded-md bg-background px-2 py-1 font-mono text-xs shadow-xs ring-1 ring-border"
                >
                  {example}
                </span>
              ))}
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          title="Sequência"
          description="Quando o contador volta ao início e como ele avança."
          disabled={!canSave}
        >
          <Field label="Reinício da sequência">
            <Select
              value={form.resetScope}
              readOnly={frozen}
              onValueChange={(value) => {
                const next = RESET_SCOPES.find((scope) => scope === value)
                if (next) set('resetScope', next)
              }}
            >
              <SelectTrigger>{resetScopeLabels[form.resetScope]}</SelectTrigger>
              <SelectContent>
                {RESET_SCOPES.map((scope) => (
                  <SelectItem key={scope} value={scope}>
                    {resetScopeLabels[scope]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <SettingsFormRow columns={3}>
            <Field
              label="Iniciar em"
              description="Só vale quando uma sequência nova é criada; as já iniciadas seguem de onde estão."
            >
              <Input
                type="number"
                min={0}
                className="tabular-nums"
                value={form.startAt}
                readOnly={frozen}
                onChange={(event) => set('startAt', event.target.value)}
              />
            </Field>
            <Field label="Incremento">
              <Input
                type="number"
                min={1}
                className="tabular-nums"
                value={form.increment}
                readOnly={frozen}
                onChange={(event) => set('increment', event.target.value)}
              />
            </Field>
            <Field label="Dígitos">
              <Input
                type="number"
                min={1}
                max={12}
                className="tabular-nums"
                value={form.padding}
                readOnly={frozen}
                onChange={(event) => set('padding', event.target.value)}
              />
            </Field>
          </SettingsFormRow>
          {form.resetScope === 'project' && (
            <Field label="Código do projeto padrão">
              <Input
                className="font-mono"
                value={form.projectCode}
                readOnly={frozen}
                onChange={(event) => set('projectCode', event.target.value)}
                placeholder="BR"
              />
            </Field>
          )}
        </SettingsSection>

        {canSave ? (
          <SettingsFormActions
            dirty={dirty}
            pending={saveMutation.isPending}
            submitDisabled={templateError !== null}
            submitLabel="Salvar perfil"
            onDiscard={() => setForm(baseline)}
          />
        ) : null}
      </form>
      <SettingsLeaveGuard
        Gate={UnsavedChangesGate}
        dirty={dirty}
        what="do perfil de numeração"
      />
    </SettingsPage>
  )
}

const RESET_SCOPES: ReadonlyArray<ResetScope> = [
  'never',
  'year',
  'month',
  'project',
]

const resetScopeLabels: Record<ResetScope, string> = {
  never: 'Nunca',
  year: 'A cada ano',
  month: 'A cada mês',
  project: 'Por projeto',
}

function buildLocalPreview(form: FormState) {
  const now = new Date()
  const yyyy = String(now.getFullYear())
  const month = now.getMonth() + 1
  const mon = [
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
  ][month - 1]
  const seq = String(123).padStart(Number(form.padding || 4), '0')
  const tokens: Record<string, string> = {
    number: '',
    labCode: form.labCode || 'CAL',
    labName: 'Laboratório',
    labSlug: 'laboratorio',
    projectCode: form.projectCode || 'GERAL',
    yyyy,
    yy: yyyy.slice(-2),
    mm: String(month).padStart(2, '0'),
    mon,
    dd: String(now.getDate()).padStart(2, '0'),
    seq,
  }
  const number = render(
    form.numberTemplate || fallbackForm.numberTemplate,
    tokens,
  )
  const name = render(
    form.certificateNameTemplate || fallbackForm.certificateNameTemplate,
    { ...tokens, number },
  )

  return {
    number,
    name,
    sequenceKey:
      form.resetScope === 'never'
        ? 'global'
        : form.resetScope === 'year'
          ? `year:${yyyy}`
          : form.resetScope === 'month'
            ? `month:${yyyy}-${String(month).padStart(2, '0')}`
            : `project:${form.projectCode || 'GERAL'}`,
  }
}

function render(template: string, tokens: Record<string, string>) {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (match, token) =>
    token in tokens ? tokens[token] : match,
  )
}

function CertificateNumberingSkeleton() {
  return (
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Skeleton className="h-28 w-full max-w-2xl" />
      </div>
    </SettingsPage>
  )
}
