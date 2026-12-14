import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

export type StatusToneClasses = {
  surface: string;
  text: string;
  dot: string;
  tile: string;
  value: string;
  icon: string;
  alert: string;
};

export const STATUS_TONE: Record<SignalTone, StatusToneClasses> = {
  ok: {
    surface: "bg-success/8 text-success-foreground dark:bg-success/16",
    text: "text-success-foreground",
    dot: "bg-success",
    tile: "bg-success/4",
    value: "text-success-foreground",
    icon: "text-success",
    alert:
      "border-success/32 bg-success/4 text-foreground [&>svg]:text-success",
  },
  critical: {
    surface:
      "bg-destructive/8 text-destructive-foreground dark:bg-destructive/16",
    text: "text-destructive-foreground",
    dot: "bg-destructive",
    tile: "bg-destructive/4",
    value: "text-destructive-foreground",
    icon: "text-destructive",
    alert:
      "border-destructive/32 bg-destructive/4 text-foreground [&>svg]:text-destructive",
  },
  warning: {
    surface: "bg-warning/8 text-warning-foreground dark:bg-warning/16",
    text: "text-warning-foreground",
    dot: "bg-warning",
    tile: "bg-warning/4",
    value: "text-warning-foreground",
    icon: "text-warning",
    alert:
      "border-warning/32 bg-warning/4 text-foreground [&>svg]:text-warning",
  },
  info: {
    surface: "bg-info/8 text-info-foreground dark:bg-info/16",
    text: "text-info-foreground",
    dot: "bg-info",
    tile: "bg-info/4",
    value: "text-info-foreground",
    icon: "text-info",
    alert: "border-info/32 bg-info/4 text-foreground [&>svg]:text-info",
  },
  neutral: {
    surface: "bg-muted text-muted-foreground",
    text: "text-muted-foreground",
    dot: "bg-muted-foreground/64",
    tile: "bg-card",
    value: "text-foreground",
    icon: "text-muted-foreground",
    alert:
      "border-border bg-transparent text-card-foreground dark:bg-input/32 [&>svg]:text-muted-foreground",
  },
};
