import { useFieldControlId } from "./field-control-context";
import { ComponentProps } from "react";
import { cn } from "../lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";

type NativeSelectProps = Omit<ComponentProps<"select">, "size"> & {
  size?: "sm" | "default";
};

function NativeSelect({
  className,
  size = "default",
  id,
  ...props
}: NativeSelectProps) {
  const fieldControlId = useFieldControlId();
  return (
    <div
      className={cn(
        "group/native-select relative w-fit has-[select:disabled]:opacity-64",
        className,
      )}
      data-slot="native-select-wrapper"
      data-size={size}
    >
      <select
        id={id ?? fieldControlId}
        data-slot="native-select"
        data-size={size}
        className="h-9 w-full min-w-0 cursor-pointer appearance-none rounded-lg border border-input bg-background not-dark:bg-clip-padding py-0 ps-[calc(--spacing(3)-1px)] pe-8 text-base text-foreground shadow-xs/5 outline-none ring-ring/24 transition-shadow select-none focus-visible:border-ring focus-visible:ring-[3px] aria-invalid:border-destructive/36 focus-visible:aria-invalid:border-destructive/64 focus-visible:aria-invalid:ring-destructive/16 disabled:pointer-events-none disabled:cursor-not-allowed [:disabled,:focus-visible,[aria-invalid]]:shadow-none data-[size=sm]:h-8 data-[size=sm]:ps-[calc(--spacing(2.5)-1px)] sm:h-8 sm:text-sm sm:data-[size=sm]:h-7 dark:bg-input/32 dark:aria-invalid:ring-destructive/24 dark:hover:bg-input/48"
        {...props}
      />
      <HugeiconsIcon
        icon={UnfoldMoreIcon}
        strokeWidth={2}
        className="text-muted-foreground/80 top-1/2 right-2.5 size-4 -translate-y-1/2 pointer-events-none absolute select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
}

function NativeSelectOption({ ...props }: ComponentProps<"option">) {
  return <option data-slot="native-select-option" {...props} />;
}

export { NativeSelect, NativeSelectOption };
