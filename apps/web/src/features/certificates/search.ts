import { validatePeekSearch } from '@/components/list/peek-search'

/**
 * The certificate register's views (spec §3.5): the certificates the jobs
 * list returns as APPROVED (issued; a withdrawn one is still APPROVED, the
 * withdrawal is an event of its certificate) and as SUPERSEDED (replaced by
 * an issued rectification).
 */
export const CERTIFICATE_TABS = ['issued', 'superseded'] as const
export type CertificateTab = (typeof CERTIFICATE_TABS)[number]

export const CERTIFICATE_TAB_STATUS = {
  issued: 'APPROVED',
  superseded: 'SUPERSEDED',
} as const satisfies Record<CertificateTab, 'APPROVED' | 'SUPERSEDED'>

function isCertificateTab(value: unknown): value is CertificateTab {
  return CERTIFICATE_TABS.some((tab) => tab === value)
}

export type CertificatesSearch = {
  tab?: CertificateTab
  query?: string
  page?: number
  peek?: string
}

/**
 * `validateSearch` of `/dashboard/certificates`: the view (`tab`, default
 * issued), the search text (`query`, a certificate or calibration number),
 * the page and the peeked record. Anything else is dropped; a bad value reads
 * as its default.
 */
export function validateCertificatesSearch(
  search: Record<string, unknown>,
): CertificatesSearch {
  const result: CertificatesSearch = {}
  if (isCertificateTab(search.tab) && search.tab !== 'issued') {
    result.tab = search.tab
  }
  if (typeof search.query === 'string' && search.query.trim()) {
    result.query = search.query.trim().slice(0, 120)
  }
  const page = Number(search.page)
  if (Number.isSafeInteger(page) && page > 1) result.page = page
  return validatePeekSearch({ ...result, peek: search.peek })
}
