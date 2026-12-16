import type { NotificationContent } from "@calibra-facil/contracts/notification-content";
import {
  formatCalendarDate,
  formatInstant,
  formatMoney,
} from "@calibra-facil/shared/format";
import { quantityKindLabelPt } from "@calibra-facil/shared";

export type NotificationEmailText = { title: string; message: string };

const NC_KIND_LABEL = {
  work: "trabalho",
  equipment: "equipamento",
  documentation: "documentação",
  out_of_tolerance: "fora de tolerância",
} as const;

const AUDIT_CHAIN_BREAK_LABEL = {
  row_hash_mismatch: "um registro foi alterado depois de gravado",
  prev_hash_mismatch: "o encadeamento entre dois registros não confere",
  sequence_gap: "há um registro removido da sequência",
  unchained_row: "há um registro que nunca foi encadeado",
  checkpoint_missing:
    "registros verificados anteriormente foram removidos do fim da trilha",
  checkpoint_mismatch:
    "um registro verificado anteriormente foi alterado ou substituído",
} as const;

function days(count: number): string {
  return `${count} ${count === 1 ? "dia" : "dias"}`;
}

function day(value: string): string {
  return formatCalendarDate(value, "date");
}

function someone(name: string | null): string {
  return name ?? "Um usuário";
}

function reasonSuffix(reason: string | null): string {
  return reason ? ` Motivo: ${reason}` : "";
}

export function notificationEmailText(
  content: NotificationContent,
  timeZone: string,
): NotificationEmailText {
  const visitDay = (value: string | null) =>
    value ? formatInstant(value, "date", { timeZone }) : "data a confirmar";

  switch (content.key) {
    case "request.submitted":
      return {
        title: "Nova solicitação de calibração",
        message: `${content.customerName} enviou a solicitação #${content.requestId} com ${content.itemCount} ${content.itemCount === 1 ? "item" : "itens"}.`,
      };
    case "job.submitted_for_review":
      return {
        title: "Calibração aguardando revisão",
        message: `${someone(content.actorName)} enviou a calibração ${content.jobCode} para revisão.`,
      };
    case "job.approved":
      return {
        title: "Calibração aprovada",
        message: `${someone(content.actorName)} aprovou a calibração ${content.jobCode}.`,
      };
    case "job.certificate_issued":
      return {
        title: "Certificado emitido",
        message: `O certificado da calibração ${content.jobCode} foi emitido.`,
      };
    case "job.rejected":
      return {
        title: "Calibração rejeitada",
        message: `${someone(content.actorName)} rejeitou a calibração ${content.jobCode}. Motivo: ${content.reason}`,
      };
    case "job.assigned":
      return {
        title: "Nova calibração atribuída",
        message: `${someone(content.actorName)} atribuiu a calibração ${content.jobCode} a você.`,
      };
    case "job.assigned_self":
      return {
        title: "Nova calibração atribuída",
        message: `Você atribuiu a calibração ${content.jobCode} a si mesmo.`,
      };
    case "job.overdue":
      return {
        title: "Calibração atrasada",
        message: `A calibração ${content.jobCode} está atrasada há ${days(content.daysOverdue)} (vencimento: ${day(content.dueDate)}).`,
      };
    case "job.signing_certificate_lapsed":
      return {
        title: "Certificado não emitido: assinatura digital indisponível",
        message: `O certificado ${content.jobCode} não foi emitido: ${signingLapseText(content)}`,
      };
    case "certificate.amended":
      return {
        title: "Certificado retificado",
        message: `O certificado ${content.originalJobCode} foi retificado. Novo: ${content.amendedJobCode}.${reasonSuffix(content.reason)}`,
      };
    case "asset.recalibration_due":
      return {
        title: "Instrumento vencendo calibração",
        message: `O instrumento ${content.assetIdentifier} está com calibração vencendo em ${days(content.daysRemaining)} (${day(content.dueDate)}).`,
      };
    case "asset.legal_verification_due": {
      const reference = content.regulationReference
        ? ` Regulamento: ${content.regulationReference}.`
        : "";
      return {
        title: "Verificação metrológica legal próxima",
        message: content.operationalizedByDelegate
          ? `O instrumento ${content.assetIdentifier} está sob regime de metrologia legal e tem verificação metrológica prevista para cerca de ${day(content.dueDate)} (aproximadamente ${days(content.daysRemaining)}). A cadência é operacionalizada pelo Ipem — a data é indicativa, não é um prazo nacional fixo. Acompanhe o cronograma do órgão delegado.${reference}`
          : `O instrumento ${content.assetIdentifier} está sob regime de metrologia legal e tem verificação metrológica vencendo em ${days(content.daysRemaining)} (${day(content.dueDate)}). A periodicidade é fixada por regulamento (Inmetro/RBMLQ-I), não é definida pelo laboratório nem pelo cliente.${reference}`,
      };
    }
    case "standard.expiring":
      return {
        title: "Padrão de referência vencendo",
        message: `O padrão ${content.standardIdentifier} está com calibração vencendo em ${days(content.daysRemaining)} (${day(content.dueDate)}).`,
      };
    case "standard.expired":
      return {
        title: "Padrão de referência vencido",
        message: `O padrão ${content.standardIdentifier} venceu em ${day(content.dueDate)}. Atualize ou substitua antes de novas calibrações.`,
      };
    case "proficiency.due":
      return {
        title: "Participação em ensaio de proficiência vencendo",
        message: `O escopo "${content.scopePart}" precisa de participação em ensaio de proficiência até ${day(content.dueDate)} (${days(content.daysRemaining)}).`,
      };
    case "proficiency.overdue":
      return {
        title: "Participação em ensaio de proficiência vencida",
        message: `O escopo "${content.scopePart}" está com a participação em ensaio de proficiência vencida desde ${day(content.dueDate)}.`,
      };
    case "signing_certificate.expiring":
      return {
        title: "Certificado de assinatura expirando",
        message: `O certificado de assinatura ${content.certificateName} (${content.serialNumber}) da unidade ${content.unitName} expira em ${days(content.daysRemaining)} (${day(content.validUntil)}). Renove o certificado A1 ICP-Brasil antes do vencimento: depois dele, nenhum certificado de calibração desta unidade é emitido até que um novo certificado de assinatura seja enviado.`,
      };
    case "audit_chain.broken": {
      const where =
        content.chainSeq !== null
          ? ` (posição ${content.chainSeq}${content.rowId !== null ? `, registro ${content.rowId}` : ""})`
          : content.rowId !== null
            ? ` (registro ${content.rowId})`
            : "";
      return {
        title: "Trilha de auditoria com inconsistência",
        message: `A verificação da trilha de auditoria de calibrações (${content.table}) encontrou uma inconsistência: ${AUDIT_CHAIN_BREAK_LABEL[content.kind]}${where}. Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.`,
      };
    }
    case "accreditation.expiring":
      return {
        title: "Acreditação com vigência expirando",
        message: content.usesSeal
          ? `A vigência da acreditação Cgcre/RBC do laboratório termina em ${days(content.daysRemaining)} (${day(content.validUntil)}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos SEM o selo da acreditação. Atualize a janela de vigência nas configurações após a renovação.`
          : `A vigência da acreditação do laboratório${content.bodyName ? ` (${content.bodyName})` : ""} termina em ${days(content.daysRemaining)} (${day(content.validUntil)}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos SEM a acreditação. Atualize a janela de vigência nas configurações após a renovação.`,
      };
    case "accredited_scope_line.expiring": {
      const line = `${quantityKindLabelPt(content.quantityKind)} ${content.rangeMin} a ${content.rangeMax} ${content.rangeUnit}${content.description ? ` (${content.description})` : ""} na unidade ${content.unitName}`;
      return {
        title: "Linha do escopo acreditado expirando",
        message: `A vigência da linha ${line} termina em ${days(content.daysRemaining)} (${day(content.validUntil)}). Após o vencimento, pontos nessa faixa deixam de casar com o escopo e a emissão acreditada passa a classificar como fora de escopo. Atualize a linha nas configurações após a renovação do escopo.`,
      };
    }
    case "competence.expiring":
      return {
        title: "Competência vencendo",
        message: `A competência de ${content.technicianName ?? "um técnico"} (${content.scope}) vence em ${days(content.daysRemaining)} (${day(content.dueDate)}).`,
      };
    case "competence.expired":
      return {
        title: "Competência expirada",
        message: `A competência de ${content.technicianName ?? "um técnico"} (${content.scope}) expirou. Atribuições com este escopo estão bloqueadas.`,
      };
    case "competence.requested":
      return {
        title: "Nova solicitação de competência",
        message: `${someone(content.actorName)} solicitou qualificação para ${content.technicianName ?? "um técnico"}: ${content.scope}.`,
      };
    case "competence.approved":
      return {
        title: "Competência aprovada",
        message: `${someone(content.actorName)} aprovou sua qualificação: ${content.scope}.`,
      };
    case "nc.created":
      return {
        title: "Nova não conformidade registrada",
        message: `${someone(content.actorName)} registrou a ${content.ncNumber} (${NC_KIND_LABEL[content.ncKind]}).`,
      };
    case "nc.oot_acknowledged":
      return {
        title: "Notificação de fora de tolerância confirmada pelo cliente",
        message: `O cliente confirmou o recebimento da notificação de fora de tolerância da ${content.ncNumber} (notificação #${content.notificationId}).`,
      };
    case "nc.escalated_to_capa":
      return {
        title: "NC escalada para CAPA",
        message: `${someone(content.actorName)} escalou a ${content.ncNumber} para ${content.capaNumber}.`,
      };
    case "service_order.quote_approved":
      return {
        title: "Orçamento aprovado pelo cliente",
        message: `${content.customerName} aprovou o orçamento da ${content.serviceOrderNumber} (${formatMoney(content.totalCents, content.currency)}).`,
      };
    case "service_order.quote_rejected":
      return {
        title: "Orçamento recusado pelo cliente",
        message: `${content.customerName} recusou o orçamento da ${content.serviceOrderNumber}.${reasonSuffix(content.reason)}`,
      };
    case "visit.scheduled":
      return {
        title: "Nova visita no local",
        message: `${someone(content.actorName)} agendou uma visita ao cliente ${content.customerName} (${visitDay(content.scheduledAt)}) para você.`,
      };
    case "visit.scheduled_self":
      return {
        title: "Nova visita no local",
        message: `Você assumiu a visita ao cliente ${content.customerName} (${visitDay(content.scheduledAt)}).`,
      };
    case "visit.rescheduled":
      return {
        title: "Visita no local reagendada",
        message: `A visita ao cliente ${content.customerName} foi reagendada para ${visitDay(content.scheduledAt)}.`,
      };
    case "visit.cancelled":
      return {
        title: "Visita no local cancelada",
        message: `A visita ao cliente ${content.customerName} foi cancelada.${reasonSuffix(content.reason)}${content.reason ? "." : ""}`,
      };
    case "visit.reminder":
      return {
        title: "Lembrete de visita no local",
        message: `Lembrete: visita ao cliente ${content.customerName} em ${visitDay(content.scheduledAt)}.`,
      };
    case "visit.customer_confirmed":
      return {
        title: "Cliente confirmou presença na visita",
        message: `${content.customerName} confirmou que estará pronto para receber o técnico em ${visitDay(content.scheduledAt)}.`,
      };
    case "visit.reschedule_requested":
      return {
        title: "Cliente solicitou reagendamento de visita",
        message: `${content.customerName} solicitou o reagendamento da visita de ${visitDay(content.scheduledAt)}. Aceite ou recuse a solicitação.`,
      };
    case "portal.request.under_review":
      return {
        title: "Solicitação em análise",
        message: `${content.labName} começou a analisar a solicitação #${content.requestId}.`,
      };
    case "portal.request.approved":
      return {
        title: "Solicitação de calibração aprovada",
        message: `${content.labName} aprovou a solicitação #${content.requestId}.`,
      };
    case "portal.request.rejected":
      return {
        title: "Solicitação de calibração recusada",
        message: `${content.labName} recusou a solicitação #${content.requestId}. Motivo: ${content.reason}`,
      };
    case "portal.request.converted":
      return {
        title: "Solicitação convertida em calibrações",
        message: `${content.labName} converteu a solicitação #${content.requestId} em ${content.jobCount} ${content.jobCount === 1 ? "calibração" : "calibrações"}.`,
      };
    case "portal.certificate.ready":
      return {
        title: "Certificado de calibração disponível",
        message: `O certificado da calibração ${content.jobCode} está pronto para download no portal.`,
      };
    case "portal.asset.out_of_tolerance":
      return {
        title: "Ação requerida: avaliar impacto",
        message: `O instrumento ${content.assetTag} foi reprovado na condição "como recebido" na calibração ${content.jobCode}. Avalie o impacto sobre medições anteriores no portal.`,
      };
    case "portal.audit_pack.ready":
      return {
        title: "Pacote de auditoria disponível",
        message: `O pacote de auditoria do período ${day(content.dateFrom)} a ${day(content.dateTo)} está pronto para download no portal.`,
      };
    case "portal.certificate.amended":
      return {
        title: "Certificado de calibração retificado",
        message: `O certificado ${content.originalJobCode} foi retificado. Novo certificado: ${content.amendedJobCode}.${reasonSuffix(content.reason)}`,
      };
    case "portal.visit.confirmed":
      return {
        title: "Visita no local confirmada",
        message: `${content.labName} confirmou a visita de calibração no local para ${visitDay(content.scheduledAt)}${content.technicianName ? ` com o técnico ${content.technicianName}` : ""}.`,
      };
    case "portal.visit.rescheduled":
      return {
        title: "Visita no local reagendada",
        message: `${content.labName} reagendou sua visita de calibração no local para ${visitDay(content.scheduledAt)}.`,
      };
    case "portal.visit.cancelled":
      return {
        title: "Visita no local cancelada",
        message: `${content.labName} cancelou sua visita de calibração no local.${reasonSuffix(content.reason)}${content.reason ? "." : ""}`,
      };
    case "portal.visit.reminder":
      return {
        title: "Lembrete de visita no local",
        message: `Lembrete: ${content.labName} fará a visita de calibração no local em ${visitDay(content.scheduledAt)}.`,
      };
    case "portal.visit.reschedule_declined":
      return {
        title: "Reagendamento não foi possível",
        message: content.reason
          ? `${content.labName} não pôde reagendar a visita de ${visitDay(content.scheduledAt)}: ${content.reason}`
          : `${content.labName} não pôde reagendar a visita de ${visitDay(content.scheduledAt)}. A data original está mantida.`,
      };
  }
}

function signingLapseText(
  content: Extract<
    NotificationContent,
    { key: "job.signing_certificate_lapsed" }
  >,
): string {
  const renew = content.icpBrasil
    ? "envie um novo certificado A1 ICP-Brasil"
    : "envie um novo certificado de assinatura para o perfil do laboratório";
  switch (content.lapse) {
    case "master_key_missing":
      return "a chave de assinatura da plataforma não está configurada. A emissão sem assinatura foi bloqueada.";
    case "certificate_revoked":
      return `o último certificado de assinatura da unidade foi revogado. A emissão sem assinatura foi bloqueada; ${renew} em Configurações > Assinatura.`;
    case "certificate_expired":
      return `o último certificado de assinatura da unidade expirou${content.expiredOn ? ` em ${day(content.expiredOn)}` : ""}. A emissão sem assinatura foi bloqueada; ${renew} em Configurações > Assinatura.`;
    case "no_default_certificate":
      return `nenhum certificado de assinatura está definido como padrão na unidade. A emissão sem assinatura foi bloqueada; ${renew} em Configurações > Assinatura.`;
  }
}
