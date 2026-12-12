import { Fragment, type ReactNode } from 'react'

/**
 * A record code: two to six capitals, then hyphen-separated groups of capitals
 * and digits ("CAL-2026-0117", "NC-2026-0004", "CPS-BAL-002", "CAL-0007-R1").
 */
const RECORD_CODE = /\b([A-Z]{2,6}(?:-[A-Z0-9]+){1,3})\b/

/**
 * Text with its record codes set unbreakable: a code is one token, so a wrapped
 * line never ends on "NC-" and starts on "2026-0004". Everything else wraps as
 * usual. Pass anything else (an element, a number) and it comes back as is.
 */
export function NoBreakCodes({ children }: { children: ReactNode }) {
  if (typeof children !== 'string') return <>{children}</>
  // Splitting on one capture group puts the codes at the odd indexes.
  const parts = children.split(RECORD_CODE)
  if (parts.length === 1) return <>{children}</>
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  )
}
