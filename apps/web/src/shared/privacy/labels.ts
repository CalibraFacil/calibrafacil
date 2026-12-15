import { t } from '@lingui/core/macro'
import type {
  DataSubjectRequestKind,
  DataSubjectRequestStatus,
  LegalHoldSubjectKind,
  MarketingBasis,
  MarketingConsentBasis,
  MarketingConsentSource,
  MarketingConsentStatus,
  RetentionBasis,
  RetentionKeptReason,
  RetentionRecordClass,
} from '@calibra-facil/shared/country/privacy-vocabulary'

export function recordClassLabel(recordClass: RetentionRecordClass): string {
  switch (recordClass) {
    case 'calibration_records':
      return t`Registros de calibração e certificados`
    case 'raw_data':
      return t`Dados brutos`
    case 'billing_documents':
      return t`Documentos de cobrança e fiscais`
    case 'quotes':
      return t`Orçamentos`
    case 'service_orders':
      return t`Ordens de serviço`
    case 'customer_contacts':
      return t`Contatos dos clientes`
    case 'audit_trail':
      return t`Trilha de auditoria`
    case 'portal_accounts':
      return t`Contas do portal`
    case 'communications':
      return t`E-mails e notificações`
  }
}

export function recordClassSweepDescription(
  recordClass: RetentionRecordClass,
): string {
  switch (recordClass) {
    case 'quotes':
      return t`Apaga o nome e a evidência de quem aprovou orçamentos decididos.`
    case 'service_orders':
      return t`Apaga o contato copiado em ordens encerradas ou canceladas; a ordem continua.`
    case 'customer_contacts':
      return t`Anonimiza contatos sem atividade no prazo.`
    case 'portal_accounts':
      return t`Remove acessos ao portal sem uso e convites antigos.`
    case 'communications':
      return t`Apaga notificações e o registro de e-mails enviados.`
    case 'calibration_records':
    case 'raw_data':
    case 'billing_documents':
    case 'audit_trail':
      return t`Só é contado no relatório: nunca é alterado nem apagado.`
  }
}

export function retentionBasisLabel(basis: RetentionBasis): string {
  switch (basis) {
    case 'legal_minimum':
      return t`Prazo legal`
    case 'accreditation':
      return t`Acreditação`
    case 'lab_policy':
      return t`Política do laboratório`
    case 'storage_limitation':
      return t`Limitação da guarda`
  }
}

export function marketingBasisLabel(basis: MarketingBasis): string {
  switch (basis) {
    case 'consent':
      return t`Só com consentimento`
    case 'soft_opt_in':
      return t`Consentimento, ou clientes atuais com opção de sair`
    case 'opt_out':
      return t`Permitido até a pessoa se opor`
  }
}

export function consentStatusLabel(status: MarketingConsentStatus): string {
  switch (status) {
    case 'granted':
      return t`Aceitou`
    case 'withdrawn':
      return t`Retirou`
    case 'refused':
      return t`Recusou`
  }
}

export function consentBasisLabel(basis: MarketingConsentBasis): string {
  switch (basis) {
    case 'consent':
      return t`Consentimento`
    case 'existing_customer':
      return t`Cliente atual`
    case 'legitimate_interest':
      return t`Interesse legítimo`
    case 'implied_purchase':
      return t`Implícito: compra recente`
    case 'implied_inquiry':
      return t`Implícito: consulta recente`
  }
}

export function consentSourceLabel(source: MarketingConsentSource): string {
  switch (source) {
    case 'form':
      return t`Formulário`
    case 'portal':
      return t`Portal do cliente`
    case 'email_reply':
      return t`Resposta por e-mail`
    case 'phone':
      return t`Telefone`
    case 'in_person':
      return t`Pessoalmente`
    case 'unsubscribe_link':
      return t`Link de descadastro`
    case 'import':
      return t`Importação`
  }
}

export function keptReasonLabel(reason: RetentionKeptReason): string {
  switch (reason) {
    case 'legal_hold':
      return t`Retenção legal ativa`
    case 'issued_certificates':
      return t`Certificados emitidos são registros regulados`
    case 'issued_billing_documents':
      return t`Documentos de cobrança emitidos têm prazo legal`
    case 'audit_trail':
      return t`A trilha de auditoria não é alterada`
    case 'service_order_record':
      return t`A ordem de serviço faz parte do registro técnico`
    case 'other_laboratories':
      return t`A conta do portal também é usada por outro laboratório`
  }
}

export function recordLabel(record: string): string {
  switch (record) {
    case 'customer_contact':
      return t`Dados do contato`
    case 'service_order_contact_snapshot':
      return t`Contato copiado nas ordens de serviço`
    case 'service_orders':
      return t`Ordens de serviço`
    case 'marketing_consent_records':
      return t`Registros de consentimento`
    case 'audit_trail':
      return t`Entradas da trilha de auditoria`
    case 'issued_certificates':
      return t`Certificados emitidos`
    case 'billing_documents':
      return t`Documentos de cobrança`
    case 'portal_access':
      return t`Acessos ao portal`
    case 'portal_invitations':
      return t`Convites do portal`
    case 'portal_account':
      return t`Conta do portal`
    default:
      return record
  }
}

export function requestKindLabel(kind: DataSubjectRequestKind): string {
  switch (kind) {
    case 'access':
      return t`Acesso`
    case 'export':
      return t`Portabilidade`
    case 'erasure':
      return t`Eliminação`
  }
}

export function requestStatusLabel(status: DataSubjectRequestStatus): string {
  switch (status) {
    case 'received':
      return t`Recebido`
    case 'completed':
      return t`Concluído`
    case 'rejected':
      return t`Recusado`
  }
}

export function holdSubjectKindLabel(kind: LegalHoldSubjectKind): string {
  switch (kind) {
    case 'customer':
      return t`Cliente`
    case 'customer_contact':
      return t`Contato`
    case 'portal_user':
      return t`Usuário do portal`
    case 'service_order':
      return t`Ordem de serviço`
  }
}

export function requestChannelLabel(channel: string | null): string {
  switch (channel) {
    case 'email':
      return t`E-mail`
    case 'portal':
      return t`Portal do cliente`
    case 'phone':
      return t`Telefone`
    case 'letter':
      return t`Carta`
    case 'in_person':
      return t`Pessoalmente`
    default:
      return t`Não informado`
  }
}
