export type EmailDnsRecord = {
  type: string
  name: string
  value: string
  priority?: string
  status?: string
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = source[key]
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return ''
}

export function normalizeEmailDnsRecords(records: unknown): EmailDnsRecord[] {
  if (!Array.isArray(records)) return []

  return records.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return []
    const source = Object.fromEntries(Object.entries(entry))

    const type = readString(source, 'type').toUpperCase()
    const name = readString(source, 'name')
    const value = readString(source, 'value')
    if (!type || !name) return []

    const priority = readString(source, 'priority')
    const status = readString(source, 'status')

    return [
      {
        type,
        name,
        value,
        ...(priority ? { priority } : {}),
        ...(status ? { status } : {}),
      },
    ]
  })
}

export function looksLikeApexDomain(hostname: string): boolean {
  const labels = hostname.trim().toLowerCase().replace(/\.$/, '').split('.')
  if (labels.length < 2) return false

  const isBrazilianSecondLevel =
    labels.length >= 3 &&
    labels[labels.length - 1] === 'br' &&
    labels[labels.length - 2].length <= 3

  return isBrazilianSecondLevel ? labels.length === 3 : labels.length === 2
}

export function suggestSendingSubdomain(hostname: string): string | null {
  const trimmed = hostname.trim().toLowerCase().replace(/\.$/, '')
  if (!trimmed || !looksLikeApexDomain(trimmed)) return null
  return `certificados.${trimmed}`
}
