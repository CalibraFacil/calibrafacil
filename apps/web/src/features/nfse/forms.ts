import { t } from '@lingui/core/macro'
import type {
  NfseImportResponse,
  NfseLinkWarning,
} from '@calibra-facil/contracts'
import {
  NFSE_CANCEL_TEXT_MAX,
  NFSE_CANCEL_TEXT_MIN,
  NFSE_ISS_RETENTION_LABELS,
  NFSE_PDF_UPLOAD_MAX_BYTES,
  NFSE_SERVICE_PLACE_LABELS,
  NFSE_SIMPLES_OPTION_LABELS,
  NFSE_XML_UPLOAD_MAX_BYTES,
  isNfseAccessKey,
  lc116ItemOf,
  normalizeNfseAccessKey,
  type CancelNfseInput,
  type LinkNfseInput,
  type NfseCancelReason,
  type NfseDpsDraft,
  type NfseServicePlace,
  type PrepareNfseInput,
} from '@calibra-facil/schemas'
import { formatCnpj } from '@calibra-facil/shared/cnpj'

/** What a person fills in to link a note issued elsewhere. */
export type LinkNfseForm = {
  accessKey: string
  xml: File | null
  pdf: File | null
}

export type LinkNfseErrors = Partial<Record<keyof LinkNfseForm, string>>

export const EMPTY_LINK_FORM: LinkNfseForm = {
  accessKey: '',
  xml: null,
  pdf: null,
}

/**
 * Checks the link form before any file is read: at least the access key or
 * the XML, a key of the right shape, files within their limits.
 */
export function validateLinkForm(form: LinkNfseForm): LinkNfseErrors {
  const errors: LinkNfseErrors = {}
  const typed = form.accessKey.trim()
  if (typed === '' && !form.xml) {
    errors.accessKey = t`Informe a chave de acesso ou envie o XML da NFS-e`
  } else if (typed !== '' && !isNfseAccessKey(normalizeNfseAccessKey(typed))) {
    errors.accessKey = t`A chave de acesso tem 50 caracteres; confira o que foi digitado`
  }
  if (form.xml && form.xml.size > NFSE_XML_UPLOAD_MAX_BYTES) {
    errors.xml = t`O XML da NFS-e tem no máximo 512 KB`
  }
  if (form.pdf && form.pdf.size > NFSE_PDF_UPLOAD_MAX_BYTES) {
    errors.pdf = t`O PDF do DANFSe tem no máximo 2 MB`
  }
  return errors
}

/** The file's bytes as base64, as the API takes them. */
export function fileToBase64(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      resolve(result.split(',')[1] ?? '')
    }
    reader.onerror = () => reject(new Error(t`Não foi possível ler o arquivo`))
    reader.readAsDataURL(file)
  })
}

/** The link payload; reads the chosen files. */
export async function buildLinkPayload(
  billingDocumentId: number,
  form: LinkNfseForm,
): Promise<LinkNfseInput> {
  const typed = form.accessKey.trim()
  return {
    billingDocumentId,
    accessKey: typed === '' ? null : normalizeNfseAccessKey(typed),
    xmlBase64: form.xml ? await fileToBase64(form.xml) : null,
    pdfBase64: form.pdf ? await fileToBase64(form.pdf) : null,
  }
}

/** What a warning of the link means, in the words shown after it. */
export function linkWarningText(warning: NfseLinkWarning): string {
  switch (warning) {
    case 'customer_differs':
      return t`O tomador da nota é diferente do cliente deste documento.`
    case 'amount_differs':
      return t`O valor do serviço na nota é diferente do total deste documento.`
    case 'not_verified':
      return t`A nota ainda não foi conferida no sistema nacional.`
  }
}

/**
 * What the import found, in one sentence: the state of the note in the
 * national system and whether the record changed.
 */
export function importResultText(result: NfseImportResponse['result']): string {
  if (result.remoteState === 'canceled') {
    return t`O sistema nacional informa que esta NFS-e foi cancelada. O registro foi atualizado.`
  }
  if (result.remoteState === 'substituted') {
    return t`O sistema nacional informa que esta NFS-e foi substituída por outra. O registro foi atualizado.`
  }
  const changed =
    result.updatedFields.length > 0
      ? t`NFS-e conferida: os dados do registro foram atualizados com os da nota.`
      : t`NFS-e conferida: o registro confere com a nota.`
  return result.remoteState === null
    ? t`${changed} Os eventos da nota não puderam ser lidos; confira se ela não foi cancelada.`
    : changed
}

/** The 50 characters of a key in groups of four, as the DANFSe prints them. */
export function formatAccessKey(accessKey: string): string {
  return accessKey.replace(/(.{4})(?=.)/g, '$1 ')
}

// ---------------------------------------------------------------------------
// Issuing
// ---------------------------------------------------------------------------

/** What a person states before the drafts are prepared. Nothing is preselected. */
export type IssueNfseForm = {
  servicePlace: NfseServicePlace | ''
  /** `AAAA-MM-DD`, as a date input gives it. */
  competenceDate: string
}

export type IssueNfseErrors = Partial<Record<keyof IssueNfseForm, string>>

export const EMPTY_ISSUE_FORM: IssueNfseForm = {
  servicePlace: '',
  competenceDate: '',
}

/** `today` is the civil day (`AAAA-MM-DD`): the service cannot be in the future. */
export function validateIssueForm(
  form: IssueNfseForm,
  today: string,
): IssueNfseErrors {
  const errors: IssueNfseErrors = {}
  if (form.servicePlace === '') {
    errors.servicePlace = t`Informe onde o serviço foi prestado`
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.competenceDate)) {
    errors.competenceDate = t`Informe a data em que o serviço foi concluído`
  } else if (form.competenceDate > today) {
    errors.competenceDate = t`A data do serviço não pode ser futura`
  }
  return errors
}

/** The prepare payload of a form that passed {@link validateIssueForm}. */
export function buildPreparePayload(
  billingDocumentId: number,
  form: IssueNfseForm,
): PrepareNfseInput | null {
  if (form.servicePlace === '') return null
  return {
    billingDocumentId,
    servicePlace: form.servicePlace,
    competenceDate: form.competenceDate,
  }
}

export type CancelNfseForm = { reason: NfseCancelReason | ''; text: string }

export type CancelNfseErrors = Partial<Record<keyof CancelNfseForm, string>>

export const EMPTY_CANCEL_FORM: CancelNfseForm = { reason: '', text: '' }

export function validateCancelForm(form: CancelNfseForm): CancelNfseErrors {
  const errors: CancelNfseErrors = {}
  if (form.reason === '') errors.reason = t`Escolha o motivo do cancelamento`
  const length = form.text.trim().length
  if (length < NFSE_CANCEL_TEXT_MIN) {
    errors.text = t`Explique o motivo com pelo menos 15 caracteres`
  } else if (length > NFSE_CANCEL_TEXT_MAX) {
    errors.text = t`A explicação tem no máximo 255 caracteres`
  }
  return errors
}

export function buildCancelPayload(
  form: CancelNfseForm,
): CancelNfseInput | null {
  if (form.reason === '') return null
  return { reason: form.reason, text: form.text.trim() }
}

/** `AAAA-MM-DD` as `DD/MM/AAAA`. */
function formatDay(day: string): string {
  const [year, month, date] = day.split('-')
  return year && month && date ? `${date}/${month}/${year}` : day
}

/** Basis points as a percentage with two decimals (`200` → `2,00%`). */
export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(2).replace('.', ',')}%`
}

function formatTaxId(taxId: string): string {
  const digits = taxId.replace(/\D/g, '')
  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  }
  return formatCnpj(taxId)
}

export type DraftPreviewSection = {
  title: string
  rows: Array<{ label: string; value: string }>
}

/**
 * The declaration of a draft as the person reads it before confirming: every
 * value that will be in the DPS, grouped as the note groups them. A value the
 * declaration leaves out is said to be left out, not hidden.
 */
export function draftPreview(
  draft: NfseDpsDraft,
  formatMoney: (cents: number) => string,
): DraftPreviewSection[] {
  const { provider, customer, service, amounts, iss } = draft
  const address = customer.address
  const net = amounts.serviceCents - amounts.unconditionalDiscountCents
  const code = service.nationalTaxCode
  const lc116 = lc116ItemOf(code)

  return [
    {
      title: t`Prestador`,
      rows: [
        { label: t`CNPJ`, value: formatCnpj(provider.cnpj) },
        ...(provider.legalName
          ? [{ label: t`Razão social`, value: provider.legalName }]
          : []),
        {
          label: t`Município`,
          value: provider.municipalityName ?? provider.municipalityCode,
        },
        {
          label: t`Inscrição municipal`,
          value: provider.municipalRegistration ?? t`Não informada na nota`,
        },
        {
          label: t`Simples Nacional`,
          value: NFSE_SIMPLES_OPTION_LABELS[provider.simplesOption],
        },
      ],
    },
    {
      title: t`Tomador`,
      rows: [
        { label: t`CNPJ ou CPF`, value: formatTaxId(customer.taxId) },
        { label: t`Nome`, value: customer.name },
        {
          label: t`Endereço`,
          value: address
            ? [
                `${address.street}, ${address.number}`,
                address.complement,
                address.neighbourhood,
                address.municipalityName ?? address.municipalityCode,
                address.cep,
              ]
                .filter(Boolean)
                .join(' · ')
            : t`Não informado na nota (o cadastro do cliente está incompleto)`,
        },
      ],
    },
    {
      title: t`Serviço`,
      rows: [
        {
          label: t`Local da prestação`,
          value: `${NFSE_SERVICE_PLACE_LABELS[draft.servicePlace]} · ${
            service.placeMunicipalityName ?? service.placeMunicipalityCode
          }`,
        },
        { label: t`Data do serviço`, value: formatDay(draft.competenceDate) },
        {
          label: t`Código de tributação nacional`,
          value: lc116 ? t`${code} (item ${lc116} da LC 116)` : code,
        },
        ...(service.municipalTaxCode
          ? [
              {
                label: t`Código de tributação municipal`,
                value: service.municipalTaxCode,
              },
            ]
          : []),
        ...(service.nbsCode ? [{ label: t`NBS`, value: service.nbsCode }] : []),
        { label: t`Descrição`, value: service.description },
      ],
    },
    {
      title: t`Valores`,
      rows: [
        {
          label: t`Valor do serviço`,
          value: formatMoney(amounts.serviceCents),
        },
        ...(amounts.unconditionalDiscountCents > 0
          ? [
              {
                label: t`Desconto incondicionado`,
                value: formatMoney(amounts.unconditionalDiscountCents),
              },
              { label: t`Valor líquido`, value: formatMoney(net) },
            ]
          : []),
        {
          label: t`ISS`,
          value:
            iss.rateBps !== null && iss.retention === 'retained_by_customer'
              ? `${NFSE_ISS_RETENTION_LABELS[iss.retention]} · ${formatBps(iss.rateBps)}`
              : NFSE_ISS_RETENTION_LABELS[iss.retention],
        },
        {
          label: t`Tributos aproximados`,
          value:
            draft.approximateTaxBps !== null &&
            provider.simplesOption === 'me_epp'
              ? formatBps(draft.approximateTaxBps)
              : t`Não informados na nota`,
        },
      ],
    },
  ]
}
