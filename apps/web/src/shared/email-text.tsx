export function EmailText({ email }: { email: string }) {
  const at = email.indexOf('@')
  if (at <= 0) return <>{email}</>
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
