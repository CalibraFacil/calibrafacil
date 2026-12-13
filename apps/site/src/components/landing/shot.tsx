import type { ReactNode } from "react";

import { cn } from "@calibra-facil/ui/utils";

import type { Locale } from "@calibra-facil/i18n/locales";

import { pageLocale } from "@/i18n";

/*
 * Screenshots of the real app, captured from the demo laboratory at the CSS
 * width they are shown at, once per pixel density (1× and 2×; 2× and 3× on a
 * phone), so the browser never resamples UI text. Published in public/shots
 * as `<name>[-<theme>]-<width>.webp`, lossless: for UI text it is smaller
 * than a lossy AVIF and keeps every edge (no chroma subsampling).
 *
 * The app speaks the page's language: each language's captures are in its
 * own folder (public/shots for pt-BR, public/shots/en, /fr and /es), under
 * the same names (scripts/capture-shots.mjs). A shot of the issued
 * certificate, which is pt-BR in every language, is shared.
 *
 * A themed shot renders one <picture> per theme and the page's own `.dark`
 * class hides the other, so the shot follows the theme switch as well as
 * the OS scheme. Every image is lazy: the hidden theme's picture
 * is not rendered, so it is never fetched.
 */

type Variant = {
  /** The published name, without theme and width. */
  name: string;
  /** Intrinsic size at the larger width, for the aspect ratio. */
  width: number;
  height: number;
  /** Another language's capture height at the larger width, where the app
      in that language is taller or shorter than in pt-BR (same width and
      framing). */
  heights?: Partial<Record<Locale, number>>;
  /** The two published widths, smaller first. */
  widths: readonly [number, number];
  sizes: string;
};

export type ShotSpec = {
  alt: string;
  desktop: Variant;
  /** A phone capture, used below 640px wide. */
  phone?: Variant;
  /** Its own crop for 640–1023px (a tablet), so it is not the desktop
      image shrunk. */
  tablet?: Variant;
  /** False for an image that looks the same in both themes (paper). */
  themed?: boolean;
  /** False for an image that is the same in every language (the issued
      certificate, always pt-BR). */
  localized?: boolean;
};

const PHONE_MEDIA = "(max-width: 639px)";
const TABLET_MEDIA = "(min-width: 640px) and (max-width: 1023px)";

/** Where each language's captures are published. */
const FOLDERS = {
  "pt-BR": "/shots/",
  en: "/shots/en/",
  "fr-CA": "/shots/fr/",
  es: "/shots/es/",
} as const satisfies Record<Locale, string>;

/** The language a shot's files are in: the page's, or pt-BR when shared. */
function shotLocale(spec: ShotSpec): Locale {
  return spec.localized === false ? "pt-BR" : pageLocale();
}

/** The folder of a shot's files: one per page language, unless shared. */
function folder(spec: ShotSpec): string {
  return FOLDERS[shotLocale(spec)];
}

/** A variant's intrinsic height in the page's language. */
function heightOf(spec: ShotSpec, variant: Variant): number {
  return variant.heights?.[shotLocale(spec)] ?? variant.height;
}

function file(
  dir: string,
  variant: Variant,
  theme: string | null,
  width: number,
  format: string,
) {
  return `${dir}${variant.name}${theme ? `-${theme}` : ""}-${width}.${format}`;
}

function srcSet(
  dir: string,
  variant: Variant,
  theme: string | null,
  format: string,
) {
  return variant.widths
    .map((width) => `${file(dir, variant, theme, width, format)} ${width}w`)
    .join(", ");
}

function Picture({
  spec,
  theme,
  className,
  imgClassName,
}: {
  spec: ShotSpec;
  theme: "light" | "dark" | null;
  className?: string;
  imgClassName?: string;
}) {
  const { desktop, phone, tablet } = spec;
  const dir = folder(spec);
  const directed = [
    phone ? { key: "phone", media: PHONE_MEDIA, variant: phone } : null,
    tablet ? { key: "tablet", media: TABLET_MEDIA, variant: tablet } : null,
  ].filter((entry) => entry !== null);
  return (
    <picture
      data-theme={theme ?? undefined}
      className={cn(
        // The page's .dark class picks the picture (the theme switch and
        // the OS scheme both set it); the hidden one is never rendered, so
        // its lazy image is never fetched.
        theme === "dark" ? "hidden dark:block" : "block",
        theme === "light" && "dark:hidden",
        className,
      )}
    >
      {directed.map(({ key, media, variant }) => (
        <source
          key={key}
          media={media}
          type="image/webp"
          srcSet={srcSet(dir, variant, theme, "webp")}
          sizes={variant.sizes}
          width={variant.width}
          height={heightOf(spec, variant)}
        />
      ))}
      <img
        src={file(dir, desktop, theme, desktop.widths[0], "webp")}
        srcSet={srcSet(dir, desktop, theme, "webp")}
        sizes={desktop.sizes}
        width={desktop.width}
        height={heightOf(spec, desktop)}
        alt={spec.alt}
        loading="lazy"
        decoding="async"
        className={cn("block h-auto w-full", imgClassName)}
      />
    </picture>
  );
}

/** A screenshot, in the reader's theme when it has one per theme. */
export function Shot({
  spec,
  className,
  imgClassName,
}: {
  spec: ShotSpec;
  className?: string;
  imgClassName?: string;
}) {
  if (spec.themed === false) {
    return (
      <Picture
        spec={spec}
        theme={null}
        className={className}
        imgClassName={imgClassName}
      />
    );
  }
  return (
    <>
      <Picture
        spec={spec}
        theme="light"
        className={className}
        imgClassName={imgClassName}
      />
      <Picture
        spec={spec}
        theme="dark"
        className={className}
        imgClassName={imgClassName}
      />
    </>
  );
}

/**
 * The one frame every product picture sits in: a 1px ring and one soft
 * shadow (styles.css .c-frame), the same corner everywhere. The ring is a
 * box-shadow, so the picture inside keeps the exact width it was captured at.
 */
export function Frame({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn("c-frame bg-s1", className)}>{children}</div>;
}
