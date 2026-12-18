import type { NotificationContent } from "@calibra-facil/contracts/notification-content";
import {
  emailText,
  type EmailLocale,
  type EmailText,
} from "@calibra-facil/email";
import { formatNumber, withFormatLocale } from "@calibra-facil/shared/format";
import { quantityKindLabelPt } from "@calibra-facil/shared";

export type NotificationEmailText = { title: string; message: string };

type Content<K extends NotificationContent["key"]> = Extract<
  NotificationContent,
  { key: K }
>;

function ncKindLabel(
  { t }: EmailText,
  kind: Content<"nc.created">["ncKind"],
): string {
  switch (kind) {
    case "work":
      return t("trabalho");
    case "equipment":
      return t("equipamento");
    case "documentation":
      return t("documentação");
    case "out_of_tolerance":
      return t("fora de tolerância");
  }
}

function chainBreakLabel(
  { t }: EmailText,
  kind: Content<"audit_chain.broken">["kind"],
): string {
  switch (kind) {
    case "row_hash_mismatch":
      return t("um registro foi alterado depois de gravado");
    case "prev_hash_mismatch":
      return t("o encadeamento entre dois registros não confere");
    case "sequence_gap":
      return t("há um registro removido da sequência");
    case "unchained_row":
      return t("há um registro que nunca foi encadeado");
    case "checkpoint_missing":
      return t(
        "registros verificados anteriormente foram removidos do fim da trilha",
      );
    case "checkpoint_mismatch":
      return t(
        "um registro verificado anteriormente foi alterado ou substituído",
      );
  }
}

type Helpers = EmailText & {
  days: (count: number) => string;
  someone: (name: string | null) => string;
  aTechnician: (name: string | null) => string;
  date: (value: string) => string;
  visitDay: (value: string | null) => string;
};

function helpers(text: EmailText, timeZone: string): Helpers {
  const { t } = text;
  return {
    ...text,
    days: (count) =>
      t("{count, plural, =0 {0 dias} one {# dia} other {# dias}}", { count }),
    someone: (name) => name ?? t("Um usuário"),
    aTechnician: (name) => name ?? t("um técnico"),
    date: (value) => text.day(value, "UTC"),
    visitDay: (value) =>
      value ? text.instantDay(value, timeZone) : t("data a confirmar"),
  };
}

function lapseText(
  { t, date }: Helpers,
  content: Content<"job.signing_certificate_lapsed">,
): string {
  const jobCode = content.jobCode;
  if (content.lapse === "master_key_missing") {
    return t(
      "O certificado {jobCode} não foi emitido: a chave de assinatura da plataforma não está configurada. A emissão sem assinatura foi bloqueada.",
      { jobCode },
    );
  }
  const renew = content.icpBrasil
    ? t(
        "Envie um novo certificado A1 ICP-Brasil em Configurações > Assinatura.",
      )
    : t(
        "Envie um novo certificado de assinatura para o perfil do laboratório em Configurações > Assinatura.",
      );
  if (content.lapse === "certificate_revoked") {
    return t(
      "O certificado {jobCode} não foi emitido: o último certificado de assinatura da unidade foi revogado e a emissão sem assinatura foi bloqueada. {renew}",
      { jobCode, renew },
    );
  }
  if (content.lapse === "certificate_expired") {
    const expiredOn = content.expiredOn ? date(content.expiredOn) : null;
    return expiredOn
      ? t(
          "O certificado {jobCode} não foi emitido: o último certificado de assinatura da unidade expirou em {expiredOn} e a emissão sem assinatura foi bloqueada. {renew}",
          { jobCode, expiredOn, renew },
        )
      : t(
          "O certificado {jobCode} não foi emitido: o último certificado de assinatura da unidade expirou e a emissão sem assinatura foi bloqueada. {renew}",
          { jobCode, renew },
        );
  }
  return t(
    "O certificado {jobCode} não foi emitido: nenhum certificado de assinatura está definido como padrão na unidade e a emissão sem assinatura foi bloqueada. {renew}",
    { jobCode, renew },
  );
}

function chainBreakText(
  text: Helpers,
  content: Content<"audit_chain.broken">,
): string {
  const { t } = text;
  const table = content.table;
  const what = chainBreakLabel(text, content.kind);
  const position = content.chainSeq;
  const row = content.rowId;
  if (position !== null && row !== null) {
    return t(
      "A verificação da trilha de auditoria de calibrações ({table}) encontrou uma inconsistência: {what} (posição {position}, registro {row}). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.",
      { table, what, position: String(position), row: String(row) },
    );
  }
  if (position !== null) {
    return t(
      "A verificação da trilha de auditoria de calibrações ({table}) encontrou uma inconsistência: {what} (posição {position}). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.",
      { table, what, position: String(position) },
    );
  }
  if (row !== null) {
    return t(
      "A verificação da trilha de auditoria de calibrações ({table}) encontrou uma inconsistência: {what} (registro {row}). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.",
      { table, what, row: String(row) },
    );
  }
  return t(
    "A verificação da trilha de auditoria de calibrações ({table}) encontrou uma inconsistência: {what}. Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.",
    { table, what },
  );
}

function legalVerificationText(
  { t, date, days }: Helpers,
  content: Content<"asset.legal_verification_due">,
): string {
  const asset = content.assetIdentifier;
  const dueDate = date(content.dueDate);
  const remaining = days(content.daysRemaining);
  const reference = content.regulationReference;
  const text = content.operationalizedByDelegate
    ? t(
        "O instrumento {asset} está sob regime de metrologia legal e tem verificação metrológica prevista para cerca de {dueDate} (aproximadamente {days}). A cadência é operacionalizada pelo Ipem: a data é indicativa, não é um prazo nacional fixo. Acompanhe o cronograma do órgão delegado.",
        { asset, dueDate, days: remaining },
      )
    : t(
        "O instrumento {asset} está sob regime de metrologia legal e tem verificação metrológica vencendo em {days} ({dueDate}). A periodicidade é fixada por regulamento (Inmetro/RBMLQ-I), não é definida pelo laboratório nem pelo cliente.",
        { asset, dueDate, days: remaining },
      );
  return reference
    ? `${text} ${t("Regulamento: {reference}.", { reference })}`
    : text;
}

function scopeLineText(
  { t, date, days, vocabulary, formatLocale }: Helpers,
  content: Content<"accredited_scope_line.expiring">,
): string {
  const kind = vocabulary(quantityKindLabelPt(content.quantityKind));
  const min = withFormatLocale(formatLocale, () =>
    formatNumber(content.rangeMin),
  );
  const max = withFormatLocale(formatLocale, () =>
    formatNumber(content.rangeMax),
  );
  const unit = content.rangeUnit;
  const unitName = content.unitName;
  const remaining = days(content.daysRemaining);
  const validUntil = date(content.validUntil);
  const description = content.description;
  return description
    ? t(
        "A vigência da linha {kind} {min} a {max} {unit} ({description}) na unidade {unitName} termina em {days} ({validUntil}). Após o vencimento, pontos nessa faixa deixam de casar com o escopo e a emissão acreditada passa a classificar como fora de escopo. Atualize a linha nas configurações após a renovação do escopo.",
        {
          kind,
          min,
          max,
          unit,
          description,
          unitName,
          days: remaining,
          validUntil,
        },
      )
    : t(
        "A vigência da linha {kind} {min} a {max} {unit} na unidade {unitName} termina em {days} ({validUntil}). Após o vencimento, pontos nessa faixa deixam de casar com o escopo e a emissão acreditada passa a classificar como fora de escopo. Atualize a linha nas configurações após a renovação do escopo.",
        { kind, min, max, unit, unitName, days: remaining, validUntil },
      );
}

export function notificationEmailText(
  content: NotificationContent,
  locale: EmailLocale,
  timeZone: string,
): NotificationEmailText {
  const text = helpers(emailText(locale), timeZone);
  const { t, days, someone, aTechnician, date, visitDay, money } = text;

  switch (content.key) {
    case "request.submitted":
      return {
        title: t("Nova solicitação de calibração"),
        message: t("{customer} enviou a solicitação #{request} com {items}.", {
          customer: content.customerName,
          request: String(content.requestId),
          items: t(
            "{count, plural, =0 {0 itens} one {# item} other {# itens}}",
            { count: content.itemCount },
          ),
        }),
      };
    case "job.submitted_for_review":
      return {
        title: t("Calibração aguardando revisão"),
        message: t("{actor} enviou a calibração {jobCode} para revisão.", {
          actor: someone(content.actorName),
          jobCode: content.jobCode,
        }),
      };
    case "job.approved":
      return {
        title: t("Calibração aprovada"),
        message: t("{actor} aprovou a calibração {jobCode}.", {
          actor: someone(content.actorName),
          jobCode: content.jobCode,
        }),
      };
    case "job.certificate_issued":
      return {
        title: t("Certificado emitido"),
        message: t("O certificado da calibração {jobCode} foi emitido.", {
          jobCode: content.jobCode,
        }),
      };
    case "job.rejected":
      return {
        title: t("Calibração rejeitada"),
        message: t(
          "{actor} rejeitou a calibração {jobCode}. Motivo: {reason}",
          {
            actor: someone(content.actorName),
            jobCode: content.jobCode,
            reason: content.reason,
          },
        ),
      };
    case "job.assigned":
      return {
        title: t("Nova calibração atribuída"),
        message: t("{actor} atribuiu a calibração {jobCode} a você.", {
          actor: someone(content.actorName),
          jobCode: content.jobCode,
        }),
      };
    case "job.assigned_self":
      return {
        title: t("Nova calibração atribuída"),
        message: t("Você atribuiu a calibração {jobCode} a si mesmo.", {
          jobCode: content.jobCode,
        }),
      };
    case "job.overdue":
      return {
        title: t("Calibração atrasada"),
        message: t(
          "A calibração {jobCode} está atrasada há {days} (vencimento: {dueDate}).",
          {
            jobCode: content.jobCode,
            days: days(content.daysOverdue),
            dueDate: date(content.dueDate),
          },
        ),
      };
    case "job.signing_certificate_lapsed":
      return {
        title: t("Certificado não emitido: assinatura digital indisponível"),
        message: lapseText(text, content),
      };
    case "certificate.amended":
      return {
        title: t("Certificado retificado"),
        message: content.reason
          ? t(
              "O certificado {original} foi retificado. Novo: {amended}. Motivo: {reason}",
              {
                original: content.originalJobCode,
                amended: content.amendedJobCode,
                reason: content.reason,
              },
            )
          : t("O certificado {original} foi retificado. Novo: {amended}.", {
              original: content.originalJobCode,
              amended: content.amendedJobCode,
            }),
      };
    case "asset.recalibration_due":
      return {
        title: t("Instrumento vencendo calibração"),
        message: t(
          "O instrumento {asset} está com calibração vencendo em {days} ({dueDate}).",
          {
            asset: content.assetIdentifier,
            days: days(content.daysRemaining),
            dueDate: date(content.dueDate),
          },
        ),
      };
    case "asset.legal_verification_due":
      return {
        title: t("Verificação metrológica legal próxima"),
        message: legalVerificationText(text, content),
      };
    case "standard.expiring":
      return {
        title: t("Padrão de referência vencendo"),
        message: t(
          "O padrão {standard} está com calibração vencendo em {days} ({dueDate}).",
          {
            standard: content.standardIdentifier,
            days: days(content.daysRemaining),
            dueDate: date(content.dueDate),
          },
        ),
      };
    case "standard.expired":
      return {
        title: t("Padrão de referência vencido"),
        message: t(
          "O padrão {standard} venceu em {dueDate}. Atualize ou substitua antes de novas calibrações.",
          {
            standard: content.standardIdentifier,
            dueDate: date(content.dueDate),
          },
        ),
      };
    case "proficiency.due":
      return {
        title: t("Participação em ensaio de proficiência vencendo"),
        message: t(
          "O escopo “{scope}” precisa de participação em ensaio de proficiência até {dueDate} ({days}).",
          {
            scope: content.scopePart,
            dueDate: date(content.dueDate),
            days: days(content.daysRemaining),
          },
        ),
      };
    case "proficiency.overdue":
      return {
        title: t("Participação em ensaio de proficiência vencida"),
        message: t(
          "O escopo “{scope}” está com a participação em ensaio de proficiência vencida desde {dueDate}.",
          { scope: content.scopePart, dueDate: date(content.dueDate) },
        ),
      };
    case "signing_certificate.expiring":
      return {
        title: t("Certificado de assinatura expirando"),
        message: t(
          "O certificado de assinatura {certificate} ({serial}) da unidade {unitName} expira em {days} ({validUntil}). Renove o certificado A1 ICP-Brasil antes do vencimento: depois dele, nenhum certificado de calibração desta unidade é emitido até que um novo certificado de assinatura seja enviado.",
          {
            certificate: content.certificateName,
            serial: content.serialNumber,
            unitName: content.unitName,
            days: days(content.daysRemaining),
            validUntil: date(content.validUntil),
          },
        ),
      };
    case "audit_chain.broken":
      return {
        title: t("Trilha de auditoria com inconsistência"),
        message: chainBreakText(text, content),
      };
    case "accreditation.expiring": {
      const remaining = days(content.daysRemaining);
      const validUntil = date(content.validUntil);
      const body = content.bodyName;
      return {
        title: t("Acreditação com vigência expirando"),
        message: content.usesSeal
          ? t(
              "A vigência da acreditação Cgcre/RBC do laboratório termina em {days} ({validUntil}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem o selo da acreditação. Atualize a janela de vigência nas configurações após a renovação.",
              { days: remaining, validUntil },
            )
          : body
            ? t(
                "A vigência da acreditação do laboratório ({body}) termina em {days} ({validUntil}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem a acreditação. Atualize a janela de vigência nas configurações após a renovação.",
                { body, days: remaining, validUntil },
              )
            : t(
                "A vigência da acreditação do laboratório termina em {days} ({validUntil}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem a acreditação. Atualize a janela de vigência nas configurações após a renovação.",
                { days: remaining, validUntil },
              ),
      };
    }
    case "accredited_scope_line.expiring":
      return {
        title: t("Linha do escopo acreditado expirando"),
        message: scopeLineText(text, content),
      };
    case "competence.expiring":
      return {
        title: t("Competência vencendo"),
        message: t(
          "A competência de {technician} ({scope}) vence em {days} ({dueDate}).",
          {
            technician: aTechnician(content.technicianName),
            scope: content.scope,
            days: days(content.daysRemaining),
            dueDate: date(content.dueDate),
          },
        ),
      };
    case "competence.expired":
      return {
        title: t("Competência expirada"),
        message: t(
          "A competência de {technician} ({scope}) expirou. Atribuições com este escopo estão bloqueadas.",
          {
            technician: aTechnician(content.technicianName),
            scope: content.scope,
          },
        ),
      };
    case "competence.requested":
      return {
        title: t("Nova solicitação de competência"),
        message: t(
          "{actor} solicitou qualificação para {technician}: {scope}.",
          {
            actor: someone(content.actorName),
            technician: aTechnician(content.technicianName),
            scope: content.scope,
          },
        ),
      };
    case "competence.approved":
      return {
        title: t("Competência aprovada"),
        message: t("{actor} aprovou sua qualificação: {scope}.", {
          actor: someone(content.actorName),
          scope: content.scope,
        }),
      };
    case "nc.created":
      return {
        title: t("Nova não conformidade registrada"),
        message: t("{actor} registrou a {ncNumber} ({kind}).", {
          actor: someone(content.actorName),
          ncNumber: content.ncNumber,
          kind: ncKindLabel(text, content.ncKind),
        }),
      };
    case "nc.oot_acknowledged":
      return {
        title: t("Notificação de fora de tolerância confirmada pelo cliente"),
        message: t(
          "O cliente confirmou o recebimento da notificação de fora de tolerância da {ncNumber} (notificação #{notice}).",
          {
            ncNumber: content.ncNumber,
            notice: String(content.notificationId),
          },
        ),
      };
    case "nc.escalated_to_capa":
      return {
        title: t("NC escalada para CAPA"),
        message: t("{actor} escalou a {ncNumber} para {capaNumber}.", {
          actor: someone(content.actorName),
          ncNumber: content.ncNumber,
          capaNumber: content.capaNumber,
        }),
      };
    case "service_order.quote_approved":
      return {
        title: t("Orçamento aprovado pelo cliente"),
        message: t("{customer} aprovou o orçamento da {order} ({total}).", {
          customer: content.customerName,
          order: content.serviceOrderNumber,
          total: money(content.totalCents, content.currency),
        }),
      };
    case "service_order.quote_rejected":
      return {
        title: t("Orçamento recusado pelo cliente"),
        message: content.reason
          ? t("{customer} recusou o orçamento da {order}. Motivo: {reason}", {
              customer: content.customerName,
              order: content.serviceOrderNumber,
              reason: content.reason,
            })
          : t("{customer} recusou o orçamento da {order}.", {
              customer: content.customerName,
              order: content.serviceOrderNumber,
            }),
      };
    case "visit.scheduled":
      return {
        title: t("Nova visita no local"),
        message: t(
          "{actor} agendou uma visita ao cliente {customer} ({date}) para você.",
          {
            actor: someone(content.actorName),
            customer: content.customerName,
            date: visitDay(content.scheduledAt),
          },
        ),
      };
    case "visit.scheduled_self":
      return {
        title: t("Nova visita no local"),
        message: t("Você assumiu a visita ao cliente {customer} ({date}).", {
          customer: content.customerName,
          date: visitDay(content.scheduledAt),
        }),
      };
    case "visit.rescheduled":
      return {
        title: t("Visita no local reagendada"),
        message: t(
          "A visita ao cliente {customer} foi reagendada para {date}.",
          {
            customer: content.customerName,
            date: visitDay(content.scheduledAt),
          },
        ),
      };
    case "visit.cancelled":
      return {
        title: t("Visita no local cancelada"),
        message: content.reason
          ? t(
              "A visita ao cliente {customer} foi cancelada. Motivo: {reason}",
              {
                customer: content.customerName,
                reason: content.reason,
              },
            )
          : t("A visita ao cliente {customer} foi cancelada.", {
              customer: content.customerName,
            }),
      };
    case "visit.reminder":
      return {
        title: t("Lembrete de visita no local"),
        message: t("Lembrete: visita ao cliente {customer} em {date}.", {
          customer: content.customerName,
          date: visitDay(content.scheduledAt),
        }),
      };
    case "visit.customer_confirmed":
      return {
        title: t("Cliente confirmou presença na visita"),
        message: t(
          "{customer} confirmou que estará pronto para receber o técnico em {date}.",
          {
            customer: content.customerName,
            date: visitDay(content.scheduledAt),
          },
        ),
      };
    case "visit.reschedule_requested":
      return {
        title: t("Cliente solicitou reagendamento de visita"),
        message: t(
          "{customer} solicitou o reagendamento da visita de {date}. Aceite ou recuse a solicitação.",
          {
            customer: content.customerName,
            date: visitDay(content.scheduledAt),
          },
        ),
      };
    case "portal.request.under_review":
      return {
        title: t("Solicitação em análise"),
        message: t("{lab} começou a analisar a solicitação #{request}.", {
          lab: content.labName,
          request: String(content.requestId),
        }),
      };
    case "portal.request.approved":
      return {
        title: t("Solicitação de calibração aprovada"),
        message: t("{lab} aprovou a solicitação #{request}.", {
          lab: content.labName,
          request: String(content.requestId),
        }),
      };
    case "portal.request.rejected":
      return {
        title: t("Solicitação de calibração recusada"),
        message: t("{lab} recusou a solicitação #{request}. Motivo: {reason}", {
          lab: content.labName,
          request: String(content.requestId),
          reason: content.reason,
        }),
      };
    case "portal.request.converted":
      return {
        title: t("Solicitação convertida em calibrações"),
        message: t(
          "{lab} converteu a solicitação #{request} em {calibrations}.",
          {
            lab: content.labName,
            request: String(content.requestId),
            calibrations: t(
              "{count, plural, =0 {0 calibrações} one {# calibração} other {# calibrações}}",
              { count: content.jobCount },
            ),
          },
        ),
      };
    case "portal.certificate.ready":
      return {
        title: t("Certificado de calibração disponível"),
        message: t(
          "O certificado da calibração {jobCode} está pronto para download no portal.",
          { jobCode: content.jobCode },
        ),
      };
    case "portal.asset.out_of_tolerance":
      return {
        title: t("Ação requerida: avaliar impacto"),
        message: t(
          "O instrumento {asset} foi reprovado na condição “como recebido” na calibração {jobCode}. Avalie o impacto sobre medições anteriores no portal.",
          { asset: content.assetTag, jobCode: content.jobCode },
        ),
      };
    case "portal.audit_pack.ready":
      return {
        title: t("Pacote de auditoria disponível"),
        message: t(
          "O pacote de auditoria do período {from} a {to} está pronto para download no portal.",
          { from: date(content.dateFrom), to: date(content.dateTo) },
        ),
      };
    case "portal.certificate.amended":
      return {
        title: t("Certificado de calibração retificado"),
        message: content.reason
          ? t(
              "O certificado {original} foi retificado. Novo certificado: {amended}. Motivo: {reason}",
              {
                original: content.originalJobCode,
                amended: content.amendedJobCode,
                reason: content.reason,
              },
            )
          : t(
              "O certificado {original} foi retificado. Novo certificado: {amended}.",
              {
                original: content.originalJobCode,
                amended: content.amendedJobCode,
              },
            ),
      };
    case "portal.visit.confirmed":
      return {
        title: t("Visita no local confirmada"),
        message: content.technicianName
          ? t(
              "{lab} confirmou a visita de calibração no local para {date} com o técnico {technician}.",
              {
                lab: content.labName,
                date: visitDay(content.scheduledAt),
                technician: content.technicianName,
              },
            )
          : t("{lab} confirmou a visita de calibração no local para {date}.", {
              lab: content.labName,
              date: visitDay(content.scheduledAt),
            }),
      };
    case "portal.visit.rescheduled":
      return {
        title: t("Visita no local reagendada"),
        message: t(
          "{lab} reagendou sua visita de calibração no local para {date}.",
          { lab: content.labName, date: visitDay(content.scheduledAt) },
        ),
      };
    case "portal.visit.cancelled":
      return {
        title: t("Visita no local cancelada"),
        message: content.reason
          ? t(
              "{lab} cancelou sua visita de calibração no local. Motivo: {reason}",
              { lab: content.labName, reason: content.reason },
            )
          : t("{lab} cancelou sua visita de calibração no local.", {
              lab: content.labName,
            }),
      };
    case "portal.visit.reminder":
      return {
        title: t("Lembrete de visita no local"),
        message: t(
          "Lembrete: {lab} fará a visita de calibração no local em {date}.",
          { lab: content.labName, date: visitDay(content.scheduledAt) },
        ),
      };
    case "portal.visit.reschedule_declined":
      return {
        title: t("Reagendamento não foi possível"),
        message: content.reason
          ? t("{lab} não pôde reagendar a visita de {date}: {reason}", {
              lab: content.labName,
              date: visitDay(content.scheduledAt),
              reason: content.reason,
            })
          : t(
              "{lab} não pôde reagendar a visita de {date}. A data original está mantida.",
              { lab: content.labName, date: visitDay(content.scheduledAt) },
            ),
      };
  }
}
