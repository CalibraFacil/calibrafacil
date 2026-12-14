import {
  createContext,
  createElement,
  useContext,
  useMemo,
  type ReactNode,
} from 'react'

export type BenchActivePoint = {
  fieldKey: string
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

export function useReportBenchActivePoint(): ReportBenchActivePoint {
  return (
    useContext(BenchActivePointContext)?.reportActivePoint ?? ignoreActivePoint
  )
}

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
