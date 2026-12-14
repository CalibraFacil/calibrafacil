/** @jsxRuntime automatic */
/** @jsxImportSource react */
import type { ReactNode } from "react";
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import {
  Badge,
  DetailRow,
  EmailLayout,
  type EmailBrand,
} from "./components/email-layout";

const BADGE_VARIANT_BY_TONE = {
  ok: "success",
  critical: "error",
  warning: "warning",
  info: "info",
  neutral: "info",
} as const satisfies Record<
  SignalTone,
  "success" | "error" | "warning" | "info"
>;

export function ServiceOrderStatusBadge({
  status,
  children,
}: {
  status: ServiceOrderStatus;
  children: ReactNode;
}) {
  return (
    <Badge variant={BADGE_VARIANT_BY_TONE[SERVICE_ORDER_STATUS.tone(status)]}>
      {children}
    </Badge>
  );
}

export function ServiceOrderStatusRow({
  status,
}: {
  status: ServiceOrderStatus;
}) {
  return (
    <DetailRow label="Status" value={SERVICE_ORDER_STATUS.label(status)} />
  );
}

export interface ServiceOrderEmailLayoutProps {
  previewText: string;
  brand?: EmailBrand;
  footerNote?: string;
  children: ReactNode;
}

export function ServiceOrderEmailLayout({
  previewText,
  brand,
  footerNote,
  children,
}: ServiceOrderEmailLayoutProps) {
  return (
    <EmailLayout
      previewText={previewText}
      brand={brand}
      footerNote={footerNote}
    >
      {children}
    </EmailLayout>
  );
}

export type { EmailBrand };
