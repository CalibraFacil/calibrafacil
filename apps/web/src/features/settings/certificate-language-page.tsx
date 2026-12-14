import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  CERTIFICATE_FORMAT_LOCALES,
  certificateLanguageTag,
  type CertificateLanguage,
} from '@calibra-facil/shared/certificate-language'
import {
  formatCalendarDate,
  formatNumber,
  withFormatLocale,
} from '@calibra-facil/shared/format'
import { formatCoverageFactorValue } from '@calibra-facil/shared/measurement-report'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Field } from '@calibra-facil/ui/field'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'
import { useHasPermission } from '@/components/permission-gate'
import { PropertiesList, Property } from '@/components/record/properties-list'
import {
  CertificateLanguageSelect,
  certificateLanguageName,
} from '@/features/certificates/certificate-language'
import { useCertificateLanguageData } from '@/features/settings/queries'
import { settingsKeys } from '@/features/settings/keys'

import {
  SettingsFormActions,
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
  useSavedAt,
} from './settings-page'

const PAGE_TITLE = msg`Idioma dos certificados`
const PAGE_DESCRIPTION = msg`Em que idioma o laboratório emite os certificados de calibração. Um cliente pode ter o seu próprio idioma; um certificado já emitido nunca muda de idioma.`

const SAMPLE_DAY = '2026-06-26T00:00:00.000Z'

function formatSamples(language: CertificateLanguage) {
  return withFormatLocale(CERTIFICATE_FORMAT_LOCALES[language], () => ({
    reading: formatNumber(1013.25, { maxDecimals: 1 }),
    coverageFactor: formatCoverageFactorValue(2) ?? '',
    date: formatCalendarDate(SAMPLE_DAY),
  }))
}

export function CertificateLanguageSettingsPage() {
  const { data, isLoading, error, refetch, isRefetching } =
    useCertificateLanguageData()

  if (data) return <CertificateLanguageForm saved={data.language} />

  if (isLoading) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-24 w-full max-w-xl rounded-xl" />
        </div>
      </SettingsPage>
    )
  }

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <SettingsLoadError
        error={error}
        what={t`o idioma dos certificados`}
        onRetry={() => void refetch()}
        retrying={isRefetching}
      />
    </SettingsPage>
  )
}

function CertificateLanguageForm({ saved }: { saved: CertificateLanguage }) {
  const queryClient = useQueryClient()
  const canSave = useHasPermission({ settings: ['update'] })
  const [language, setLanguage] = useState<CertificateLanguage>(saved)
  const [seenSaved, setSeenSaved] = useState(saved)
  if (seenSaved !== saved) {
    setSeenSaved(saved)
    if (language === seenSaved) setLanguage(saved)
  }
  const dirty = language !== saved
  const [savedAt, markSaved] = useSavedAt()
  const samples = formatSamples(language)

  const saveMutation = useMutation({
    mutationFn: (next: CertificateLanguage) =>
      calibraApi.certificateLanguage.update({ body: { language: next } }),
    onSuccess: (result) => {
      queryClient.setQueryData(settingsKeys.certificateLanguage, result)
      markSaved()
      toast.success(t`Idioma dos certificados salvo`)
    },
    onError: (failure) => {
      toast.error(
        failure instanceof Error ? failure.message : t`Erro ao salvar`,
      )
    },
  })

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      {canSave ? null : (
        <Alert variant="info">
          <AlertDescription>
            {t`Só o administrador da organização altera o idioma padrão. Você pode consultar o atual.`}
          </AlertDescription>
        </Alert>
      )}
      <form
        className="flex flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          if (!dirty || saveMutation.isPending) return
          saveMutation.mutate(language)
        }}
      >
        <SettingsSection
          id="idioma-padrao"
          title={t`Idioma padrão`}
          description={t`Vale para os clientes sem idioma próprio (no cadastro do cliente) e é decidido na aprovação: mudar aqui não altera certificados já aprovados.`}
          disabled={!canSave}
        >
          <Field
            label={t`Idioma`}
            description={t`Cada idioma escreve os números e as datas do seu jeito; unidades e símbolos (U, k, ν(eff), SI) são os mesmos em todos.`}
          >
            <CertificateLanguageSelect
              value={language}
              onChange={(next) => {
                if (next) setLanguage(next)
              }}
              disabled={!canSave || saveMutation.isPending}
            />
          </Field>
          <PropertiesList
            title={t`Como sai no certificado`}
            className="max-w-xl"
          >
            <Property label={t`Idioma`}>
              <span lang={certificateLanguageTag(language)}>
                {certificateLanguageName(language)}
              </span>
            </Property>
            <Property
              label={t`Número`}
              detail={t`O separador decimal segue o idioma`}
            >
              <span className="font-mono tabular-nums">
                {samples.reading} hPa
              </span>
            </Property>
            <Property label={t`Fator de abrangência`}>
              <span className="font-mono tabular-nums">
                k = {samples.coverageFactor}
              </span>
            </Property>
            <Property label={t`Data`}>
              <span className="font-mono tabular-nums">{samples.date}</span>
            </Property>
          </PropertiesList>
        </SettingsSection>
        {canSave ? (
          <SettingsFormActions
            dirty={dirty}
            pending={saveMutation.isPending}
            submitLabel={t`Salvar idioma`}
            savedAt={savedAt}
            onDiscard={() => setLanguage(saved)}
          />
        ) : null}
      </form>
    </SettingsPage>
  )
}
