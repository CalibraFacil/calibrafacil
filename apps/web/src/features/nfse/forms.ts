import { t } from '@lingui/core/macro'
import type {
  NfseDocument,
  NfseImportResponse,
  NfseIssueCheckResponse,
  NfseLinkWarning,
} from '@calibra-facil/contracts'
import {
  NFSE_CANCEL_TEXT_MAX,
  NFSE_CANCEL_TEXT_MIN,
  NFSE_CLOSE_HELD_REASON_MAX,
  NFSE_CLOSE_HELD_REASON_MIN,
  NFSE_IBSCBS_GAP_LABELS,
  NFSE_IBSCBS_SIMPLES_REGIME_LABELS,
  NFSE_ISS_RETENTION_LABELS,
  NFSE_PDF_UPLOAD_MAX_BYTES,
  NFSE_SERVICE_PLACE_LABELS,
  NFSE_SIMPLES_ACTIVITY_LABELS,
  NFSE_SIMPLES_OPTION_LABELS,
  NFSE_XML_UPLOAD_MAX_BYTES,
  isNfseAccessKey,
  lc116ItemOf,
  nfseCompetenceRequiresIbsCbs,
  nfseIbsCbsAddsToTotal,
  normalizeNfseAccessKey,
  type CancelNfseInput,
  type CloseHeldNfseInput,
  type ConfirmNfseInput,
  type LinkNfseInput,
  type NfseCancelReason,
  type NfseDocumentStatus,
  type NfseDpsDraft,
  type NfseIbsCbsGap,
  type NfseServicePlace,
  type PrepareNfseInput,
} from '@calibra-facil/schemas'
import { formatCnpj } from '@calibra-facil/shared/cnpj'
import { formatLocale } from '@calibra-facil/shared/format'

import { formatNationalTaxCode } from '@/features/settings/nfse/forms'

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

export function linkWarningText(warning: NfseLinkWarning): string {
  switch (warning) {
    case 'customer_differs':
      return t`O tomador da nota é diferente do cliente deste documento.`
    case 'amount_differs':
      return t`O valor do serviço na nota é diferente do total deste documento.`
    case 'not_verified':
      return t`A nota ainda não foi conferida no sistema nacional.`
    case 'signature_not_verified':
      return t`A assinatura do XML enviado não pôde ser verificada. A nota fica guardada, mas só aparece no portal do cliente depois de conferida no sistema nacional.`
  }
}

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

export function formatAccessKey(accessKey: string): string {
  return accessKey.replace(/(.{4})(?=.)/g, '$1 ')
}

export type IssueNfseForm = {
  servicePlace: NfseServicePlace | ''
  competenceDate: string
}

export type IssueNfseErrors = Partial<Record<keyof IssueNfseForm, string>>

export const EMPTY_ISSUE_FORM: IssueNfseForm = {
  servicePlace: '',
  competenceDate: '',
}

export type IssueIbsCbsCheck = NfseIssueCheckResponse['ibsCbs']

export function ibsCbsGapsFor(
  check: IssueIbsCbsCheck | undefined,
  servicePlace: NfseServicePlace | '',
): NfseIbsCbsGap[] {
  if (!check || servicePlace === '') return []
  return servicePlace === 'provider' ? check.gapsAtLab : check.gapsOnSite
}

export function ibsCbsIncompleteText(gaps: readonly NfseIbsCbsGap[]): string {
  const missing = gaps.map((gap) => NFSE_IBSCBS_GAP_LABELS[gap]).join('; ')
  return t`Para serviços concluídos a partir de 01/01/2027, a NFS-e precisa declarar IBS e CBS, e faltam dados para isso: ${missing}. Complete-os em Configurações → NFS-e, ou emita a nota pelo Emissor Nacional e depois use "Vincular NFS-e" neste documento.`
}

export function competenceDateError(
  form: IssueNfseForm,
  ibsCbs: IssueIbsCbsCheck | undefined,
): string | undefined {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(form.competenceDate) ||
    !nfseCompetenceRequiresIbsCbs(form.competenceDate)
  ) {
    return undefined
  }
  const gaps = ibsCbsGapsFor(ibsCbs, form.servicePlace)
  return gaps.length > 0 ? ibsCbsIncompleteText(gaps) : undefined
}

export function ibsCbsNoticeFor(
  ibsCbs: IssueIbsCbsCheck | undefined,
  today: string,
): string | undefined {
  if (!ibsCbs || !nfseCompetenceRequiresIbsCbs(today)) return undefined
  if (ibsCbs.gapsAtLab.length === 0 || ibsCbs.gapsOnSite.length === 0) {
    return undefined
  }
  return ibsCbsIncompleteText(ibsCbs.gapsAtLab)
}

export function validateIssueForm(
  form: IssueNfseForm,
  today: string,
  ibsCbs?: IssueIbsCbsCheck,
): IssueNfseErrors {
  const errors: IssueNfseErrors = {}
  if (form.servicePlace === '') {
    errors.servicePlace = t`Informe onde o serviço foi prestado`
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.competenceDate)) {
    errors.competenceDate = t`Informe a data em que o serviço foi concluído`
  } else if (form.competenceDate > today) {
    errors.competenceDate = t`A data do serviço não pode ser futura`
  } else {
    const ibsCbsError = competenceDateError(form, ibsCbs)
    if (ibsCbsError) errors.competenceDate = ibsCbsError
  }
  return errors
}

export function draftAddsIbsCbsToTotal(draft: NfseDpsDraft): boolean {
  return (
    draft.ibsCbs !== null &&
    draft.provider.simplesOption === 'me_epp' &&
    nfseIbsCbsAddsToTotal(draft.provider.ibsCbsSimplesRegime)
  )
}

export function ibsCbsOnTopText(
  draft: NfseDpsDraft,
  formatMoney: (cents: number) => string,
): string {
  const billed = formatMoney(
    draft.amounts.serviceCents - draft.amounts.unconditionalDiscountCents,
  )
  return draft.provider.ibsCbsSimplesRegime === 'cbs_inside_ibs_regular'
    ? t`O documento de cobrança cobra ${billed}. Nesta nota o IBS é pago fora do Simples Nacional e soma-se a esse valor: o total da nota será ${billed} mais o IBS, que o sistema nacional calcula na autorização. O cliente passa a dever mais que o valor cobrado. O sistema não altera a cobrança: se for o caso, ajuste-a depois de ver o total na nota.`
    : t`O documento de cobrança cobra ${billed}. Nesta nota o IBS e a CBS são pagos fora do Simples Nacional e somam-se a esse valor: o total da nota será ${billed} mais o IBS e a CBS, que o sistema nacional calcula na autorização. O cliente passa a dever mais que o valor cobrado. O sistema não altera a cobrança: se for o caso, ajuste-a depois de ver o total na nota.`
}

export function buildConfirmPayload(
  draft: NfseDpsDraft,
  acceptedOnTop: boolean,
): ConfirmNfseInput | null {
  if (!draftAddsIbsCbsToTotal(draft)) return {}
  return acceptedOnTop ? { acceptIbsCbsOnTop: true } : null
}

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

export function validateCloseHeldReason(reason: string): string | undefined {
  const length = reason.trim().length
  if (length < NFSE_CLOSE_HELD_REASON_MIN) {
    return t`Explique por que o registro está sendo encerrado, com pelo menos 15 caracteres`
  }
  if (length > NFSE_CLOSE_HELD_REASON_MAX) {
    return t`A explicação tem no máximo 500 caracteres`
  }
  return undefined
}

export function buildCloseHeldPayload(reason: string): CloseHeldNfseInput {
  return { reason: reason.trim() }
}

function formatDay(day: string): string {
  const [year, month, date] = day.split('-')
  return year && month && date ? `${date}/${month}/${year}` : day
}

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
  id: 'provider' | 'customer' | 'service' | 'amounts' | 'ibs_cbs'
  title: string
  rows: Array<{
    label: string
    value: string
    missing?: boolean
    emphasis?: boolean
  }>
}

export function draftPreview(
  draft: NfseDpsDraft,
  formatMoney: (cents: number) => string,
): DraftPreviewSection[] {
  const { provider, customer, service, amounts, iss } = draft
  const address = customer.address
  const net = amounts.serviceCents - amounts.unconditionalDiscountCents
  const code = formatNationalTaxCode(service.nationalTaxCode)
  const lc116 = lc116ItemOf(service.nationalTaxCode)

  return [
    {
      id: 'provider',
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
      id: 'customer',
      title: t`Tomador`,
      rows: [
        { label: t`CNPJ ou CPF`, value: formatTaxId(customer.taxId) },
        { label: t`Nome`, value: customer.name },
        address
          ? {
              label: t`Endereço`,
              value: [
                `${address.street}, ${address.number}`,
                address.complement,
                address.neighbourhood,
                address.municipalityName ?? address.municipalityCode,
                address.cep,
              ]
                .filter(Boolean)
                .join(' · '),
            }
          : {
              label: t`Endereço`,
              value: t`Não informado na nota (o cadastro do cliente está incompleto)`,
              missing: true,
            },
      ],
    },
    {
      id: 'service',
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
          value: lc116 ? t`${code} (item ${lc116} da lista de serviços)` : code,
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
      id: 'amounts',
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
              {
                label: t`Valor líquido`,
                value: formatMoney(net),
                emphasis: true,
              },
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
    ...ibsCbsPreview(draft),
  ]
}

function ibsCbsPreview(draft: NfseDpsDraft): DraftPreviewSection[] {
  const declared = draft.ibsCbs
  if (!declared) return []
  const regime = draft.provider.ibsCbsSimplesRegime
  const activity = draft.service.simplesActivityCode
  return [
    {
      id: 'ibs_cbs',
      title: t`IBS e CBS`,
      rows: [
        ...(regime
          ? [
              {
                label: t`Forma de pagar no Simples`,
                value: NFSE_IBSCBS_SIMPLES_REGIME_LABELS[regime],
              },
            ]
          : []),
        ...(activity
          ? [
              {
                label: t`Atividade do Simples`,
                value: `${activity} · ${NFSE_SIMPLES_ACTIVITY_LABELS[activity]}`,
              },
            ]
          : []),
        { label: t`Indicador da operação`, value: declared.operationCode },
        {
          label: t`Situação e classificação`,
          value: `${declared.cst} / ${declared.classCode}`,
        },
        {
          label: t`Valores`,
          value: t`Calculados pelo sistema nacional na autorização`,
        },
      ],
    },
  ]
}

export function draftNetCents(draft: NfseDpsDraft): number {
  return draft.amounts.serviceCents - draft.amounts.unconditionalDiscountCents
}

export type BlockerFix =
  | { kind: 'settings'; hash: string }
  | { kind: 'customer' }
  | { kind: 'erp' }

export const IBSCBS_INCOMPLETE_BLOCKER = 'ibscbs_settings_incomplete'

const SETTINGS_FIX: Record<string, string> = {
  profile_missing: 'identificacao-fiscal',
  emitter_cnpj_missing: 'identificacao-fiscal',
  provider_cnpj_invalid: 'identificacao-fiscal',
  provider_municipality_unknown: 'identificacao-fiscal',
  provider_not_in_simples: 'regime-tributario',
  simples_regime_missing: 'regime-tributario',
  ibscbs_simples_regime_missing: 'regime-tributario',
  ibscbs_settings_incomplete: 'codigos-fiscais',
  competence_requires_ibscbs: 'codigos-fiscais',
  nbs_required_with_ibscbs: 'codigos-fiscais',
  ibscbs_operation_invalid: 'codigos-fiscais',
  ibscbs_classification_invalid: 'codigos-fiscais',
  simples_activity_missing: 'codigos-fiscais',
  simples_activity_mismatch: 'codigos-fiscais',
  certificate_missing: 'certificado-digital',
  certificate_refused: 'certificado-digital',
  production_not_enabled: 'emissao',
  series_out_of_range: 'emissao',
  lines_without_codes: 'codigos-fiscais',
  national_tax_code_invalid: 'codigos-fiscais',
  retention_rate_missing: 'codigos-fiscais',
  retention_not_allowed_for_mei: 'codigos-fiscais',
  retention_outside_incidence: 'codigos-fiscais',
}

const CUSTOMER_FIX = new Set([
  'customer_tax_id_invalid',
  'customer_name_missing',
  'customer_address_incomplete',
  'customer_address_required_for_retention',
  'place_municipality_unknown',
])

export function blockerFix(code: string): BlockerFix | null {
  if (code === 'erp_issues_notes') return { kind: 'erp' }
  if (CUSTOMER_FIX.has(code)) return { kind: 'customer' }
  const hash = SETTINGS_FIX[code]
  return hash ? { kind: 'settings', hash } : null
}

export function blockerFixLabel(fix: BlockerFix): string {
  switch (fix.kind) {
    case 'settings':
      return t`Abrir as configurações da NFS-e`
    case 'customer':
      return t`Abrir o cadastro do cliente`
    case 'erp':
      return t`Abrir a integração financeira`
  }
}

export const ERP_BLOCKER = 'erp_issues_notes'
export const LINES_HELD_BLOCKER = 'nothing_to_invoice'

export type NoteSituation =
  | 'draft'
  | 'waiting'
  | 'no_answer'
  | 'held'
  | 'authorized'
  | 'rejected'
  | 'closed_without_note'
  | 'canceled'
  | 'substituted'

export function noteSituation(
  note: Pick<
    NfseDocument,
    'status' | 'lastError' | 'heldNoteAccessKey' | 'rejections'
  >,
): NoteSituation {
  switch (note.status) {
    case 'DRAFT':
      return 'draft'
    case 'SENT':
      if (note.heldNoteAccessKey) return 'held'
      return note.lastError ? 'no_answer' : 'waiting'
    case 'AUTHORIZED':
      return 'authorized'
    case 'REJECTED':
      return note.rejections.length > 0 &&
        note.rejections.every((rejection) => rejection.code === '')
        ? 'closed_without_note'
        : 'rejected'
    case 'CANCELED':
      return 'canceled'
    case 'SUBSTITUTED':
      return 'substituted'
  }
}

export function noteTitle(
  note: Pick<NfseDocument, 'nfseNumber' | 'status' | 'dpsSeries' | 'dpsNumber'>,
): string {
  const number = note.nfseNumber
  if (number) return t`NFS-e nº ${number}`
  if (note.status === 'DRAFT') return t`NFS-e em rascunho`
  if (note.dpsSeries !== null && note.dpsNumber !== null) {
    const series = note.dpsSeries
    const dpsNumber = note.dpsNumber
    return t`Declaração ${series}-${dpsNumber}`
  }
  return t`NFS-e sem número`
}

export function statusDescription(status: NfseDocumentStatus): string {
  switch (status) {
    case 'DRAFT':
      return t`Preparada e ainda não enviada. Confira a declaração e confirme para emitir.`
    case 'SENT':
      return t`A declaração foi assinada e enviada. A nota só existe quando o sistema nacional autorizar.`
    case 'AUTHORIZED':
      return t`A nota existe no sistema nacional. O XML é o documento fiscal.`
    case 'REJECTED':
      return t`Nenhuma nota foi criada. As linhas do documento estão livres para uma nova declaração.`
    case 'CANCELED':
      return t`A nota deixou de valer. As linhas dela podem entrar em outra nota.`
    case 'SUBSTITUTED':
      return t`A nota foi trocada por outra, que cobre o mesmo serviço.`
  }
}

type SendStageId = 'signed' | 'sent' | 'answer'

export type SendStage = {
  id: SendStageId
  label: string
  detail?: string
  state: 'done' | 'current' | 'blocked' | 'todo'
}

export function sendStages(
  note: Pick<
    NfseDocument,
    | 'status'
    | 'dpsSeries'
    | 'dpsNumber'
    | 'sendAttempts'
    | 'lastError'
    | 'heldNoteAccessKey'
    | 'rejections'
  >,
): SendStage[] {
  const situation = noteSituation(note)
  const series = note.dpsSeries
  const dpsNumber = note.dpsNumber
  const attempts = note.sendAttempts
  const queued = situation === 'waiting' && attempts === 0
  const answer: SendStage['state'] =
    situation === 'authorized'
      ? 'done'
      : situation === 'waiting'
        ? queued
          ? 'todo'
          : 'current'
        : 'blocked'
  return [
    {
      id: 'signed',
      label:
        series !== null && dpsNumber !== null
          ? t`Numerada e assinada: série ${series}, número ${dpsNumber}`
          : t`Numerada e assinada`,
      state: 'done',
    },
    {
      id: 'sent',
      label:
        attempts > 1
          ? t`Enviada ao sistema nacional (${attempts} tentativas)`
          : t`Enviada ao sistema nacional`,
      detail: queued ? t`Na fila de envio` : undefined,
      state: queued ? 'current' : 'done',
    },
    {
      id: 'answer',
      label:
        situation === 'authorized'
          ? t`Autorizada`
          : situation === 'rejected'
            ? t`Recusada pelo sistema nacional`
            : situation === 'no_answer'
              ? t`Envio não concluído`
              : situation === 'held'
                ? t`O número pertence a outra nota`
                : t`Resposta do sistema nacional`,
      detail: answer === 'current' ? t`Aguardando a resposta` : undefined,
      state: answer,
    },
  ]
}

export function notesSummary(
  notes: ReadonlyArray<Pick<NfseDocument, 'status'>>,
  label: (status: NfseDocumentStatus) => string,
): string | null {
  if (notes.length < 2) return null
  const counts = new Map<NfseDocumentStatus, number>()
  for (const note of notes) {
    counts.set(note.status, (counts.get(note.status) ?? 0) + 1)
  }
  const parts = [...counts.entries()].map(
    ([status, count]) =>
      `${label(status).toLocaleLowerCase(formatLocale())}: ${count}`,
  )
  const total = notes.length
  const breakdown = parts.join(', ')
  return t`${total} notas (${breakdown})`
}

export function accessKeyProgress(input: string): {
  length: number
  valid: boolean
} {
  const key = normalizeNfseAccessKey(input.trim())
  return { length: key.length, valid: isNfseAccessKey(key) }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function textLength(text: string): number {
  return text.trim().length
}
