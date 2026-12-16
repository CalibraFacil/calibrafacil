import { plural, t } from "@lingui/core/macro";

import type { PortalNotificationContent } from "@calibra-facil/contracts/notification-content";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";

export type NotificationText = { title: string; message: string };

function visitDay(value: string | null): string {
  return value ? formatInstant(value, "date") : t`data a confirmar`;
}

export function notificationText(
  content: PortalNotificationContent,
): NotificationText {
  switch (content.key) {
    case "portal.request.under_review": {
      const lab = content.labName;
      const request = content.requestId;
      return {
        title: t`Solicitação em análise`,
        message: t`${lab} começou a analisar a solicitação #${request}.`,
      };
    }
    case "portal.request.approved": {
      const lab = content.labName;
      const request = content.requestId;
      return {
        title: t`Solicitação de calibração aprovada`,
        message: t`${lab} aprovou a solicitação #${request}.`,
      };
    }
    case "portal.request.rejected": {
      const lab = content.labName;
      const request = content.requestId;
      const reason = content.reason;
      return {
        title: t`Solicitação de calibração recusada`,
        message: t`${lab} recusou a solicitação #${request}. Motivo: ${reason}`,
      };
    }
    case "portal.request.converted": {
      const lab = content.labName;
      const request = content.requestId;
      const calibrations = plural(content.jobCount, {
        0: "0 calibrações",
        one: "# calibração",
        other: "# calibrações",
      });
      return {
        title: t`Solicitação convertida em calibrações`,
        message: t`${lab} converteu a solicitação #${request} em ${calibrations}.`,
      };
    }
    case "portal.certificate.ready": {
      const jobCode = content.jobCode;
      return {
        title: t`Certificado de calibração disponível`,
        message: t`O certificado da calibração ${jobCode} está pronto para download no portal.`,
      };
    }
    case "portal.asset.out_of_tolerance": {
      const asset = content.assetTag;
      const jobCode = content.jobCode;
      return {
        title: t`Ação requerida: avaliar impacto`,
        message: t`O instrumento ${asset} foi reprovado na condição “como recebido” na calibração ${jobCode}. Avalie o impacto sobre medições anteriores no portal.`,
      };
    }
    case "portal.audit_pack.ready": {
      const from = formatCalendarDate(content.dateFrom);
      const to = formatCalendarDate(content.dateTo);
      return {
        title: t`Pacote de auditoria disponível`,
        message: t`O pacote de auditoria do período ${from} a ${to} está pronto para download no portal.`,
      };
    }
    case "portal.certificate.amended": {
      const original = content.originalJobCode;
      const amended = content.amendedJobCode;
      const reason = content.reason;
      return {
        title: t`Certificado de calibração retificado`,
        message: reason
          ? t`O certificado ${original} foi retificado. Novo certificado: ${amended}. Motivo: ${reason}`
          : t`O certificado ${original} foi retificado. Novo certificado: ${amended}.`,
      };
    }
    case "portal.visit.confirmed": {
      const lab = content.labName;
      const date = visitDay(content.scheduledAt);
      const technician = content.technicianName;
      return {
        title: t`Visita no local confirmada`,
        message: technician
          ? t`${lab} confirmou a visita de calibração no local para ${date} com o técnico ${technician}.`
          : t`${lab} confirmou a visita de calibração no local para ${date}.`,
      };
    }
    case "portal.visit.rescheduled": {
      const lab = content.labName;
      const date = visitDay(content.scheduledAt);
      return {
        title: t`Visita no local reagendada`,
        message: t`${lab} reagendou sua visita de calibração no local para ${date}.`,
      };
    }
    case "portal.visit.cancelled": {
      const lab = content.labName;
      const reason = content.reason;
      return {
        title: t`Visita no local cancelada`,
        message: reason
          ? t`${lab} cancelou sua visita de calibração no local. Motivo: ${reason}`
          : t`${lab} cancelou sua visita de calibração no local.`,
      };
    }
    case "portal.visit.reminder": {
      const lab = content.labName;
      const date = visitDay(content.scheduledAt);
      return {
        title: t`Lembrete de visita no local`,
        message: t`Lembrete: ${lab} fará a visita de calibração no local em ${date}.`,
      };
    }
    case "portal.visit.reschedule_declined": {
      const lab = content.labName;
      const date = visitDay(content.scheduledAt);
      const reason = content.reason;
      return {
        title: t`Reagendamento não foi possível`,
        message: reason
          ? t`${lab} não pôde reagendar a visita de ${date}: ${reason}`
          : t`${lab} não pôde reagendar a visita de ${date}. A data original está mantida.`,
      };
    }
  }
}
