import { Input as InputPrimitive } from "@base-ui/react/input";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils";
import { useFieldControlId } from "./field-control-context";

/**
 * The coss/ui control surface, on the `<input>` itself. coss wraps its input
 * in a `<span data-slot="input-control">` to draw a one-pixel highlight with a
 * pseudo-element; here the input stays a single element, so the ~100 call
 * sites that size or pad it through `className` (`pl-9`, `h-8`, `w-24`,
 * `text-right`) keep working. The height comes from `--input-height` so a
 * `h-*` from the caller replaces it at every breakpoint.
 */
const INPUT_CONTROL_CLASS =
  "w-full min-w-0 rounded-lg border border-input bg-background not-dark:bg-clip-padding text-base text-foreground shadow-xs/5 outline-none ring-ring/24 transition-shadow placeholder:text-muted-foreground/72 focus-visible:border-ring focus-visible:ring-[3px] aria-invalid:border-destructive/36 focus-visible:aria-invalid:border-destructive/64 focus-visible:aria-invalid:ring-destructive/16 disabled:cursor-not-allowed disabled:opacity-64 [:disabled,:focus-visible,[aria-invalid]]:shadow-none autofill:bg-foreground/4 sm:text-sm dark:bg-input/32 dark:autofill:bg-foreground/8 dark:aria-invalid:ring-destructive/24";

const INPUT_SIZE_CLASS = {
  sm: "h-(--input-height) px-[calc(--spacing(2.5)-1px)] [--input-height:--spacing(8)] sm:[--input-height:--spacing(7)]",
  default:
    "h-(--input-height) px-[calc(--spacing(3)-1px)] [--input-height:--spacing(9)] sm:[--input-height:--spacing(8)]",
  lg: "h-(--input-height) px-[calc(--spacing(3)-1px)] [--input-height:--spacing(10)] sm:[--input-height:--spacing(9)]",
} satisfies Record<"sm" | "default" | "lg", string>;

type InputProps = Omit<ComponentProps<"input">, "size"> & {
  /** `sm` / `default` / `lg` control height; a number is the native `size`. */
  size?: "sm" | "default" | "lg" | number;
  /** Drop the control surface (borders, background, ring), e.g. inside an InputGroup. */
  unstyled?: boolean;
};

function Input({
  className,
  type,
  id,
  size = "default",
  unstyled = false,
  ...props
}: InputProps) {
  const fieldControlId = useFieldControlId();
  const sizeName = typeof size === "number" ? "default" : size;
  return (
    <InputPrimitive
      id={id ?? fieldControlId}
      type={type}
      size={typeof size === "number" ? size : undefined}
      data-slot="input"
      data-size={sizeName}
      className={cn(
        !unstyled && INPUT_CONTROL_CLASS,
        INPUT_SIZE_CLASS[sizeName],
        type === "search" &&
          "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none [&::-webkit-search-results-button]:appearance-none [&::-webkit-search-results-decoration]:appearance-none",
        type === "file" &&
          "text-muted-foreground file:me-3 file:h-full file:border-0 file:bg-transparent file:font-medium file:text-foreground file:text-sm",
        className,
      )}
      {...props}
    />
  );
}

export { Input, INPUT_CONTROL_CLASS };
export type { InputProps };
