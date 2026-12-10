import { Form as FormPrimitive } from "@base-ui/react/form";
import type { ReactElement } from "react";

export function Form({
  className,
  ...props
}: FormPrimitive.Props): ReactElement {
  return <FormPrimitive className={className} data-slot="form" {...props} />;
}

export { FormPrimitive };
