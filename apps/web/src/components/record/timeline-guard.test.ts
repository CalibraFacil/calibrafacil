import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const REPO = fileURLToPath(new URL('../../../../../', import.meta.url))
const ROOTS = ['apps/web/src', 'packages/ui/src']

const CANONICAL = 'packages/ui/src/components/record-timeline.tsx'
const COMPOSER = 'packages/ui/src/components/record-comment-composer.tsx'

const TIMELINE_NAMED_FILES: Readonly<Record<string, string>> = {
  [CANONICAL]: 'the one timeline component',
  'packages/ui/src/components/record-timeline.test.tsx': 'its tests',
  'apps/web/src/components/record/audit-log-timeline.ts':
    'adapter: audit log rows to timeline events',
  'apps/web/src/components/record/timeline-guard.test.ts': 'this guard',
  'apps/web/src/features/customers/financial-timeline-model.ts':
    'a list of financial documents, not an event timeline',
  'apps/web/src/features/customers/financial-timeline-model.test.ts':
    'its tests',
}

const TIMELINE_MARKUP = [
  /data-slot=["'](record-)?timeline/,
  /<(Timeline(Item|Dot|Connector|Content|Header|Title|Time))\b/,
]

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' || name === 'locales'
        ? []
        : sourceFiles(path)
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : []
  })
}

function repoPath(path: string): string {
  return relative(REPO, path).split(sep).join('/')
}

const FILES = ROOTS.flatMap((root) => sourceFiles(join(REPO, root))).map(
  (path) => ({ path: repoPath(path), text: readFileSync(path, 'utf8') }),
)

describe('one timeline', () => {
  it('only the canonical component renders timeline markup', () => {
    const offenders = FILES.filter(
      ({ path, text }) =>
        path !== CANONICAL &&
        !path.endsWith('.test.ts') &&
        !path.endsWith('.test.tsx') &&
        !path.endsWith('-test-support.ts') &&
        TIMELINE_MARKUP.some((marker) => marker.test(text)),
    ).map(({ path }) => path)
    expect(
      offenders,
      'build the timeline with RecordTimeline from @calibra-facil/ui/record-timeline and an adapter for the source',
    ).toEqual([])
  })

  it('no new file is a timeline of its own', () => {
    const named = FILES.map(({ path }) => path).filter((path) =>
      /timeline/i.test(path.split('/').at(-1) ?? ''),
    )
    expect(named.filter((path) => !(path in TIMELINE_NAMED_FILES))).toEqual([])
  })

  it('the timeline module exports one component, and the composer lives beside it', () => {
    const exportsOf = (path: string) =>
      [
        ...(FILES.find((file) => file.path === path)?.text ?? '').matchAll(
          /^export function (\w+)/gm,
        ),
      ].map((match) => match[1])
    expect(exportsOf(CANONICAL)).toEqual(['RecordTimeline'])
    expect(exportsOf(COMPOSER)).toEqual(['RecordCommentComposer'])
  })

  it('nothing re-creates the old event-item adapter', () => {
    const offenders = FILES.filter(
      ({ path, text }) =>
        path !== 'apps/web/src/components/record/timeline-guard.test.ts' &&
        /\b(EventTimelineItem|eventTimelineEntries)\b|components\/event-timeline/.test(
          text,
        ),
    ).map(({ path }) => path)
    expect(offenders).toEqual([])
  })

  it('every portal timeline is the one component too', () => {
    const portal = sourceFiles(join(REPO, 'apps/portal/src')).map((path) => ({
      path: repoPath(path),
      text: readFileSync(path, 'utf8'),
    }))
    const offenders = portal
      .filter(
        ({ path, text }) =>
          !path.endsWith('.test.ts') &&
          !path.endsWith('.test.tsx') &&
          TIMELINE_MARKUP.some((marker) => marker.test(text)),
      )
      .map(({ path }) => path)
    expect(offenders).toEqual([])
  })
})
