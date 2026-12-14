import type { LucideIcon } from "lucide-react";

export function RecordIconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden
      className="flex size-10 items-center justify-center rounded-xl border bg-card text-primary shadow-xs/5"
    >
      <Icon className="size-5" />
    </span>
  );
}
