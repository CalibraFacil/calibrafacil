import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  CERTIFICATE_LANGUAGE_NAMES,
  CERTIFICATE_LANGUAGES,
  certificateLanguageTag,
  isCertificateLanguage,
  type CertificateLanguage,
} from '@calibra-facil/shared/certificate-language'
import type { JobCertificateLanguage } from '@calibra-facil/contracts'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

export function certificateLanguageName(language: CertificateLanguage): string {
  return CERTIFICATE_LANGUAGE_NAMES[language]
}

function certificateLanguageSourceNote(
  source: JobCertificateLanguage['source'],
): string {
  switch (source) {
    case 'frozen':
      return t`definido na aprovação`
    case 'job':
      return t`escolhido para esta calibração`
    case 'customer':
      return t`preferência do cliente`
    case 'laboratory':
      return t`padrão do laboratório`
  }
}

export function CertificateLanguageNote({
  value,
}: {
  value: JobCertificateLanguage
}) {
  const name = certificateLanguageName(value.language)
  const source = certificateLanguageSourceNote(value.source)
  return (
    <p className="text-pretty text-muted-foreground text-sm">
      <Trans>
        Idioma do certificado:{' '}
        <span lang={certificateLanguageTag(value.language)}>{name}</span> (
        {source}).
      </Trans>
    </p>
  )
}

const INHERIT = 'inherit'

export function CertificateLanguageSelect({
  id,
  value,
  onChange,
  inheritLabel,
  disabled,
  'aria-describedby': describedBy,
}: {
  id?: string
  value: CertificateLanguage | null
  onChange: (language: CertificateLanguage | null) => void
  inheritLabel?: string
  disabled?: boolean
  'aria-describedby'?: string
}) {
  const selected = value ?? (inheritLabel ? INHERIT : CERTIFICATE_LANGUAGES[0])
  return (
    <Select
      value={selected}
      disabled={disabled}
      onValueChange={(next) => {
        if (next === INHERIT) onChange(null)
        else if (isCertificateLanguage(next)) onChange(next)
      }}
    >
      <SelectTrigger id={id} aria-describedby={describedBy}>
        {value ? certificateLanguageName(value) : (inheritLabel ?? '')}
      </SelectTrigger>
      <SelectContent>
        {inheritLabel ? (
          <SelectItem value={INHERIT}>{inheritLabel}</SelectItem>
        ) : null}
        {CERTIFICATE_LANGUAGES.map((language) => (
          <SelectItem
            key={language}
            value={language}
            lang={certificateLanguageTag(language)}
          >
            {certificateLanguageName(language)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
