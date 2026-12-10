import type { ImgHTMLAttributes } from "react";

import { cn } from "@calibra-facil/ui/utils";

/**
 * An image with a light and a dark file. The site's dark theme follows the
 * OS color scheme (index.html sets `.dark` from the same media query), so a
 * <picture> whose dark source answers to `prefers-color-scheme` shows the file
 * the theme needs and the browser downloads only that one.
 */
function SchemeImage({
  light,
  dark,
  ...image
}: { light: string; dark: string } & Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  "src" | "srcSet"
>) {
  return (
    <picture className="contents">
      <source media="(prefers-color-scheme: dark)" srcSet={dark} />
      <img src={light} draggable={false} {...image} />
    </picture>
  );
}

/** The logo mark and the wordmark. The mark ships a light and a dark file. */
export function BrandLockup({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="relative inline-flex size-7 shrink-0">
        <SchemeImage
          light="/logo-mark-light.svg"
          dark="/logo-mark-dark.svg"
          alt=""
          aria-hidden
          width={28}
          height={28}
          className="size-full"
        />
      </span>
      <span className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">
        CalibraFácil
      </span>
    </span>
  );
}
