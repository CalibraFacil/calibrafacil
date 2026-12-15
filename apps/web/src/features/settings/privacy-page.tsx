import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon, InfoIcon, ScaleIcon } from 'lucide-react'
import type {
  PrivacyDocumentKind,
  PrivacyDocumentLanguage,
  PrivacySettings,
} from '@calibra-facil/contracts'
import { LOCALE_NAMES } from '@calibra-facil/i18n/locales'
import { formatInstant } from '@calibra-facil/shared/format'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'

import { countryDisplayName } from '@/shared/country/country-options'
import { saveTextFile } from '@/shared/privacy/download'
import { marketingBasisLabel } from '@/shared/privacy/labels'
import { calibraApi } from '@/utils/api'

import { settingsKeys } from './keys'
import {
  officerFormFrom,
  parseOfficerForm,
  type OfficerForm,
} from './privacy-forms'
import { usePrivacySettingsData, usePrivacySubprocessorsData } from './queries'
import {
  RowList,
  SettingsEmpty,
  SettingsFormActions,
  SettingsFormCard,
  SettingsFormRow,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
  useSavedAt,
} from './settings-page'

const PAGE_TITLE = msg`Privacidade`
const PAGE_DESCRIPTION = msg`O responsável pela privacidade, o aviso que os clientes leem no portal e os modelos de acordo de tratamento com os suboperadores desta instalação.`

function languageName(language: PrivacyDocumentLanguage): string {
  return LOCALE_NAMES[language]
}

function CountryRules({ settings }: { settings: PrivacySettings }) {
  const countryName = countryDisplayName(settings.country ?? '')
  const responseDays = settings.requestResponseDays
  const days = plural(responseDays, {
    0: '0 dias',
    one: '# dia',
    other: '# dias',
  })
  const rows = [
    {
      key: 'authority',
      title: t`Autoridade de proteção de dados`,
      value: settings.authority || t`Não definida para este país`,
    },
    {
      key: 'marketing',
      title: t`Comunicações comerciais`,
      value: marketingBasisLabel(settings.marketingBasis),
    },
    {
      key: 'requests',
      title: t`Prazo para responder a um titular`,
      value: days,
    },
  ]
  return (
    <RowList aria-label={t`Regras de privacidade: ${countryName}`}>
      {rows.map((row) => (
        <SettingsRow key={row.key} title={row.title} subtitle={row.value} />
      ))}
    </RowList>
  )
}

function OfficerSection({ settings }: { settings: PrivacySettings }) {
  const queryClient = useQueryClient()
  const initial = officerFormFrom(settings.officer)
  const [form, setForm] = useState<OfficerForm>(initial)
  const [error, setError] = useState<{
    field: keyof OfficerForm
    message: string
  } | null>(null)
  const [savedAt, markSaved] = useSavedAt()
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const save = useMutation({
    mutationFn: (
      body: Parameters<typeof calibraApi.privacy.updateOfficer>[0]['body'],
    ) => calibraApi.privacy.updateOfficer({ body }),
    onSuccess: () => {
      markSaved()
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.privacySettings,
      })
    },
    onError: (failure) => toast.error(failure.message),
  })
  const field = (key: keyof OfficerForm) => ({
    value: form[key],
    'aria-invalid': error?.field === key || undefined,
    onChange: (event: { target: { value: string } }) => {
      setForm({ ...form, [key]: event.target.value })
      setError(null)
    },
  })
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const parsed = parseOfficerForm(form, settings.privacyOfficerRequired)
        if (!parsed.ok) {
          setError({ field: parsed.field, message: parsed.error })
          return
        }
        save.mutate(parsed.value)
      }}
    >
      <SettingsFormCard>
        {settings.privacyOfficerPublished ? (
          <Alert variant="info">
            <InfoIcon aria-hidden />
            <AlertTitle>{t`Publicação obrigatória em Quebec`}</AlertTitle>
            <AlertDescription>
              {t`O cargo e o contato da pessoa responsável pelos dados pessoais precisam estar publicados. Eles aparecem no portal do cliente.`}
            </AlertDescription>
          </Alert>
        ) : settings.privacyOfficerRequired ? (
          <Alert variant="info">
            <InfoIcon aria-hidden />
            <AlertDescription>
              {t`A lei do país pede que o laboratório indique uma pessoa responsável pelos dados pessoais.`}
            </AlertDescription>
          </Alert>
        ) : null}
        <SettingsFormRow>
          <Field>
            <FieldLabel htmlFor="officer-name">{t`Nome`}</FieldLabel>
            <Input id="officer-name" autoComplete="off" {...field('name')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="officer-title">{t`Cargo`}</FieldLabel>
            <Input id="officer-title" autoComplete="off" {...field('title')} />
          </Field>
        </SettingsFormRow>
        <SettingsFormRow>
          <Field>
            <FieldLabel htmlFor="officer-email">{t`E-mail`}</FieldLabel>
            <Input
              id="officer-email"
              type="email"
              autoComplete="off"
              {...field('email')}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="officer-phone">{t`Telefone`}</FieldLabel>
            <Input id="officer-phone" autoComplete="off" {...field('phone')} />
          </Field>
        </SettingsFormRow>
        {error ? (
          <p role="alert" className="text-destructive-foreground text-sm">
            {error.message}
          </p>
        ) : null}
        <SettingsFormActions
          dirty={dirty}
          pending={save.isPending}
          savedAt={savedAt}
          onDiscard={() => {
            setForm(initial)
            setError(null)
          }}
          submitLabel={t`Salvar responsável`}
        />
      </SettingsFormCard>
    </form>
  )
}

function NoticeSection({ settings }: { settings: PrivacySettings }) {
  const queryClient = useQueryClient()
  const initial = settings.notice.text ?? ''
  const [text, setText] = useState(initial)
  const [language, setLanguage] = useState<PrivacyDocumentLanguage>(
    settings.documentLanguages.at(-1) ?? 'en',
  )
  const [savedAt, markSaved] = useSavedAt()
  const save = useMutation({
    mutationFn: () =>
      calibraApi.privacy.updateNotice({
        body: { text: text.trim() === '' ? null : text },
      }),
    onSuccess: () => {
      markSaved()
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.privacySettings,
      })
    },
    onError: (failure) => toast.error(failure.message),
  })
  const template = useMutation({
    mutationFn: () =>
      calibraApi.privacy.noticeTemplate({ query: { language } }),
    onSuccess: (result) => setText(result.text),
    onError: (failure) => toast.error(failure.message),
  })
  const updatedAt = settings.notice.updatedAt
    ? formatInstant(new Date(settings.notice.updatedAt), 'date')
    : null
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
    >
      <SettingsFormCard>
        {settings.privacyNoticeRequired ? (
          <Alert variant="info">
            <InfoIcon aria-hidden />
            <AlertTitle>{t`Aviso de privacidade obrigatório`}</AlertTitle>
            <AlertDescription>
              {t`No México, o laboratório precisa disponibilizar o aviso de privacidade aos titulares. Ele aparece no portal do cliente.`}
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <Field className="min-w-48 flex-1">
            <FieldLabel htmlFor="notice-template-language">
              {t({ message: 'Modelo', context: 'privacy notice template' })}
            </FieldLabel>
            <Select
              value={language}
              onValueChange={(value) => {
                const next = settings.documentLanguages.find(
                  (candidate) => candidate === value,
                )
                if (next) setLanguage(next)
              }}
            >
              <SelectTrigger id="notice-template-language">
                {languageName(language)}
              </SelectTrigger>
              <SelectContent>
                {settings.documentLanguages.map((candidate) => (
                  <SelectItem key={candidate} value={candidate}>
                    {languageName(candidate)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Button
            type="button"
            variant="outline"
            loading={template.isPending}
            onClick={() => template.mutate()}
          >
            {t`Preencher com o modelo`}
          </Button>
        </div>
        <Field>
          <FieldLabel htmlFor="privacy-notice">{t`Texto do aviso`}</FieldLabel>
          <Textarea
            id="privacy-notice"
            rows={14}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <FieldDescription>
            {updatedAt
              ? t`Publicado no portal do cliente. Última alteração em ${updatedAt}.`
              : t`O modelo é um ponto de partida: revise com um advogado antes de publicar.`}
          </FieldDescription>
        </Field>
        <SettingsFormActions
          dirty={text !== initial}
          pending={save.isPending}
          savedAt={savedAt}
          onDiscard={() => setText(initial)}
          submitLabel={t`Salvar aviso`}
        />
      </SettingsFormCard>
    </form>
  )
}

function purposeLabel(purpose: string): string {
  switch (purpose) {
    case 'object_storage':
      return t`Armazenamento de arquivos`
    case 'email':
      return t`Envio de e-mails`
    case 'pdf_rendering':
      return t`Geração de PDFs`
    default:
      return t`Integração com o ERP`
  }
}

function DocumentsSection({ settings }: { settings: PrivacySettings }) {
  const subprocessors = usePrivacySubprocessorsData()
  const download = useMutation({
    mutationFn: async (input: {
      document: PrivacyDocumentKind
      language: PrivacyDocumentLanguage
    }) => {
      const result = await calibraApi.privacy.document({
        params: { document: input.document },
        query: { language: input.language },
      })
      saveTextFile(result.fileName, result.html, 'text/html')
    },
    onError: (failure) => toast.error(failure.message),
  })

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="warning">
        <ScaleIcon aria-hidden />
        <AlertTitle>{t`Modelos, não aconselhamento jurídico`}</AlertTitle>
        <AlertDescription>
          {t`Os documentos são gerados com os dados do laboratório e a configuração atual do servidor. Revise com um advogado antes de assinar.`}
        </AlertDescription>
      </Alert>
      {subprocessors.isLoading ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : (subprocessors.data ?? []).length === 0 ? (
        <SettingsEmpty
          title={t`Nenhum suboperador configurado`}
          description={t`A instalação não usa armazenamento, e-mail, PDF ou ERP de terceiros.`}
        />
      ) : (
        <RowList aria-label={t`Suboperadores`}>
          {(subprocessors.data ?? []).map((row) => (
            <SettingsRow
              key={row.key}
              title={row.provider}
              badges={
                row.selfHosted ? (
                  <Badge variant="outline">{t`Própria`}</Badge>
                ) : (
                  <Badge variant="secondary">{t`Terceiro`}</Badge>
                )
              }
              subtitle={[purposeLabel(row.purpose), row.host]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </RowList>
      )}
      <RowList aria-label={t`Documentos`}>
        {(
          [
            ['dpa', t`Acordo de tratamento de dados (modelo)`],
            ['subprocessors', t`Lista de suboperadores`],
          ] as const
        ).map(([document, title]) => (
          <SettingsRow
            key={document}
            title={title}
            actions={settings.documentLanguages.map((language) => (
              <Button
                key={language}
                variant="outline"
                size="sm"
                disabled={download.isPending}
                onClick={() => download.mutate({ document, language })}
              >
                <DownloadIcon aria-hidden />
                {language}
              </Button>
            ))}
          />
        ))}
      </RowList>
    </div>
  )
}

export function PrivacySettingsPage() {
  const settings = usePrivacySettingsData()
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      {settings.isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : settings.error || !settings.data ? (
        <SettingsLoadError
          error={settings.error}
          what={t`as configurações de privacidade`}
          onRetry={() => void settings.refetch()}
          retrying={settings.isFetching}
        />
      ) : (
        <div className="flex flex-col divide-y">
          <SettingsSection
            id="regras"
            title={t`Regras do país`}
            description={t`Vêm do país do laboratório e definem os padrões abaixo.`}
          >
            <CountryRules settings={settings.data} />
          </SettingsSection>
          <SettingsSection
            id="responsavel"
            title={t`Responsável pela privacidade`}
            description={t`Quem responde aos titulares. Aparece no portal do cliente, nos documentos de privacidade e nas exportações de dados.`}
          >
            <OfficerSection
              key={JSON.stringify(settings.data.officer)}
              settings={settings.data}
            />
          </SettingsSection>
          <SettingsSection
            id="aviso"
            title={t`Aviso de privacidade`}
            description={t`O texto que os clientes leem no portal sobre como o laboratório trata dados pessoais.`}
          >
            <NoticeSection
              key={settings.data.notice.updatedAt ?? 'empty'}
              settings={settings.data}
            />
          </SettingsSection>
          <SettingsSection
            id="documentos"
            title={t`Acordo de tratamento e suboperadores`}
            description={t`Os serviços que tratam dados nesta instalação e os modelos do acordo de tratamento, em português, inglês e no idioma do laboratório.`}
          >
            <DocumentsSection settings={settings.data} />
          </SettingsSection>
        </div>
      )}
    </SettingsPage>
  )
}
