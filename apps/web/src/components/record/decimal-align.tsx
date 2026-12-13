import { usesDecimalComma } from '@calibra-facil/shared/number-input'

/**
 * One rule for a column of numbers on a record page (table spec T3): the
 * decimal comma lines up down the column, no digit is ever invented, and a
 * negative number carries a true minus sign. Used by the calibration's
 * "Resultados por ponto" and the standard's value tables.
 *
 * Display only. The cells passed in are the formatters' own text, in the UI's
 * language (pt-BR "-0,000202", "1234,5"; en "-0.000202"); a cell is never rounded, truncated or padded with
 * zeros, and the stored values are untouched. A zero the value's precision
 * justifies (a reading at its instrument's resolution, "10,0000"; U at two
 * significant digits, "0,00090") is written by the formatter, before this
 * (`@calibra-facil/shared/measurement-report`); this only lines up the text.
 */

/**
 * A number as the formatters write it in the UI's language: pt-BR "-0,0001",
 * "1.234,5", "+2", "1234,5"; en "-0.0001", "1,234.5".
 */
const NUMBER_CELL = {
  ',': /^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?$/,
  '.': /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/,
} as const

/** Decimal places of a formatted number cell; null for "-", "—" or text. */
function cellDecimals(cell: string): number | null {
  const match = NUMBER_CELL[usesDecimalComma() ? ',' : '.'].exec(cell)
  if (!match) return null
  return match[1]?.length ?? 0
}

/**
 * The blank that lines a cell up with its column without printing a digit the
 * formatter didn't: a no-break space (U+00A0). The numbers are set in Geist
 * Mono, where it is exactly one digit (and one comma) wide; the font has no
 * figure or punctuation space, which would fall back to another font's
 * narrower widths.
 */
const FIGURE_SPACE = ' '
const PUNCTUATION_SPACE = ' '

/**
 * Lines a cell up on the decimal comma with `decimals` places by appending
 * blanks, never zeros: "-0,000202" beside a 7-place cell stays "-0,000202"
 * plus one blank, because a trailing "0" would claim a 7th digit the engine
 * never gave (its value may be -0,0002024).
 */
function padDecimals(cell: string, decimals: number): string {
  const current = cellDecimals(cell)
  if (current === null || current >= decimals) return cell
  return current === 0
    ? `${cell}${PUNCTUATION_SPACE}${FIGURE_SPACE.repeat(decimals)}`
    : `${cell}${FIGURE_SPACE.repeat(decimals - current)}`
}

/**
 * Pads the numeric cells of ONE column to the most decimal places any of
 * them shows (blanks, never zeros); text and placeholders are left alone, and
 * a column of integers (or without numbers) comes back unchanged.
 */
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

/**
 * Splits a cell into its printed text and the width (in `ch`, one digit or
 * comma of the mono face) of the blank that lines it up with its column:
 * "10" + 7 blanks → { text: "10", fillerCh: 7 }. The blank is an empty box,
 * so no digit the engine didn't produce ever reaches the DOM, a screen reader
 * or a copy. Browsers drop trailing blanks in right-aligned cells, which is
 * why the width can't be carried by spaces.
 */
export function splitCellFiller(cell: string): {
  text: string
  fillerCh: number
} {
  const match = /\u00A0+$/.exec(cell)
  if (!match) return { text: cell, fillerCh: 0 }
  return { text: cell.slice(0, match.index), fillerCh: match[0].length }
}

/** U+2212, the minus sign (Geist Mono has it; the hyphen reads as a dash). */
const MINUS_SIGN = '−'

/**
 * A negative number's leading hyphen as a true minus sign, beside the "+" of
 * a positive error. Display only: the stored value, the exports and the
 * certificate keep the ASCII hyphen, and a copy from the table gets it back
 * (`copyWithAsciiMinus`), so a spreadsheet still reads a negative number.
 */
export function withMinusSign(text: string): string {
  return /^-\d/.test(text) ? `${MINUS_SIGN}${text.slice(1)}` : text
}

/**
 * A number cell lined up on the decimal comma by an invisible filler, with a
 * true minus sign. Pass the text of `alignDecimalColumn`.
 */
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

/** Selected text with every U+2212 minus sign back as the ASCII hyphen. */
export function asciiMinus(text: string): string {
  return text.replaceAll(MINUS_SIGN, '-')
}

/**
 * `onCopy` for a table of `AlignedCell`s: the clipboard gets the selection
 * with ASCII hyphens, so a pasted negative stays a number in a spreadsheet.
 */
export function copyWithAsciiMinus(event: {
  clipboardData: DataTransfer | null
  preventDefault: () => void
}): void {
  const selected = globalThis.getSelection?.()?.toString() ?? ''
  if (!selected.includes(MINUS_SIGN) || !event.clipboardData) return
  event.clipboardData.setData('text/plain', asciiMinus(selected))
  event.preventDefault()
}
