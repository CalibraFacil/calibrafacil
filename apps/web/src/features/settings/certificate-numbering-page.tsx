import { i18n, type MessageDescriptor } from '@lingui/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { msg, t } from '@lingui/core/macro'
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
import { PropertiesList, Property } from '@/components/record/properties-list'
import { useHasPermission } from '@/components/permission-gate'
import { useCertificateNumberingProfileData } from '@/features/settings/queries'
import { settingsKeys } from '@/features/settings/keys'

import { SettingsLeaveGuard } from './leave-guard'
import {
  SettingsFormActions,
  useSavedAt,
  SettingsFormRow,
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = msg`Numeração de certificados`
const PAGE_DESCRIPTION = msg`Como o laboratório gera o número e o nome de cada certificado. Certificados já emitidos mantêm a numeração que receberam.`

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
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <SettingsLoadError
        error={error}
        what={t`o perfil de numeração`}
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
  const [savedAt, markSaved] = useSavedAt()
  const sequenceToken = SEQUENCE_TOKEN
  const templateError =
    form.numberTemplate.trim() !== '' &&
    !form.numberTemplate.includes(SEQUENCE_TOKEN)
      ? t`O formato do número precisa conter ${sequenceToken}.`
      : null
  const tokenList = (
    data.supportedTokens.length > 0
      ? data.supportedTokens.filter((token) => token !== '{number}')
      : ['{labCode}', '{yyyy}', '{mon}', SEQUENCE_TOKEN]
  ).join(', ')
  const tokenHint = t`Tokens: ${tokenList}. ${sequenceToken} é obrigatório.`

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
      markSaved()
      toast.success(t`Perfil de numeração salvo`)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t`Erro ao salvar`)
    },
  })
  // Fields stay readable but frozen during the save: what is typed meanwhile
  // would be replaced by the saved profile when it lands.
  const frozen = saveMutation.isPending

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      {canSave ? null : (
        <Alert variant="info">
          <AlertDescription>
            {t`Só o administrador da organização altera a numeração. Você pode consultar o perfil atual e o exemplo.`}
          </AlertDescription>
        </Alert>
      )}

      <PropertiesList title={t`Exemplo de número`} className="max-w-xl">
        <Property label={t`Número`} detail={t`Sequência ilustrativa`}>
          <span className="break-all font-mono tabular-nums">
            {preview.number}
          </span>
        </Property>
        <Property label={t`Nome do certificado`}>{preview.name}</Property>
        <Property
          label={t`Chave da sequência`}
          detail={t`Uma sequência independente por chave`}
        >
          <span className="break-all font-mono">{preview.sequenceKey}</span>
        </Property>
      </PropertiesList>

      <form
        className="flex flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          if (templateError || frozen) return
          saveMutation.mutate()
        }}
      >
        <SettingsSection
          title={t`Perfil`}
          description={t`Identifica o perfil e o laboratório nos números emitidos.`}
          disabled={!canSave}
        >
          <SettingsFormRow>
            <Field label={t`Nome do perfil`}>
              <Input
                value={form.name}
                readOnly={frozen}
                onChange={(event) => set('name', event.target.value)}
              />
            </Field>
            <Field label={t`Código do laboratório`}>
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
          title={t`Formato`}
          description={t`Modelos com tokens entre chaves. O exemplo acima mostra o resultado.`}
          disabled={!canSave}
        >
          <Field
            label={t`Formato do número`}
            description={tokenHint}
            error={templateError}
          >
            <Input
              className="font-mono"
              value={form.numberTemplate}
              readOnly={frozen}
              onChange={(event) => set('numberTemplate', event.target.value)}
              placeholder={fallbackForm.numberTemplate}
            />
          </Field>
          <Field
            label={t`Nome do certificado`}
            description={t`Use ${{ token: '{number}' }} para inserir o número gerado.`}
          >
            <Input
              className="font-mono"
              value={form.certificateNameTemplate}
              readOnly={frozen}
              onChange={(event) =>
                set('certificateNameTemplate', event.target.value)
              }
              placeholder={fallbackForm.certificateNameTemplate}
            />
          </Field>
          <div className="space-y-2 rounded-xl border bg-muted/32 p-3.5">
            <p className="font-medium text-sm">{t`Formatos de exemplo`}</p>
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
          title={t`Sequência`}
          description={t`Quando o contador volta ao início e como ele avança.`}
          disabled={!canSave}
        >
          <Field label={t`Reinício da sequência`}>
            <Select
              value={form.resetScope}
              readOnly={frozen}
              onValueChange={(value) => {
                const next = RESET_SCOPES.find((scope) => scope === value)
                if (next) set('resetScope', next)
              }}
            >
              <SelectTrigger>
                {i18n._(resetScopeLabels[form.resetScope])}
              </SelectTrigger>
              <SelectContent>
                {RESET_SCOPES.map((scope) => (
                  <SelectItem key={scope} value={scope}>
                    {i18n._(resetScopeLabels[scope])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <SettingsFormRow columns={3}>
            <Field
              label={t`Iniciar em`}
              description={t`Só vale quando uma sequência nova é criada; as já iniciadas seguem de onde estão.`}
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
            <Field label={t`Incremento`}>
              <Input
                type="number"
                min={1}
                className="tabular-nums"
                value={form.increment}
                readOnly={frozen}
                onChange={(event) => set('increment', event.target.value)}
              />
            </Field>
            <Field label={t`Dígitos`}>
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
            <Field label={t`Código do projeto padrão`}>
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
            submitLabel={t`Salvar perfil`}
            savedAt={savedAt}
            onDiscard={() => setForm(baseline)}
          />
        ) : null}
      </form>
      <SettingsLeaveGuard
        Gate={UnsavedChangesGate}
        dirty={dirty}
        what={t({
          message: 'do perfil de numeração',
          comment:
            'Completes "As alterações ___ ainda não foram salvas" (unsaved changes)',
        })}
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

const resetScopeLabels: Record<ResetScope, MessageDescriptor> = {
  never: msg`Nunca`,
  year: msg`A cada ano`,
  month: msg`A cada mês`,
  project: msg`Por projeto`,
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
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Skeleton className="h-28 w-full max-w-2xl" />
      </div>
    </SettingsPage>
  )
}
