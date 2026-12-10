import type { ComponentProps } from "react";

import { cn } from "../lib/utils";
import { useFieldControlId } from "./field-control-context";
import { INPUT_CONTROL_CLASS } from "./input";

const TEXTAREA_SIZE_CLASS = {
  sm: "min-h-16.5 px-[calc(--spacing(2.5)-1px)] py-[calc(--spacing(1)-1px)] max-sm:min-h-19.5",
  default:
    "min-h-17.5 px-[calc(--spacing(3)-1px)] py-[calc(--spacing(1.5)-1px)] max-sm:min-h-20.5",
  lg: "min-h-18.5 px-[calc(--spacing(3)-1px)] py-[calc(--spacing(2)-1px)] max-sm:min-h-21.5",
} satisfies Record<"sm" | "default" | "lg", string>;

type TextareaProps = ComponentProps<"textarea"> & {
  size?: "sm" | "default" | "lg";
  /** Drop the control surface, e.g. inside an InputGroup. */
  unstyled?: boolean;
};

/**
 * coss/ui Textarea on a single `<textarea>` (see `Input` for why the coss
 * wrapper span is not used). Grows with its content (`field-sizing`).
 */
function Textarea({
  className,
  id,
  size = "default",
  unstyled = false,
  ...props
}: TextareaProps) {
  const fieldControlId = useFieldControlId();
  return (
    <textarea
      id={id ?? fieldControlId}
      data-slot="textarea"
      data-size={size}
      className={cn(
        !unstyled && INPUT_CONTROL_CLASS,
        "field-sizing-content flex",
        TEXTAREA_SIZE_CLASS[size],
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
export type { TextareaProps };
