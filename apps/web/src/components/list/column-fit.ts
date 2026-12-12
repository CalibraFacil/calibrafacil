/**
 * How a list's columns fit the content area (tables spec T6: no sideways
 * scroll at 1024 and 1280 px with the views panel open).
 *
 * - One text column per list (two at most, each `half`) is *flexible*: it
 *   takes the width the other columns leave and gives it up first. Its cell
 *   content adds nothing to the table's intrinsic width (`FLEX_FILL`), so a
 *   long name truncates (with its tooltip) instead of pushing the table past
 *   its frame.
 * - Secondary columns show from a width up (`showFrom`); below it the data
 *   stays in the row's peek and the record. Identity, status and the due or
 *   main date never hide. Never hide the first or the last column (the card
 *   rows round their outer cells).
 */

type ColumnFitMeta = { headerClassName: string; cellClassName: string }

/**
 * `full`: the only flexible column. `half`: one of two. `half-from-xl` /
 * `half-from-1440`: the partner of a flexible column that only shows from
 * that width, so it takes all the spare width while it is alone.
 */
type Flex = 'full' | 'half' | 'half-from-xl' | 'half-from-1440'

/** 1280 px (`xl`), 1440 px, 1536 px (`2xl`). */
type ShowFrom = 'xl' | '1440' | '2xl'

// Whole class strings, so Tailwind's scanner sees every one.
const FLEX_CLASS: Record<Flex, string> = {
  full: 'w-full',
  half: 'w-1/2',
  'half-from-xl': 'w-full xl:w-1/2',
  'half-from-1440': 'w-full min-[90rem]:w-1/2',
}

const SHOW_FROM_CLASS: Record<ShowFrom, string> = {
  xl: 'hidden xl:table-cell',
  '1440': 'hidden min-[90rem]:table-cell',
  '2xl': 'hidden 2xl:table-cell',
}

/** Column meta classes for a flexible and/or width-gated column. */
export function columnFit({
  flex,
  showFrom,
  cellClassName,
}: {
  flex?: Flex
  showFrom?: ShowFrom
  /** Extra classes for the body cells only. */
  cellClassName?: string
}): ColumnFitMeta {
  const className = [
    flex ? FLEX_CLASS[flex] : '',
    showFrom ? SHOW_FROM_CLASS[showFrom] : '',
  ]
    .filter(Boolean)
    .join(' ')
  return {
    headerClassName: className,
    cellClassName: cellClassName ? `${className} ${cellClassName}` : className,
  }
}

/**
 * On the content of a flexible column's cell (a `TruncatedText` or a wrapper
 * span): no intrinsic width, fills the cell. A `TruncatedText` with it drops
 * its scale cap and truncates at the cell's edge.
 */
export const FLEX_FILL = 'block w-0 min-w-full max-w-none'
