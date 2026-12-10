import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Fieldset, FieldsetLegend } from "./fieldset";

/**
 * One section of a long form: title and description in a left column on `lg`
 * (stacked above the fields below it), the fields on the right. Sections
 * stacked in a parent are separated by a hairline. A `<fieldset>` whose
 * legend is the title, so `disabled` disables every control inside.
 *
 * ```tsx
 * <form className="flex flex-col">
 *   <FormSection title="Identificação" description="Como o equipamento aparece no certificado.">
 *     <Field label="Nome">…</Field>
 *     <FormRow><Field label="Fabricante">…</Field><Field label="Modelo">…</Field></FormRow>
 *   </FormSection>
 *   <FormSection title="Faixa de medição">…</FormSection>
 *   <FormActions onCancel={…} submitLabel="Salvar equipamento" pending={isPending} />
 * </form>
 * ```
 */
export function FormSection({
  title,
  description,
  disabled,
  className,
  children,
  ...props
}: Omit<ComponentProps<"fieldset">, "title" | "children" | "className"> & {
  title: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Fieldset
      data-slot="form-section"
      {...props}
      // Base UI's Fieldset.Root keeps `disabled` for its own context and never
      // puts it on the element, so the DOM <fieldset> gets it here: that is
      // what disables every plain control inside.
      render={<fieldset disabled={disabled} />}
      disabled={disabled}
      className={cn(
        "grid min-w-0 gap-x-10 gap-y-4 border-border py-8 first:pt-0 not-first:border-t lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <FieldsetLegend className="font-semibold text-base tracking-tight sm:text-sm">
          {title}
        </FieldsetLegend>
        {description ? (
          <p className="text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 max-w-2xl flex-col gap-5">{children}</div>
    </Fieldset>
  );
}

/** Two (or `columns`) fields side by side from `sm` up, stacked on a phone. */
export function FormRow({
  columns = 2,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  columns?: 2 | 3;
}) {
  return (
    <div
      data-slot="form-row"
      {...props}
      className={cn(
        "grid min-w-0 gap-5",
        columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
