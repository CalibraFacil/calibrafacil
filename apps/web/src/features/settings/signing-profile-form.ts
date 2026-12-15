import { t } from '@lingui/core/macro'

export type TimestampAuthorityDraft =
  | { ok: true; url: string | null }
  | { ok: false; error: string }

export function parseTimestampAuthorityUrl(
  draft: string,
): TimestampAuthorityDraft {
  const value = draft.trim()
  if (!value) return { ok: true, url: null }
  if (value.length > 500) {
    return { ok: false, error: t`O endereço é longo demais.` }
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return { ok: false, error: t`Informe um endereço completo, como https://…` }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return {
      ok: false,
      error: t`O endereço precisa começar com https:// ou http://`,
    }
  }
  if (url.username || url.password) {
    return { ok: false, error: t`O endereço não pode trazer usuário ou senha.` }
  }
  return { ok: true, url: value }
}
