import { Fragment, type ReactNode } from 'react'

const RECORD_CODE = /\b([A-Z]{2,6}(?:-[A-Z0-9]+){1,3})\b/

export function NoBreakCodes({ children }: { children: ReactNode }) {
  if (typeof children !== 'string') return <>{children}</>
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
