import { cn } from "@calibra-facil/ui/utils";

import { pageLocale, type SiteLocale } from "@/i18n";

type Variant = {
  name: string;
  width: number;
  height: number;
  heights?: Partial<Record<SiteLocale, number>>;
  widths: readonly [number, number];
  sizes: string;
};

export type ShotSpec = {
  alt: string;
  desktop: Variant;
  phone?: Variant;
  tablet?: Variant;
  themed?: boolean;
};

const PHONE_MEDIA = "(max-width: 639px)";
const TABLET_MEDIA = "(min-width: 640px) and (max-width: 1023px)";

const FOLDERS = {
  "pt-BR": "/shots/",
  en: "/shots/en/",
  "fr-CA": "/shots/fr/",
  es: "/shots/es/",
} as const satisfies Record<SiteLocale, string>;

function heightOf(variant: Variant, locale: SiteLocale): number {
  return variant.heights?.[locale] ?? variant.height;
}

export function preloadShot(spec: ShotSpec, locale: SiteLocale) {
  const dark = document.documentElement.classList.contains("dark");
  const theme = spec.themed === false ? null : dark ? "dark" : "light";
  const image = new Image();
  image.sizes = spec.desktop.sizes;
  image.srcset = srcSet(FOLDERS[locale], spec.desktop, theme, "webp");
  return image.decode();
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
  locale,
  className,
  imgClassName,
}: {
  spec: ShotSpec;
  theme: "light" | "dark" | null;
  locale: SiteLocale;
  className?: string;
  imgClassName?: string;
}) {
  const { desktop, phone, tablet } = spec;
  const dir = FOLDERS[locale];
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
          height={heightOf(variant, locale)}
        />
      ))}
      <img
        src={file(dir, desktop, theme, desktop.widths[0], "webp")}
        srcSet={srcSet(dir, desktop, theme, "webp")}
        sizes={desktop.sizes}
        width={desktop.width}
        height={heightOf(desktop, locale)}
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
  locale = pageLocale(),
  className,
  imgClassName,
}: {
  spec: ShotSpec;
  locale?: SiteLocale;
  className?: string;
  imgClassName?: string;
}) {
  if (spec.themed === false) {
    return (
      <Picture
        spec={spec}
        locale={locale}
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
        locale={locale}
        theme="light"
        className={className}
        imgClassName={imgClassName}
      />
      <Picture
        spec={spec}
        locale={locale}
        theme="dark"
        className={className}
        imgClassName={imgClassName}
      />
    </>
  );
}
