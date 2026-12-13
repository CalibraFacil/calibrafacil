import { t } from "@lingui/core/macro";
import { Link, useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";

import { buttonVariants } from "@calibra-facil/ui/button-variants";
import {
  ACTION_BUTTON_CLASS,
  PANEL_CLASS,
} from "@calibra-facil/ui/panel-styles";
import { cn } from "@calibra-facil/ui/utils";
import { reportClientError } from "@calibra-facil/shared/client-error";

/*
 * These boundaries are wired into the router, so they ship in the initial
 * bundle graph. They wear the instrument-panel look through its style
 * constants (`panel-styles`) instead of importing `instrument-panel.tsx`
 * (which pulls `motion` and the tooltip stack), and draw their two glyphs
 * inline (Lucide's `triangle-alert` and `compass`), so no icon module joins
 * first paint.
 */

function AlertGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function CompassGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z" />
    </svg>
  );
}

function BoundaryShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center p-4">
      {children}
    </div>
  );
}

function BoundaryPanel({
  tone,
  icon,
  title,
  description,
  children,
  role,
}: {
  tone: "critical" | "neutral";
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
  role?: "alert";
}) {
  return (
    <section
      role={role}
      className={cn(PANEL_CLASS, "w-full max-w-md space-y-5 p-6")}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            tone === "critical"
              ? "bg-destructive/10 text-destructive-foreground"
              : "bg-muted/60 text-muted-foreground",
          )}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <h2 className="text-balance text-base font-semibold sm:text-lg">
            {title}
          </h2>
          <p className="mt-1 text-pretty text-sm text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

/**
 * Router-level error boundary. Reporting happens in `defaultOnCatch` (below),
 * not here, so it needs no effect and fires once per caught error.
 */
function RouteErrorFallback({ reset }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <BoundaryShell>
      <BoundaryPanel
        role="alert"
        tone="critical"
        icon={<AlertGlyph />}
        title={t`Algo deu errado ao carregar esta página`}
        description={t`O erro foi registrado. Tente novamente; se o problema continuar, volte ao início.`}
      >
        <button
          type="button"
          className={cn(buttonVariants(), ACTION_BUTTON_CLASS)}
          onClick={() => {
            reset();
            void router.invalidate();
          }}
        >
          {t`Tentar novamente`}
        </button>
        <Link
          to="/"
          className={cn(
            buttonVariants({ variant: "outline" }),
            ACTION_BUTTON_CLASS,
          )}
        >
          {t`Ir para o início`}
        </Link>
      </BoundaryPanel>
    </BoundaryShell>
  );
}

export function RoutePendingFallback() {
  return (
    <BoundaryShell>
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <span
          aria-hidden="true"
          className="size-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground"
        />
        <span>{t`Carregando…`}</span>
      </div>
    </BoundaryShell>
  );
}

function RouteNotFoundFallback() {
  return (
    <BoundaryShell>
      <BoundaryPanel
        tone="neutral"
        icon={<CompassGlyph />}
        title={t`Página não encontrada`}
        description={t`O endereço pode ter mudado ou o conteúdo não está mais disponível.`}
      >
        <Link to="/" className={cn(buttonVariants(), ACTION_BUTTON_CLASS)}>
          {t`Ir para o início`}
        </Link>
      </BoundaryPanel>
    </BoundaryShell>
  );
}

/** Spread into `createRouter` so every route inherits the boundaries. */
export const routeBoundaryOptions = {
  defaultErrorComponent: RouteErrorFallback,
  defaultPendingComponent: RoutePendingFallback,
  defaultNotFoundComponent: RouteNotFoundFallback,
  defaultOnCatch: (error: Error, info: { componentStack?: string | null }) => {
    reportClientError(error, {
      app: "portal",
      route: typeof window === "undefined" ? "" : window.location.pathname,
      componentStack: info.componentStack,
    });
  },
};
