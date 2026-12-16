import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import type { LabNotificationContent } from '@calibra-facil/contracts/notification-content'
import {
  formatCalendarDate,
  formatInstant,
  formatMoney,
  formatNumber,
} from '@calibra-facil/shared/format'
import { quantityKindLabelPt } from '@calibra-facil/shared/scope-compliance'

export type NotificationText = { title: string; message: string }

type NcKind = Extract<LabNotificationContent, { key: 'nc.created' }>['ncKind']
type ChainBreakKind = Extract<
  LabNotificationContent,
  { key: 'audit_chain.broken' }
>['kind']
type LapseContent = Extract<
  LabNotificationContent,
  { key: 'job.signing_certificate_lapsed' }
>

const NC_KIND_LABELS: Record<NcKind, MessageDescriptor> = {
  work: msg({ message: 'trabalho', context: 'non-conformity kind' }),
  equipment: msg({ message: 'equipamento', context: 'non-conformity kind' }),
  documentation: msg({
    message: 'documentação',
    context: 'non-conformity kind',
  }),
  out_of_tolerance: msg({
    message: 'fora de tolerância',
    context: 'non-conformity kind',
  }),
}

const CHAIN_BREAK_LABELS: Record<ChainBreakKind, MessageDescriptor> = {
  row_hash_mismatch: msg`um registro foi alterado depois de gravado`,
  prev_hash_mismatch: msg`o encadeamento entre dois registros não confere`,
  sequence_gap: msg`há um registro removido da sequência`,
  unchained_row: msg`há um registro que nunca foi encadeado`,
  checkpoint_missing: msg`registros verificados anteriormente foram removidos do fim da trilha`,
  checkpoint_mismatch: msg`um registro verificado anteriormente foi alterado ou substituído`,
}

function daysPhrase(count: number): string {
  return plural(count, { 0: '0 dias', one: '# dia', other: '# dias' })
}

function someone(name: string | null): string {
  return name ?? t`Um usuário`
}

function aTechnician(name: string | null): string {
  return name ?? t`um técnico`
}

function day(value: string): string {
  return formatCalendarDate(value)
}

function visitDay(value: string | null): string {
  return value ? formatInstant(value, 'date') : t`data a confirmar`
}

function lapseText(content: LapseContent): string {
  const jobCode = content.jobCode
  if (content.lapse === 'master_key_missing') {
    return t`O certificado ${jobCode} não foi emitido: a chave de assinatura da plataforma não está configurada. A emissão sem assinatura foi bloqueada.`
  }
  const renew = content.icpBrasil
    ? t`Envie um novo certificado A1 ICP-Brasil em Configurações > Assinatura.`
    : t`Envie um novo certificado de assinatura para o perfil do laboratório em Configurações > Assinatura.`
  if (content.lapse === 'certificate_revoked') {
    return t`O certificado ${jobCode} não foi emitido: o último certificado de assinatura da unidade foi revogado e a emissão sem assinatura foi bloqueada. ${renew}`
  }
  if (content.lapse === 'certificate_expired') {
    const expiredOn = content.expiredOn ? day(content.expiredOn) : null
    return expiredOn
      ? t`O certificado ${jobCode} não foi emitido: o último certificado de assinatura da unidade expirou em ${expiredOn} e a emissão sem assinatura foi bloqueada. ${renew}`
      : t`O certificado ${jobCode} não foi emitido: o último certificado de assinatura da unidade expirou e a emissão sem assinatura foi bloqueada. ${renew}`
  }
  return t`O certificado ${jobCode} não foi emitido: nenhum certificado de assinatura está definido como padrão na unidade e a emissão sem assinatura foi bloqueada. ${renew}`
}

function chainBreakText(
  content: Extract<LabNotificationContent, { key: 'audit_chain.broken' }>,
): string {
  const table = content.table
  const what = i18n._(CHAIN_BREAK_LABELS[content.kind])
  const position = content.chainSeq
  const row = content.rowId
  if (position !== null && row !== null) {
    return t`A verificação da trilha de auditoria de calibrações (${table}) encontrou uma inconsistência: ${what} (posição ${position}, registro ${row}). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.`
  }
  if (position !== null) {
    return t`A verificação da trilha de auditoria de calibrações (${table}) encontrou uma inconsistência: ${what} (posição ${position}). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.`
  }
  if (row !== null) {
    return t`A verificação da trilha de auditoria de calibrações (${table}) encontrou uma inconsistência: ${what} (registro ${row}). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.`
  }
  return t`A verificação da trilha de auditoria de calibrações (${table}) encontrou uma inconsistência: ${what}. Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.`
}

function legalVerificationText(
  content: Extract<
    LabNotificationContent,
    { key: 'asset.legal_verification_due' }
  >,
): string {
  const asset = content.assetIdentifier
  const dueDate = day(content.dueDate)
  const days = daysPhrase(content.daysRemaining)
  const reference = content.regulationReference
  const text = content.operationalizedByDelegate
    ? t`O instrumento ${asset} está sob regime de metrologia legal e tem verificação metrológica prevista para cerca de ${dueDate} (aproximadamente ${days}). A cadência é operacionalizada pelo Ipem: a data é indicativa, não é um prazo nacional fixo. Acompanhe o cronograma do órgão delegado.`
    : t`O instrumento ${asset} está sob regime de metrologia legal e tem verificação metrológica vencendo em ${days} (${dueDate}). A periodicidade é fixada por regulamento (Inmetro/RBMLQ-I), não é definida pelo laboratório nem pelo cliente.`
  return reference ? `${text} ${t`Regulamento: ${reference}.`}` : text
}

function scopeLineText(
  content: Extract<
    LabNotificationContent,
    { key: 'accredited_scope_line.expiring' }
  >,
): string {
  const kind = quantityKindLabelPt(content.quantityKind)
  const min = formatNumber(content.rangeMin)
  const max = formatNumber(content.rangeMax)
  const unit = content.rangeUnit
  const unitName = content.unitName
  const days = daysPhrase(content.daysRemaining)
  const validUntil = day(content.validUntil)
  const description = content.description
  return description
    ? t`A vigência da linha ${kind} ${min} a ${max} ${unit} (${description}) na unidade ${unitName} termina em ${days} (${validUntil}). Após o vencimento, pontos nessa faixa deixam de casar com o escopo e a emissão acreditada passa a classificar como fora de escopo. Atualize a linha nas configurações após a renovação do escopo.`
    : t`A vigência da linha ${kind} ${min} a ${max} ${unit} na unidade ${unitName} termina em ${days} (${validUntil}). Após o vencimento, pontos nessa faixa deixam de casar com o escopo e a emissão acreditada passa a classificar como fora de escopo. Atualize a linha nas configurações após a renovação do escopo.`
}

export function notificationText(
  content: LabNotificationContent,
): NotificationText {
  switch (content.key) {
    case 'request.submitted': {
      const customer = content.customerName
      const request = content.requestId
      const items = plural(content.itemCount, {
        0: '0 itens',
        one: '# item',
        other: '# itens',
      })
      return {
        title: t`Nova solicitação de calibração`,
        message: t`${customer} enviou a solicitação #${request} com ${items}.`,
      }
    }
    case 'job.submitted_for_review': {
      const actor = someone(content.actorName)
      const jobCode = content.jobCode
      return {
        title: t`Calibração aguardando revisão`,
        message: t`${actor} enviou a calibração ${jobCode} para revisão.`,
      }
    }
    case 'job.approved': {
      const actor = someone(content.actorName)
      const jobCode = content.jobCode
      return {
        title: t`Calibração aprovada`,
        message: t`${actor} aprovou a calibração ${jobCode}.`,
      }
    }
    case 'job.certificate_issued': {
      const jobCode = content.jobCode
      return {
        title: t`Certificado emitido`,
        message: t`O certificado da calibração ${jobCode} foi emitido.`,
      }
    }
    case 'job.rejected': {
      const actor = someone(content.actorName)
      const jobCode = content.jobCode
      const reason = content.reason
      return {
        title: t`Calibração rejeitada`,
        message: t`${actor} rejeitou a calibração ${jobCode}. Motivo: ${reason}`,
      }
    }
    case 'job.assigned': {
      const actor = someone(content.actorName)
      const jobCode = content.jobCode
      return {
        title: t`Nova calibração atribuída`,
        message: t`${actor} atribuiu a calibração ${jobCode} a você.`,
      }
    }
    case 'job.assigned_self': {
      const jobCode = content.jobCode
      return {
        title: t`Nova calibração atribuída`,
        message: t`Você atribuiu a calibração ${jobCode} a si mesmo.`,
      }
    }
    case 'job.overdue': {
      const jobCode = content.jobCode
      const days = daysPhrase(content.daysOverdue)
      const dueDate = day(content.dueDate)
      return {
        title: t`Calibração atrasada`,
        message: t`A calibração ${jobCode} está atrasada há ${days} (vencimento: ${dueDate}).`,
      }
    }
    case 'job.signing_certificate_lapsed':
      return {
        title: t`Certificado não emitido: assinatura digital indisponível`,
        message: lapseText(content),
      }
    case 'certificate.amended': {
      const original = content.originalJobCode
      const amended = content.amendedJobCode
      const reason = content.reason
      return {
        title: t`Certificado retificado`,
        message: reason
          ? t`O certificado ${original} foi retificado. Novo: ${amended}. Motivo: ${reason}`
          : t`O certificado ${original} foi retificado. Novo: ${amended}.`,
      }
    }
    case 'asset.recalibration_due': {
      const asset = content.assetIdentifier
      const days = daysPhrase(content.daysRemaining)
      const dueDate = day(content.dueDate)
      return {
        title: t`Instrumento vencendo calibração`,
        message: t`O instrumento ${asset} está com calibração vencendo em ${days} (${dueDate}).`,
      }
    }
    case 'asset.legal_verification_due':
      return {
        title: t`Verificação metrológica legal próxima`,
        message: legalVerificationText(content),
      }
    case 'standard.expiring': {
      const standard = content.standardIdentifier
      const days = daysPhrase(content.daysRemaining)
      const dueDate = day(content.dueDate)
      return {
        title: t`Padrão de referência vencendo`,
        message: t`O padrão ${standard} está com calibração vencendo em ${days} (${dueDate}).`,
      }
    }
    case 'standard.expired': {
      const standard = content.standardIdentifier
      const dueDate = day(content.dueDate)
      return {
        title: t`Padrão de referência vencido`,
        message: t`O padrão ${standard} venceu em ${dueDate}. Atualize ou substitua antes de novas calibrações.`,
      }
    }
    case 'proficiency.due': {
      const scope = content.scopePart
      const dueDate = day(content.dueDate)
      const days = daysPhrase(content.daysRemaining)
      return {
        title: t`Participação em ensaio de proficiência vencendo`,
        message: t`O escopo “${scope}” precisa de participação em ensaio de proficiência até ${dueDate} (${days}).`,
      }
    }
    case 'proficiency.overdue': {
      const scope = content.scopePart
      const dueDate = day(content.dueDate)
      return {
        title: t`Participação em ensaio de proficiência vencida`,
        message: t`O escopo “${scope}” está com a participação em ensaio de proficiência vencida desde ${dueDate}.`,
      }
    }
    case 'signing_certificate.expiring': {
      const certificate = content.certificateName
      const serial = content.serialNumber
      const unitName = content.unitName
      const days = daysPhrase(content.daysRemaining)
      const validUntil = day(content.validUntil)
      return {
        title: t`Certificado de assinatura expirando`,
        message: t`O certificado de assinatura ${certificate} (${serial}) da unidade ${unitName} expira em ${days} (${validUntil}). Renove o certificado A1 ICP-Brasil antes do vencimento: depois dele, nenhum certificado de calibração desta unidade é emitido até que um novo certificado de assinatura seja enviado.`,
      }
    }
    case 'audit_chain.broken':
      return {
        title: t`Trilha de auditoria com inconsistência`,
        message: chainBreakText(content),
      }
    case 'accreditation.expiring': {
      const days = daysPhrase(content.daysRemaining)
      const validUntil = day(content.validUntil)
      const body = content.bodyName
      return {
        title: t`Acreditação com vigência expirando`,
        message: content.usesSeal
          ? t`A vigência da acreditação Cgcre/RBC do laboratório termina em ${days} (${validUntil}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem o selo da acreditação. Atualize a janela de vigência nas configurações após a renovação.`
          : body
            ? t`A vigência da acreditação do laboratório (${body}) termina em ${days} (${validUntil}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem a acreditação. Atualize a janela de vigência nas configurações após a renovação.`
            : t`A vigência da acreditação do laboratório termina em ${days} (${validUntil}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem a acreditação. Atualize a janela de vigência nas configurações após a renovação.`,
      }
    }
    case 'accredited_scope_line.expiring':
      return {
        title: t`Linha do escopo acreditado expirando`,
        message: scopeLineText(content),
      }
    case 'competence.expiring': {
      const technician = aTechnician(content.technicianName)
      const scope = content.scope
      const days = daysPhrase(content.daysRemaining)
      const dueDate = day(content.dueDate)
      return {
        title: t`Competência vencendo`,
        message: t`A competência de ${technician} (${scope}) vence em ${days} (${dueDate}).`,
      }
    }
    case 'competence.expired': {
      const technician = aTechnician(content.technicianName)
      const scope = content.scope
      return {
        title: t`Competência expirada`,
        message: t`A competência de ${technician} (${scope}) expirou. Atribuições com este escopo estão bloqueadas.`,
      }
    }
    case 'competence.requested': {
      const actor = someone(content.actorName)
      const technician = aTechnician(content.technicianName)
      const scope = content.scope
      return {
        title: t`Nova solicitação de competência`,
        message: t`${actor} solicitou qualificação para ${technician}: ${scope}.`,
      }
    }
    case 'competence.approved': {
      const actor = someone(content.actorName)
      const scope = content.scope
      return {
        title: t`Competência aprovada`,
        message: t`${actor} aprovou sua qualificação: ${scope}.`,
      }
    }
    case 'nc.created': {
      const actor = someone(content.actorName)
      const ncNumber = content.ncNumber
      const kind = i18n._(NC_KIND_LABELS[content.ncKind])
      return {
        title: t`Nova não conformidade registrada`,
        message: t`${actor} registrou a ${ncNumber} (${kind}).`,
      }
    }
    case 'nc.oot_acknowledged': {
      const ncNumber = content.ncNumber
      const notice = content.notificationId
      return {
        title: t`Notificação de fora de tolerância confirmada pelo cliente`,
        message: t`O cliente confirmou o recebimento da notificação de fora de tolerância da ${ncNumber} (notificação #${notice}).`,
      }
    }
    case 'nc.escalated_to_capa': {
      const actor = someone(content.actorName)
      const ncNumber = content.ncNumber
      const capaNumber = content.capaNumber
      return {
        title: t`NC escalada para CAPA`,
        message: t`${actor} escalou a ${ncNumber} para ${capaNumber}.`,
      }
    }
    case 'service_order.quote_approved': {
      const customer = content.customerName
      const order = content.serviceOrderNumber
      const total = formatMoney(content.totalCents, content.currency)
      return {
        title: t`Orçamento aprovado pelo cliente`,
        message: t`${customer} aprovou o orçamento da ${order} (${total}).`,
      }
    }
    case 'service_order.quote_rejected': {
      const customer = content.customerName
      const order = content.serviceOrderNumber
      const reason = content.reason
      return {
        title: t`Orçamento recusado pelo cliente`,
        message: reason
          ? t`${customer} recusou o orçamento da ${order}. Motivo: ${reason}`
          : t`${customer} recusou o orçamento da ${order}.`,
      }
    }
    case 'visit.scheduled': {
      const actor = someone(content.actorName)
      const customer = content.customerName
      const date = visitDay(content.scheduledAt)
      return {
        title: t`Nova visita no local`,
        message: t`${actor} agendou uma visita ao cliente ${customer} (${date}) para você.`,
      }
    }
    case 'visit.scheduled_self': {
      const customer = content.customerName
      const date = visitDay(content.scheduledAt)
      return {
        title: t`Nova visita no local`,
        message: t`Você assumiu a visita ao cliente ${customer} (${date}).`,
      }
    }
    case 'visit.rescheduled': {
      const customer = content.customerName
      const date = visitDay(content.scheduledAt)
      return {
        title: t`Visita no local reagendada`,
        message: t`A visita ao cliente ${customer} foi reagendada para ${date}.`,
      }
    }
    case 'visit.cancelled': {
      const customer = content.customerName
      const reason = content.reason
      return {
        title: t`Visita no local cancelada`,
        message: reason
          ? t`A visita ao cliente ${customer} foi cancelada. Motivo: ${reason}`
          : t`A visita ao cliente ${customer} foi cancelada.`,
      }
    }
    case 'visit.reminder': {
      const customer = content.customerName
      const date = visitDay(content.scheduledAt)
      return {
        title: t`Lembrete de visita no local`,
        message: t`Lembrete: visita ao cliente ${customer} em ${date}.`,
      }
    }
    case 'visit.customer_confirmed': {
      const customer = content.customerName
      const date = visitDay(content.scheduledAt)
      return {
        title: t`Cliente confirmou presença na visita`,
        message: t`${customer} confirmou que estará pronto para receber o técnico em ${date}.`,
      }
    }
    case 'visit.reschedule_requested': {
      const customer = content.customerName
      const date = visitDay(content.scheduledAt)
      return {
        title: t`Cliente solicitou reagendamento de visita`,
        message: t`${customer} solicitou o reagendamento da visita de ${date}. Aceite ou recuse a solicitação.`,
      }
    }
  }
}
