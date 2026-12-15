import { t } from '@lingui/core/macro'

export type RetentionYearsResult =
  | { ok: true; years: number | null }
  | { ok: false; error: string }

export function parseRetentionYears(
  raw: string,
  minimumYears: number,
): RetentionYearsResult {
  const text = raw.trim()
  if (text === '') return { ok: true, years: null }
  if (!/^\d{1,3}$/.test(text)) {
    return { ok: false, error: t`Informe um número inteiro de anos.` }
  }
  const years = Number(text)
  if (years < 1 || years > 100) {
    return { ok: false, error: t`Use um prazo entre 1 e 100 anos.` }
  }
  if (years < minimumYears) {
    return {
      ok: false,
      error: t`O prazo mínimo é de ${minimumYears} anos e não pode ser reduzido.`,
    }
  }
  return { ok: true, years }
}

export type OfficerForm = {
  name: string
  title: string
  email: string
  phone: string
}

export type OfficerPayload = {
  name: string | null
  title: string | null
  email: string | null
  phone: string | null
}

export type OfficerFormResult =
  | { ok: true; value: OfficerPayload }
  | { ok: false; field: keyof OfficerForm; error: string }

function blankToNull(value: string): string | null {
  const text = value.trim()
  return text === '' ? null : text
}

export function parseOfficerForm(
  form: OfficerForm,
  required: boolean,
): OfficerFormResult {
  const value = {
    name: blankToNull(form.name),
    title: blankToNull(form.title),
    email: blankToNull(form.email)?.toLowerCase() ?? null,
    phone: blankToNull(form.phone),
  }
  if (value.email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) {
    return { ok: false, field: 'email', error: t`E-mail inválido` }
  }
  if (required && value.name === null && value.title === null) {
    return {
      ok: false,
      field: 'name',
      error: t`Informe o nome ou o cargo do responsável.`,
    }
  }
  if (required && value.email === null && value.phone === null) {
    return {
      ok: false,
      field: 'email',
      error: t`Informe um e-mail ou telefone de contato.`,
    }
  }
  return { ok: true, value }
}

export function officerFormFrom(officer: OfficerPayload): OfficerForm {
  return {
    name: officer.name ?? '',
    title: officer.title ?? '',
    email: officer.email ?? '',
    phone: officer.phone ?? '',
  }
}
