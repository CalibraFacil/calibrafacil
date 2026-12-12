import type { LucideIcon } from "lucide-react";

/**
 * The 40px icon tile a `PageHeader` shows as `media`: the record's kind in the
 * brand colour on a card surface (same tile as the lab app's headers).
 */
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
