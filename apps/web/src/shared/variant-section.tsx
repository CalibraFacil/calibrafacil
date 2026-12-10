import type { ReactNode } from 'react'

import { Fieldset, FieldsetLegend } from '@calibra-facil/ui/fieldset'
import { FormSection } from '@calibra-facil/ui/form-section'

/**
 * The `FormSection` of a form that also renders inside a sheet or dialog: a
 * page uses the two-column layout (title left, fields right), a sheet has no
 * room for it, so the title sits above the stacked fields.
 */
export function VariantSection({
  variant,
  ...props
}: SectionProps & { variant: 'page' | 'sheet' }) {
  return variant === 'page' ? (
    <FormSection {...props} />
  ) : (
    <SheetSection {...props} />
  )
}

type SectionProps = {
  title: ReactNode
  description?: ReactNode
  disabled?: boolean
  children: ReactNode
}

function SheetSection({
  title,
  description,
  disabled,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <Fieldset
      render={<fieldset disabled={disabled} />}
      disabled={disabled}
      className="flex min-w-0 flex-col gap-4 border-border py-6 first:pt-0 not-first:border-t"
    >
      <div className="flex flex-col gap-1">
        <FieldsetLegend className="text-base">{title}</FieldsetLegend>
        {description ? (
          <p className="text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </Fieldset>
  )
}
