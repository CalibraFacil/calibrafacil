import type { ReactNode } from "react";

import { cn } from "@calibra-facil/ui/utils";

import type { Locale } from "@calibra-facil/i18n/locales";

import { pageLocale } from "@/i18n";

type Variant = {
  name: string;
  width: number;
  height: number;
  heights?: Partial<Record<Locale, number>>;
  widths: readonly [number, number];
  sizes: string;
};

export type ShotSpec = {
  alt: string;
  desktop: Variant;
  phone?: Variant;
  tablet?: Variant;
  themed?: boolean;
  localized?: boolean;
};

const PHONE_MEDIA = "(max-width: 639px)";
const TABLET_MEDIA = "(min-width: 640px) and (max-width: 1023px)";

const FOLDERS = {
  "pt-BR": "/shots/",
  en: "/shots/en/",
  "fr-CA": "/shots/fr/",
  es: "/shots/es/",
} as const satisfies Record<Locale, string>;

function shotLocale(spec: ShotSpec): Locale {
  return spec.localized === false ? "pt-BR" : pageLocale();
}

function folder(spec: ShotSpec): string {
  return FOLDERS[shotLocale(spec)];
}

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

export function Frame({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn("c-frame bg-s1", className)}>{children}</div>;
}
