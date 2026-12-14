import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { cn } from "@calibra-facil/ui/utils";
import { BrandLockup } from "@/features/branding/brand";

export function PublicShell({
  children,
  align = "center",
  width = "sm",
  footer,
  className,
}: {
  children: ReactNode;
  align?: "center" | "top";
  width?: "sm" | "lg";
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <main
      className={cn(
        "flex min-h-svh flex-col items-center gap-8 bg-muted/40 px-4 py-10 sm:py-14 dark:bg-background",
        align === "center" && "justify-center",
        className,
      )}
    >
      <BrandLockup markClassName="h-7" textClassName="text-base" />
      <div
        className={cn(
          "flex w-full flex-col items-center gap-6",
          width === "sm" ? "max-w-md" : "max-w-3xl",
        )}
      >
        {children}
      </div>
      {footer ? (
        <div className="max-w-md text-center text-xs text-muted-foreground text-pretty">
          {footer}
        </div>
      ) : null}
    </main>
  );
}

export function PublicStatusCard({
  icon: Icon,
  tone = "neutral",
  title,
  description,
  children,
  className,
}: {
  icon: LucideIcon;
  tone?: SignalTone;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border bg-card p-6 text-center shadow-xs/5 sm:p-8",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-11 items-center justify-center rounded-xl",
          tone === "neutral"
            ? "bg-muted text-foreground"
            : STATUS_TONE[tone].surface,
        )}
      >
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-lg font-semibold tracking-tight text-balance">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-muted-foreground text-pretty">
            {description}
          </p>
        ) : null}
      </div>
      {children ? (
        <div className="flex w-full flex-col gap-2">{children}</div>
      ) : null}
    </section>
  );
}
