import { cn } from "@calibra-facil/ui/utils";

/**
 * The logo mark's burst (public/logo-mark-*.svg) in one ink, so it takes the
 * text colour of either theme instead of the app icon's blue tile.
 */
const MARK =
  "m127.6 28c-5.08 0-6.15 4.54-6.15 6.92v53.51c0 4.84 3.35 5.96 5.69 5.96 1.8 0 6.05-1.23 6.05-6.2v-53.43c0-3.59-2.22-6.76-5.59-6.76zm-21.49 22.32c-4.89 0.36-36.04 10.91-52.91 44.76-1.67 3.67-2.4 6.2-2.75 7.85-0.95 4.18 2.03 8.48 6.68 8.36 2.57-0.23 4.45-1.93 5.52-5.38 7.81-21.9 23.56-35.18 45.65-43.31 4.04-1.54 4.5-5.51 3.43-8.3-0.95-2.58-3.17-4.06-5.62-3.98zm43.08 0c-4.55 0.36-6.5 4.64-6.04 7.33 0.48 2.83 1.97 4.23 5.21 5.26 19.5 6.26 37.55 20.7 44.08 43.11 1.29 3.99 3.4 5.9 6.45 5.66 4.04-0.35 5.53-4.47 4.58-7.59-7.14-24.94-27.22-44.08-51.37-53.29-1.18-0.36-2.25-0.48-2.91-0.48zm-21.82 64.85c-8.27 0-11.9 8.44-11.9 11.94 0 7.78 6.66 12.9 12.01 12.9 8.16 0 12.14-6.86 11.68-12.95-0.68-7.55-6.63-11.89-11.79-11.89zm-92.91 6.09c-3.8 0.88-5.58 3.67-5.58 6.25 0 4.12 2.45 5.93 4.8 5.93h55.21c4.04 0 5.48-3.69 5.36-6.21-0.11-3.51-3.15-6.09-5.6-5.97h-54.19zm132.2 0.35c-4.16 0.46-6.2 3.53-5.96 6.44 0.11 3.23 2.08 5.64 5.5 5.64h55.55c3.29 0 5.23-3.41 5.12-5.98-0.24-3.75-3.27-6.1-5.96-6.1h-54.25zm-109.8 21.32c-4.13 0.53-5.79 3.96-5.44 7.08 6.83 23.69 27.88 44.34 52.6 53.14 4.87 1.55 6.82-2.04 7.17-4.39 0.56-3.45-1.77-6.12-4.7-7-20.44-6.02-35.13-20.69-43.82-44.26-1.3-3.34-3.62-4.69-5.81-4.57zm140.3 0.13c-3.94 0.23-4.88 2.91-6.06 6.66-7.47 20.64-22.98 35.54-43.66 42.52-3.62 1.23-4.57 3.92-4.57 6.06 0 3.69 2.81 5.58 5.38 5.46 19.5-5.34 42.06-20.13 54.43-50.55 1.87-4.94 1.03-9.4-5.52-10.15zm-69.81 17.86c-4.19 0-5.97 4.12-5.97 6.14v53.13c0 4.29 3.24 6.37 5.46 6.14 3.62-0.45 5.96-3.08 5.96-6.48v-52.15c0-3.75-2.98-6.78-5.45-6.78z";

function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="26 26 204 204"
      aria-hidden
      focusable="false"
      className={cn("size-5 shrink-0", className)}
    >
      <path
        d={MARK}
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** The logo mark and the wordmark. */
export function BrandLockup({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 text-tx", className)}>
      {/* The mark in the product's own blue: the page's one brand
          colour, the same the lab app's links and focus use. */}
      <BrandMark className="text-signal" />
      <span className="text-[0.9375rem] font-semibold tracking-[-0.01em]">
        CalibraFácil
      </span>
    </span>
  );
}
