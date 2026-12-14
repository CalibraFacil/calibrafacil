import type { ReactNode } from "react";

export type ToastType = "error" | "info" | "loading" | "success" | "warning";

export interface ToastOptions {
  id?: string;
  description?: ReactNode;
  duration?: number;
  action?: { label: ReactNode; onClick: () => void };
  onDismiss?: () => void;
}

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
