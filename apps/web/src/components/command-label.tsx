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
