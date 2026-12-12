import type { ReactNode } from "react";

import { cn } from "@calibra-facil/ui/utils";

/*
 * Screenshots of the real app, captured from the demo laboratory at the CSS
 * width they are shown at, once per pixel density (1× and 2×; 2× and 3× on a
 * phone), so the browser never resamples UI text. Published in public/shots
 * as `<name>[-<theme>]-<width>.webp`, lossless: for UI text it is smaller
 * than a lossy AVIF and keeps every edge (no chroma subsampling).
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
};

const PHONE_MEDIA = "(max-width: 639px)";
const TABLET_MEDIA = "(min-width: 640px) and (max-width: 1023px)";

function file(
  variant: Variant,
  theme: string | null,
  width: number,
  format: string,
) {
  return `/shots/${variant.name}${theme ? `-${theme}` : ""}-${width}.${format}`;
}

function srcSet(variant: Variant, theme: string | null, format: string) {
  return variant.widths
    .map((width) => `${file(variant, theme, width, format)} ${width}w`)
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
          srcSet={srcSet(variant, theme, "webp")}
          sizes={variant.sizes}
          width={variant.width}
          height={variant.height}
        />
      ))}
      <img
        src={file(desktop, theme, desktop.widths[0], "webp")}
        srcSet={srcSet(desktop, theme, "webp")}
        sizes={desktop.sizes}
        width={desktop.width}
        height={desktop.height}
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
