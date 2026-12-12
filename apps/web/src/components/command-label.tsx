/**
 * A primary command's label as verb + object (spec X4): "Aprovar e assinar
 * CAL-2026-0122", "Revisar CAL-2026-0130". The object drops below 640 px,
 * where the short form ("Aprovar e assinar") fits the button. One inline
 * run, so the accessible name keeps the space between verb and object.
 */
export function CommandLabel({
  label,
  object,
}: {
  label: string
  object?: string | null
}) {
  if (!object) return label
  return (
    <span data-slot="command-label">
      {label} <span className="max-sm:hidden">{object}</span>
    </span>
  )
}
