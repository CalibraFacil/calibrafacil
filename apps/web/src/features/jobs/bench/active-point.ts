import {
  createContext,
  createElement,
  useContext,
  useMemo,
  type ReactNode,
} from 'react'

/**
 * The bench's "active point": the readings row the technician is on. The
 * readings grid (`features/methods/runtime/*`) reports it, the bench reads it
 * for the live result rail (Readout + decision-rule preview), the header
 * ("Ponto 3/11") and the "Anterior · Próximo ponto" thumb bar.
 *
 * Contract for the grid:
 *  - call `useReportBenchActivePoint()` once, and call the function it returns
 *    with `{ fieldKey, rowIndex }` when a row takes focus (any cell of it). It
 *    is a no-op outside the bench (method preview, tests), so the grid never
 *    needs to know where it is mounted.
 *  - mark each row's element (or each cell input) with
 *    `data-bench-field={field.key}` and `data-bench-row={rowIndex}`, so the
 *    bench can move the focus to a row (`focusBenchPoint`): the thumb bar and
 *    the submit checklist's "jump to cell".
 *
 * `rowIndex` is the zero-based index into the table field's value array, the
 * same index the engine's per-point (table_row) formula vectors use.
 */
export type BenchActivePoint = {
  /** The table field (`MethodInputField.key`) the row belongs to. */
  fieldKey: string
  /** Zero-based row index in that table's value array. */
  rowIndex: number
}

export type ReportBenchActivePoint = (point: BenchActivePoint) => void

type BenchActivePointContextValue = {
  activePoint: BenchActivePoint | null
  reportActivePoint: ReportBenchActivePoint
}

export const BenchActivePointContext =
  createContext<BenchActivePointContextValue | null>(null)

function ignoreActivePoint() {}

/**
 * The bench's provider: the active point as two primitives, so the context
 * value only changes when the point does.
 */
export function BenchActivePointProvider({
  fieldKey,
  rowIndex,
  onReport,
  children,
}: {
  fieldKey: string | null
  rowIndex: number | null
  onReport: ReportBenchActivePoint
  children: ReactNode
}) {
  const value = useMemo(
    () => ({
      activePoint:
        fieldKey === null || rowIndex === null ? null : { fieldKey, rowIndex },
      reportActivePoint: onReport,
    }),
    [fieldKey, rowIndex, onReport],
  )
  return createElement(BenchActivePointContext.Provider, { value }, children)
}

/** What the grid calls when a row takes focus. No-op outside the bench. */
export function useReportBenchActivePoint(): ReportBenchActivePoint {
  return (
    useContext(BenchActivePointContext)?.reportActivePoint ?? ignoreActivePoint
  )
}

/** The active point, or null outside the bench / before any row is chosen. */
export function useBenchActivePoint(): BenchActivePoint | null {
  return useContext(BenchActivePointContext)?.activePoint ?? null
}

export function isSameBenchPoint(
  a: BenchActivePoint | null,
  b: BenchActivePoint | null,
): boolean {
  return a?.fieldKey === b?.fieldKey && a?.rowIndex === b?.rowIndex
}

function cssString(value: string) {
  return `"${value.replace(/["\\]/g, '\\$&')}"`
}

/**
 * Move the keyboard focus into a readings row (its first empty input, else
 * its first input), or into the table field when `rowIndex` is null. Uses the
 * grid's `data-bench-*` marks; falls back to the field's wrapper
 * (`bench-field-<key>`). Returns whether something took the focus.
 */
export function focusBenchPoint(
  fieldKey: string,
  rowIndex: number | null,
  root: ParentNode = document,
): boolean {
  const field = cssString(fieldKey)
  const scopes =
    rowIndex === null
      ? [root.querySelector(`[data-bench-field-wrapper=${field}]`)]
      : [
          ...root.querySelectorAll(
            `[data-bench-field=${field}][data-bench-row="${rowIndex}"]`,
          ),
        ]
  const inputs = scopes.flatMap((scope) => {
    if (!scope) return []
    if (scope instanceof HTMLInputElement) return [scope]
    return [...scope.querySelectorAll('input:not([type=hidden])')].filter(
      (node): node is HTMLInputElement => node instanceof HTMLInputElement,
    )
  })
  const enabled = inputs.filter((input) => !input.disabled)
  const target =
    enabled.find((input) => input.value === '') ?? enabled[0] ?? inputs[0]
  const fallback =
    rowIndex === null
      ? null
      : root.querySelector(`[data-bench-field-wrapper=${field}]`)
  const scrollTarget = target ?? scopes[0] ?? fallback
  if (scrollTarget instanceof HTMLElement) {
    scrollTarget.scrollIntoView?.({
      block: 'center',
      behavior: scrollBehavior(),
    })
  }
  if (target) {
    target.focus({ preventScroll: true })
    return true
  }
  return false
}

function scrollBehavior(): ScrollBehavior {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth'
}

/**
 * Bring a bench element (a step's section, a card) into view and move the
 * focus into it: its first empty enabled input, else the element itself.
 */
export function focusBenchElement(id: string): boolean {
  const element = document.getElementById(id)
  if (!element) return false
  element.scrollIntoView?.({ block: 'start', behavior: scrollBehavior() })
  const inputs = [
    ...element.querySelectorAll('input:not([type=hidden]), textarea'),
  ].filter(
    (node): node is HTMLInputElement | HTMLTextAreaElement =>
      (node instanceof HTMLInputElement ||
        node instanceof HTMLTextAreaElement) &&
      !node.disabled,
  )
  const target = inputs.find((input) => input.value === '') ?? null
  if (target) {
    target.focus({ preventScroll: true })
  } else {
    element.focus({ preventScroll: true })
  }
  return true
}
