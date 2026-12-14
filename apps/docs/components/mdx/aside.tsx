"use client";

import { CircleCheck, Info, OctagonAlert, TriangleAlert } from "lucide-react";
import { useI18n } from "fumadocs-ui/contexts/i18n";
import type { ComponentType, ReactNode } from "react";

type AsideType = "note" | "tip" | "caution" | "danger";

const TONES: Record<
  AsideType,
  {
    label: { "pt-BR": string; en: string };
    Icon: ComponentType<{ className?: string }>;
    accent: string;
  }
> = {
  note: {
    label: { "pt-BR": "Nota", en: "Note" },
    Icon: Info,
    accent: "text-info-foreground",
  },
  tip: {
    label: { "pt-BR": "Dica", en: "Tip" },
    Icon: CircleCheck,
    accent: "text-success-foreground",
  },
  caution: {
    label: { "pt-BR": "Atenção", en: "Caution" },
    Icon: TriangleAlert,
    accent: "text-warning-foreground",
  },
  danger: {
    label: { "pt-BR": "Perigo", en: "Danger" },
    Icon: OctagonAlert,
    accent: "text-destructive-foreground",
  },
};

export function Aside({
  type = "note",
  title,
  children,
}: {
  type?: AsideType;
  title?: string;
  children?: ReactNode;
}) {
  const tone = TONES[type];
  const { locale } = useI18n();
  const label = locale === "en" ? tone.label.en : tone.label["pt-BR"];
  return (
    <div
      role="note"
      data-aside={type}
      className="my-6 rounded-xl border px-4 py-3.5 text-[0.9375rem] leading-relaxed text-fd-card-foreground"
    >
      <p
        className={`not-prose mb-1.5 flex items-center gap-2 text-[0.8125rem] font-semibold tracking-tight ${tone.accent}`}
      >
        <tone.Icon className="size-4 shrink-0" aria-hidden="true" />
        {title ?? label}
      </p>
      <div className="min-w-0 text-fd-foreground/90 [&>:first-child]:mt-0 [&>:last-child]:mb-0 [&_p]:my-2">
        {children}
      </div>
    </div>
  );
}
