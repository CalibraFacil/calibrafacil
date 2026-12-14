import type { ReactNode } from 'react'

type FoldedChar = { char: string; start: number; end: number }

function foldWithMap(text: string): FoldedChar[] {
  const out: FoldedChar[] = []
  let offset = 0
  for (const original of text) {
    const folded = original
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
    for (const char of folded) {
      out.push({ char, start: offset, end: offset + original.length })
    }
    offset += original.length
  }
  return out
}

function foldQuery(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function matchRanges(
  text: string,
  query: string,
): Array<[number, number]> {
  const words = foldQuery(query)
    .split(/\s+/)
    .filter((word) => word.length > 0)
  if (words.length === 0 || text.length === 0) return []
  const map = foldWithMap(text)
  const folded = map.map((entry) => entry.char).join('')
  const ranges: Array<[number, number]> = []
  for (const word of words) {
    let from = folded.indexOf(word)
    while (from !== -1) {
      const first = map[from]
      const last = map[from + word.length - 1]
      if (first && last) ranges.push([first.start, last.end])
      from = folded.indexOf(word, from + word.length)
    }
  }
  ranges.sort((a, b) => a[0] - b[0])
  const merged: Array<[number, number]> = []
  for (const range of ranges) {
    const previous = merged[merged.length - 1]
    if (previous && range[0] <= previous[1]) {
      previous[1] = Math.max(previous[1], range[1])
    } else {
      merged.push([range[0], range[1]])
    }
  }
  return merged
}

export function Highlight({
  text,
  query,
}: {
  text: string
  query?: string
}): ReactNode {
  const ranges = query ? matchRanges(text, query) : []
  if (ranges.length === 0) return text
  const parts: ReactNode[] = []
  let cursor = 0
  for (const [start, end] of ranges) {
    if (start > cursor) parts.push(text.slice(cursor, start))
    parts.push(
      <mark
        key={start}
        data-slot="search-match"
        className="rounded-[2px] bg-primary/15 px-px text-foreground"
      >
        {text.slice(start, end)}
      </mark>,
    )
    cursor = end
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}
