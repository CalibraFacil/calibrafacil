import { t } from '@lingui/core/macro'
import type {
  NfseImportResponse,
  NfseLinkWarning,
} from '@calibra-facil/contracts'
import {
  NFSE_PDF_UPLOAD_MAX_BYTES,
  NFSE_XML_UPLOAD_MAX_BYTES,
  isNfseAccessKey,
  normalizeNfseAccessKey,
  type LinkNfseInput,
} from '@calibra-facil/schemas'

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
