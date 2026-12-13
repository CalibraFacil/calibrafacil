import { t } from "@lingui/core/macro";
import { LoaderCircleIcon } from "lucide-react";
import { cn } from "../lib/utils";

function Spinner({
  className,
  strokeWidth: _strokeWidth,
  ...props
}: React.ComponentProps<"svg">) {
  return (
    <LoaderCircleIcon
      role="status"
      aria-label={t`Carregando`}
      data-slot="spinner"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  );
}

export { Spinner };
