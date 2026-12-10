import type { ReactNode } from "react";

/*
 * The sonner-shaped `toast` facade, without Base UI.
 *
 * `toast.tsx` (the provider, ~50 KiB with Base UI Toast and its floating-ui
 * dependencies) registers `toastManager` as the sink when it loads. An app that
 * only fires toasts from event handlers can import `toast` from here, keep the
 * provider out of its initial bundle (`React.lazy(() => import(".../toast"))`)
 * and lose nothing: a call made before the provider module has loaded is
 * queued and replayed, in order, the moment it registers.
 *
 * It covers what the apps call: `toast(message)`,
 * `toast.success|error|info|warning(message)`, each with `description`, `id`
 * (showing an id that is still open updates that toast in place, which
 * Base UI does on its own),
 * `duration` (ms; `Infinity` keeps it until dismissed), `action`
 * ({ label, onClick }; the toast closes after the click, as sonner's did) and
 * `onDismiss`. Unlike sonner's, `onDismiss` runs on EVERY close: the user's
 * dismissal, the timeout and the action click alike.
 */

export type ToastType = "error" | "info" | "loading" | "success" | "warning";

export interface ToastOptions {
  id?: string;
  description?: ReactNode;
  duration?: number;
  action?: { label: ReactNode; onClick: () => void };
  onDismiss?: () => void;
}

/** The slice of Base UI's toast manager the facade drives. */
export interface ToastSink {
  add: (options: {
    id: string;
    title: ReactNode;
    description?: ReactNode;
    type?: ToastType;
    priority: "high" | "low";
    timeout?: number;
    onClose?: () => void;
    actionProps?: { children: ReactNode; onClick: () => void };
  }) => unknown;
  close: (id: string) => unknown;
}

let sink: ToastSink | null = null;
let pending: Array<(target: ToastSink) => void> = [];

/** Called by `toast.tsx` once its manager exists; replays queued calls. */
export function registerToastSink(target: ToastSink): void {
  sink = target;
  const queued = pending;
  pending = [];
  for (const run of queued) run(target);
}

function withSink(run: (target: ToastSink) => void): void {
  if (sink) run(sink);
  else pending.push(run);
}

let toastSequence = 0;

function show(
  type: ToastType | undefined,
  message: ReactNode,
  options: ToastOptions = {},
): string {
  toastSequence += 1;
  const id = options.id ?? `toast-${toastSequence}`;
  const { action, duration } = options;
  const priority: "high" | "low" = type === "error" ? "high" : "low";
  withSink((target) => {
    target.add({
      actionProps: action
        ? {
            children: action.label,
            onClick: () => {
              action.onClick();
              target.close(id);
            },
          }
        : undefined,
      description: options.description,
      id,
      onClose: options.onDismiss,
      priority,
      timeout:
        duration === undefined
          ? undefined
          : Number.isFinite(duration)
            ? duration
            : 0,
      title: message,
      type,
    });
  });
  return id;
}

type ToastFn = (message: ReactNode, options?: ToastOptions) => string;

export const toast: ToastFn & {
  success: ToastFn;
  error: ToastFn;
  info: ToastFn;
  warning: ToastFn;
} = Object.assign(
  (message: ReactNode, options?: ToastOptions) =>
    show(undefined, message, options),
  {
    error: (message: ReactNode, options?: ToastOptions) =>
      show("error", message, options),
    info: (message: ReactNode, options?: ToastOptions) =>
      show("info", message, options),
    success: (message: ReactNode, options?: ToastOptions) =>
      show("success", message, options),
    warning: (message: ReactNode, options?: ToastOptions) =>
      show("warning", message, options),
  },
);
