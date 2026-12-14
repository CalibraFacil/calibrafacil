import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import {
  PORTAL_NOTIFICATION_TYPES,
  type PortalNotificationType,
} from "@calibra-facil/schemas/notification-types";
import {
  CalendarDaysIcon,
  CircleCheckIcon,
  CircleXIcon,
  FileIcon,
  FolderOpenIcon,
  NotebookIcon,
  TriangleAlertIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";

type NotificationTypeMeta = {
  icon: LucideIcon;
  tone: SignalTone;
  label: string;
  description: string;
};

type NotificationTypeDef = Omit<
  NotificationTypeMeta,
  "label" | "description"
> & {
  label: MessageDescriptor;
  description?: MessageDescriptor;
};

const TYPE_META: Record<PortalNotificationType, NotificationTypeDef> = {
  CERTIFICATE_READY: {
    icon: FileIcon,
    tone: "ok",
    label: msg`Certificado disponível`,
    description: msg`Um novo certificado de calibração foi liberado.`,
  },
  CERTIFICATE_AMENDED: {
    icon: TriangleAlertIcon,
    tone: "warning",
    label: msg`Certificado retificado`,
    description: msg`Um certificado emitido foi substituído por versão corrigida.`,
  },
  AUDIT_PACK_READY: {
    icon: FolderOpenIcon,
    tone: "info",
    label: msg`Pacote de auditoria pronto`,
    description: msg`O pacote de certificados solicitado está pronto.`,
  },
  CALIBRATION_REQUEST_UNDER_REVIEW: {
    icon: NotebookIcon,
    tone: "info",
    label: msg`Solicitação em análise`,
    description: msg`O laboratório começou a analisar sua solicitação.`,
  },
  CALIBRATION_REQUEST_APPROVED: {
    icon: CircleCheckIcon,
    tone: "ok",
    label: msg`Solicitação aprovada`,
    description: msg`Sua solicitação de calibração foi aprovada.`,
  },
  CALIBRATION_REQUEST_REJECTED: {
    icon: CircleXIcon,
    tone: "critical",
    label: msg`Solicitação recusada`,
    description: msg`Sua solicitação de calibração foi recusada.`,
  },
  CALIBRATION_REQUEST_CONVERTED: {
    icon: WrenchIcon,
    tone: "ok",
    label: msg`Solicitação virou calibrações`,
    description: msg`Sua solicitação foi convertida em calibrações.`,
  },
  VISIT_CONFIRMED: {
    icon: CalendarDaysIcon,
    tone: "ok",
    label: msg`Visita confirmada`,
    description: msg`Uma visita no local foi confirmada com data e técnico.`,
  },
  VISIT_RESCHEDULED: {
    icon: CalendarDaysIcon,
    tone: "warning",
    label: msg`Visita remarcada`,
    description: msg`A data de uma visita no local foi alterada.`,
  },
  VISIT_CANCELLED: {
    icon: CircleXIcon,
    tone: "critical",
    label: msg`Visita cancelada`,
    description: msg`Uma visita no local foi cancelada.`,
  },
  VISIT_REMINDER: {
    icon: CalendarDaysIcon,
    tone: "info",
    label: msg`Lembrete de visita`,
    description: msg`Uma visita no local está próxima.`,
  },
  VISIT_RESCHEDULE_DECLINED: {
    icon: CircleXIcon,
    tone: "warning",
    label: msg`Reagendamento não atendido`,
    description: msg`O laboratório não pôde atender sua solicitação de reagendamento.`,
  },
  ASSET_FOUND_OUT_OF_TOLERANCE: {
    icon: TriangleAlertIcon,
    tone: "critical",
    label: msg`Resultado fora de tolerância`,
    description: msg`Um instrumento seu foi encontrado fora de tolerância.`,
  },
};

const FALLBACK_META: NotificationTypeDef = {
  icon: FileIcon,
  tone: "neutral",
  label: msg`Notificação`,
};

const PORTAL_NOTIFICATION_TYPE_SET: ReadonlySet<string> = new Set(
  PORTAL_NOTIFICATION_TYPES,
);

function isPortalNotificationType(
  type: string,
): type is PortalNotificationType {
  return PORTAL_NOTIFICATION_TYPE_SET.has(type);
}

export function getNotificationTypeMeta(type: string): NotificationTypeMeta {
  const def = isPortalNotificationType(type) ? TYPE_META[type] : FALLBACK_META;
  return {
    icon: def.icon,
    tone: def.tone,
    label: i18n._(def.label),
    description: def.description ? i18n._(def.description) : "",
  };
}

export const PREFERENCE_GROUPS: Array<{
  label: MessageDescriptor;
  types: Array<PortalNotificationType>;
}> = [
  {
    label: msg`Certificados`,
    types: ["CERTIFICATE_READY", "CERTIFICATE_AMENDED", "AUDIT_PACK_READY"],
  },
  {
    label: msg`Solicitações`,
    types: [
      "CALIBRATION_REQUEST_UNDER_REVIEW",
      "CALIBRATION_REQUEST_APPROVED",
      "CALIBRATION_REQUEST_REJECTED",
      "CALIBRATION_REQUEST_CONVERTED",
    ],
  },
  {
    label: msg`Visitas`,
    types: [
      "VISIT_CONFIRMED",
      "VISIT_RESCHEDULED",
      "VISIT_RESCHEDULE_DECLINED",
      "VISIT_CANCELLED",
      "VISIT_REMINDER",
    ],
  },
  {
    label: msg`Qualidade`,
    types: ["ASSET_FOUND_OUT_OF_TOLERANCE"],
  },
];

export type NormalizedActionUrl =
  | { kind: "internal"; to: string }
  | { kind: "external"; href: string };

export function normalizeActionUrl(
  actionUrl: string | null | undefined,
): NormalizedActionUrl | null {
  if (!actionUrl) return null;
  if (/^https?:\/\//i.test(actionUrl)) {
    return { kind: "external", href: actionUrl };
  }
  if (actionUrl === "/portal" || actionUrl.startsWith("/portal/")) {
    const path = actionUrl.replace(/^\/portal(?=\/|$)/, "");
    return { kind: "internal", to: path === "" ? "/" : path };
  }
  if (actionUrl.startsWith("/")) {
    return { kind: "internal", to: actionUrl };
  }
  return { kind: "internal", to: `/${actionUrl}` };
}

export function formatBadgeCount(count: number): string {
  return count > 9 ? "9+" : String(count);
}
