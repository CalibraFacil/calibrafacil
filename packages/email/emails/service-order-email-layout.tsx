/** @jsxRuntime automatic */
/** @jsxImportSource react */
import type { ReactNode } from "react";
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { Badge, EmailLayout, type EmailBrand } from "./components/email-layout";
import type { EmailLocale, EmailText } from "../src/i18n";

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

export function serviceOrderStatusLabel(
  { vocabulary }: EmailText,
  status: ServiceOrderStatus,
): string {
  const presentation = SERVICE_ORDER_STATUS.presentation[status];
  return vocabulary(presentation.label, presentation.labelContext);
}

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

export interface ServiceOrderEmailLayoutProps {
  locale: EmailLocale;
  previewText: string;
  brand?: EmailBrand;
  footerNote?: string;
  children: ReactNode;
}

export function ServiceOrderEmailLayout({
  locale,
  previewText,
  brand,
  footerNote,
  children,
}: ServiceOrderEmailLayoutProps) {
  return (
    <EmailLayout
      locale={locale}
      previewText={previewText}
      brand={brand}
      footerNote={footerNote}
    >
      {children}
    </EmailLayout>
  );
}

export type { EmailBrand };
