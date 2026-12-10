import Link from "fumadocs-core/link";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  Blocks,
  Braces,
  Building2,
  Calculator,
  ClipboardList,
  FileBadge,
  FilePlus,
  FileText,
  Globe,
  Layers,
  KeyRound,
  Laptop,
  ListChecks,
  Pencil,
  Plug,
  Server,
  Settings,
  ShieldAlert,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

// Icons for <Card icon="...">. The first group are the semantic names the
// landing page uses; the second keeps the Starlight icon names the legacy MDX
// was written with, so those pages get an icon too.
const ICONS = {
  "clipboard-list": ClipboardList,
  calculator: Calculator,
  "file-badge": FileBadge,
  "shield-alert": ShieldAlert,
  "user-check": UserCheck,
  building: Building2,
  plug: Plug,
  "key-round": KeyRound,
  "book-open": BookOpen,
  server: Server,
  braces: Braces,
  blocks: Blocks,
  // Starlight names.
  document: FileText,
  "add-document": FilePlus,
  "approve-check": BadgeCheck,
  star: FileBadge,
  warning: ShieldAlert,
  list: ListChecks,
  "set-square": Layers,
  pencil: Pencil,
  setting: Settings,
  laptop: Laptop,
  external: Globe,
  "open-book": BookOpen,
} satisfies Record<string, LucideIcon>;

type CardIcon = keyof typeof ICONS;

function isCardIcon(name: string): name is CardIcon {
  return name in ICONS;
}

export function Card({
  title,
  icon,
  href,
  children,
}: {
  title?: string;
  icon?: string;
  href?: string;
  /**
   * Words a reader may search the card by (lib/landing-cards.ts): they go to
   * the search index and are not drawn.
   */
  keywords?: string;
  children?: ReactNode;
}) {
  const Icon = icon && isCardIcon(icon) ? ICONS[icon] : null;
  const external = href?.startsWith("http") === true;
  const Arrow = external ? ArrowUpRight : ArrowRight;
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        {Icon ? (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-fd-primary/10 text-fd-primary">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
        {href ? (
          <Arrow
            className={`size-4 shrink-0 text-fd-muted-foreground transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-fd-primary motion-reduce:transition-none ${
              external
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
            }`}
            aria-hidden="true"
          />
        ) : null}
      </div>
      <h3 className="not-prose text-[0.9375rem] font-semibold leading-snug tracking-tight text-fd-foreground">
        {title}
      </h3>
      <div className="text-sm leading-relaxed text-fd-muted-foreground [&_p]:my-0 [&_p+p]:mt-2">
        {children}
      </div>
    </>
  );
  const className =
    "group flex flex-col gap-2.5 rounded-xl border bg-fd-card p-4 text-fd-card-foreground shadow-xs transition-[border-color,background-color] duration-150 @max-lg:col-span-full";

  if (href) {
    return (
      <Link
        href={href}
        data-card
        className={`${className} hover:border-fd-primary/40 hover:bg-fd-primary/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary`}
      >
        {body}
      </Link>
    );
  }
  return (
    <div data-card className={className}>
      {body}
    </div>
  );
}

export function CardGrid({ children }: { children?: ReactNode }) {
  return (
    <div className="not-prose my-6 grid grid-cols-2 gap-3 @container">
      {children}
    </div>
  );
}
