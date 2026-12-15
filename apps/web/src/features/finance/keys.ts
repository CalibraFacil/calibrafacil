export const financeKeys = {
  all: ['finance'] as const,
  overview: ['finance', 'overview'] as const,
  documents: ['finance', 'documents'] as const,
  documentSearch: (search: string) => ['finance', 'documents', search] as const,
  documentDetail: (id: string | number) =>
    ['finance', 'documents', String(id)] as const,
  documentEInvoice: (id: string | number) =>
    ['finance', 'documents', String(id), 'einvoice'] as const,
  documentCredit: (id: string | number) =>
    ['finance', 'documents', String(id), 'credit'] as const,
  creditNotes: ['finance', 'credit-notes'] as const,
  creditNoteList: (filters: string) =>
    ['finance', 'credit-notes', 'list', filters] as const,
  creditNoteDetail: (id: string | number) =>
    ['finance', 'credit-notes', String(id)] as const,
  creditNoteEInvoice: (id: string | number) =>
    ['finance', 'credit-notes', String(id), 'einvoice'] as const,
  eligibleJobs: (mode: string, search: string) =>
    ['finance', 'documents', 'eligible-jobs', mode, search] as const,
  contracts: ['finance', 'contracts'] as const,
  contractSearch: (search: string) => ['finance', 'contracts', search] as const,
  contractDetail: (id: string | number) =>
    ['finance', 'contracts', String(id)] as const,
  contractFormCustomers: ['finance', 'contract-form', 'customers'] as const,
  contractFormServices: ['finance', 'contract-form', 'services'] as const,
  automaticSendRules: ['finance', 'automatic-send-rules'] as const,
  certificateReleasePolicies: [
    'finance',
    'certificate-release-policies',
  ] as const,
  receipts: ['finance', 'receipts'] as const,
  taxSettings: ['finance', 'tax-settings'] as const,
  erp: ['finance', 'erp'] as const,
  billingReadiness: ['finance', 'billing-readiness'] as const,
  billingReadinessFor: (status: string | null | undefined) =>
    ['finance', 'billing-readiness', status ?? 'all'] as const,
  cashForecast: ['finance', 'cash-forecast'] as const,
  marginDashboards: ['finance', 'margin-dashboards'] as const,
  operationsToCash: ['finance', 'operations-to-cash'] as const,
  revenueLeakage: ['finance', 'revenue-leakage'] as const,
  certificateRelease: (calibrationJobId: string | number) =>
    ['finance', 'certificate-release', calibrationJobId] as const,
}
