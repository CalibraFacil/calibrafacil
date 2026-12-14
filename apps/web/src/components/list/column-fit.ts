type ColumnFitMeta = { headerClassName: string; cellClassName: string }

type Flex = 'full' | 'half' | 'half-from-xl' | 'half-from-1440'

type ShowFrom = 'xl' | '1440' | '2xl'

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

export function columnFit({
  flex,
  showFrom,
  cellClassName,
}: {
  flex?: Flex
  showFrom?: ShowFrom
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

export const FLEX_FILL = 'block w-0 min-w-full max-w-none'
