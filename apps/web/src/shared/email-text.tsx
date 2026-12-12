/**
 * An e-mail that wraps only where an address may: before the "@" and after
 * a dot of the domain, never in the middle of a word ("laboratorio@
 * coopersereno.example", not "coopersereno.exa / mple").
 */
export function EmailText({ email }: { email: string }) {
  const at = email.indexOf('@')
  if (at <= 0) return <>{email}</>
  // Each domain label with where it starts in the address: a stable key.
  const labels: Array<{ start: number; text: string }> = []
  let start = at + 1
  for (const text of email.slice(at + 1).split('.')) {
    labels.push({ start, text })
    start += text.length + 1
  }
  return (
    <>
      {email.slice(0, at)}
      <wbr />@
      {labels.map((label, index) => (
        <span key={label.start}>
          {index > 0 ? (
            <>
              .<wbr />
            </>
          ) : null}
          {label.text}
        </span>
      ))}
    </>
  )
}
