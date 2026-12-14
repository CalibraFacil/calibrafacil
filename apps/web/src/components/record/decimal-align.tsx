import { usesDecimalComma } from '@calibra-facil/shared/number-input'

const NUMBER_CELL = {
  ',': /^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?$/,
  '.': /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/,
} as const

function cellDecimals(cell: string): number | null {
  const match = NUMBER_CELL[usesDecimalComma() ? ',' : '.'].exec(cell)
  if (!match) return null
  return match[1]?.length ?? 0
}

const FIGURE_SPACE = ' '
const PUNCTUATION_SPACE = ' '

function padDecimals(cell: string, decimals: number): string {
  const current = cellDecimals(cell)
  if (current === null || current >= decimals) return cell
  return current === 0
    ? `${cell}${PUNCTUATION_SPACE}${FIGURE_SPACE.repeat(decimals)}`
    : `${cell}${FIGURE_SPACE.repeat(decimals - current)}`
}

export function alignDecimalColumn(
  cells: ReadonlyArray<string>,
): ReadonlyArray<string> {
  let most = -1
  for (const cell of cells) {
    const decimals = cellDecimals(cell)
    if (decimals !== null && decimals > most) most = decimals
  }
  if (most <= 0) return cells
  return cells.map((cell) => padDecimals(cell, most))
}

export function splitCellFiller(cell: string): {
  text: string
  fillerCh: number
} {
  const match = /\u00A0+$/.exec(cell)
  if (!match) return { text: cell, fillerCh: 0 }
  return { text: cell.slice(0, match.index), fillerCh: match[0].length }
}

const MINUS_SIGN = '−'

export function withMinusSign(text: string): string {
  return /^-\d/.test(text) ? `${MINUS_SIGN}${text.slice(1)}` : text
}

export function AlignedCell({ value }: { value: string }) {
  const { text, fillerCh } = splitCellFiller(value)
  return (
    <>
      {withMinusSign(text)}
      {fillerCh > 0 ? (
        <span
          aria-hidden="true"
          data-slot="decimal-filler"
          className="inline-block"
          style={{ width: `${fillerCh}ch` }}
        />
      ) : null}
    </>
  )
}

export function asciiMinus(text: string): string {
  return text.replaceAll(MINUS_SIGN, '-')
}

export function copyWithAsciiMinus(event: {
  clipboardData: DataTransfer | null
  preventDefault: () => void
}): void {
  const selected = globalThis.getSelection?.()?.toString() ?? ''
  if (!selected.includes(MINUS_SIGN) || !event.clipboardData) return
  event.clipboardData.setData('text/plain', asciiMinus(selected))
  event.preventDefault()
}
