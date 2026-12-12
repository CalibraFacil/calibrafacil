import { expect } from 'vitest'

/**
 * Test support: the record skeleton (direction B) every record page keeps,
 * checked on the rendered DOM (jsdom). One call per rendered state:
 *
 *   renderPage(...)
 *   expectRecordSkeleton({ primary: 'Aprovar e assinar' })
 *
 * It pins, for the 9 record types:
 * - ONE primary, in the rail: one next-action card, at most one ink
 *   (`bg-primary`) command on the whole page and it is the card's; a blocked
 *   one shows its reason as visible text (no hover needed);
 * - `Atividade` is the LAST section of the evidence column (`activity: false`
 *   only for a view tab that has no history, e.g. a customer's sub-view);
 * - ONE status badge, in the header, and the same status not repeated as a
 *   badge elsewhere on the page (the quality chain and the Atividade list
 *   other records and past states, so they are not counted);
 * - at most 3 header bands (back link, title line, identity line), no chip
 *   row, at most 3 identity facts;
 * - the open tab's label is not repeated as the first heading of its panel.
 */
export type RecordSkeletonExpectations = {
  /**
   * The rail's command, by its accessible name (a substring or a RegExp), or
   * null when the record has no command in this state (a closed NC).
   */
  primary: string | RegExp | null
  /** Whether the command is blocked (`aria-disabled`, with its reason). */
  blocked?: boolean
  /** `Atividade` closes the evidence column (default true). */
  activity?: boolean
}

function one(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelectorAll<HTMLElement>(selector)
  expect(found, `exactly one ${selector}`).toHaveLength(1)
  const [element] = found
  if (!element) throw new Error(`missing ${selector}`)
  return element
}

function text(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function matches(name: string, expected: string | RegExp): boolean {
  return typeof expected === 'string'
    ? name.includes(expected)
    : expected.test(name)
}

/** Accessible-ish name of a command: aria-label, else its text. */
function commandName(element: HTMLElement): string {
  return element.getAttribute('aria-label') ?? text(element)
}

/** The ink commands (`variant="default"`): what reads as a primary. */
function inkCommands(root: ParentNode): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>('button, a, [role="button"]'),
  ).filter((element) => element.classList.contains('bg-primary'))
}

function expectOnePrimaryInRail(
  layout: HTMLElement,
  { primary, blocked = false }: RecordSkeletonExpectations,
) {
  const rail = one(layout, '[data-slot="record-rail"]')
  const card = one(layout, '[data-slot="next-action-card"]')
  expect(rail.contains(card), 'the next-action card is in the rail').toBe(true)
  const ink = inkCommands(layout)
  expect(ink.length, 'at most one ink command on the page').toBeLessThanOrEqual(
    1,
  )
  const commands = card.querySelector<HTMLElement>(
    '[data-slot="next-action-commands"]',
  )
  if (primary === null) {
    expect(ink, 'no primary command in this state').toHaveLength(0)
    expect(
      commands?.querySelectorAll('button, a').length ?? 0,
      'no command in the card',
    ).toBe(0)
    return
  }
  expect(commands, 'the card lays out its commands').toBeTruthy()
  if (!commands) return
  const [first] = Array.from(
    commands.querySelectorAll<HTMLElement>('button, a'),
  )
  expect(first, 'the card has a command').toBeTruthy()
  if (!first) return
  const name = commandName(first)
  expect(
    matches(name, primary),
    `the first command is the primary ("${name}")`,
  ).toBe(true)
  if (ink.length === 1) {
    expect(ink[0], 'the ink command is the card primary').toBe(first)
  }
  const note = text(commands.querySelector('[data-slot="record-command-note"]'))
  if (blocked) {
    expect(first.getAttribute('aria-disabled')).toBe('true')
    // Visible from the start: no hover, no tap needed.
    expect(note.length, 'a blocked primary shows its reason').toBeGreaterThan(0)
  } else {
    expect(first.getAttribute('aria-disabled')).not.toBe('true')
  }
}

function expectActivityLast(layout: HTMLElement) {
  const evidence = one(layout, '[data-slot="record-evidence"]')
  const last = evidence.lastElementChild
  const heading = last?.querySelector('h2, h3')
  expect(text(heading), 'Atividade is the last evidence section').toBe(
    'Atividade',
  )
  // And the only one.
  const activity = Array.from(evidence.querySelectorAll('h2')).filter(
    (h2) => text(h2) === 'Atividade',
  )
  expect(activity).toHaveLength(1)
}

function expectOneStatusBadge(layout: HTMLElement) {
  const header = one(layout, '[data-slot="page-header"]')
  const title = one(header, '[data-slot="record-header-title"]')
  const titleLine = title.parentElement
  const badges = Array.from(
    titleLine?.querySelectorAll<HTMLElement>('[data-slot="badge"]') ?? [],
  )
  expect(badges.length, 'the header has a status badge').toBeGreaterThan(0)
  const status = text(badges[0])
  // The same status again as a badge elsewhere (rail, evidence) is a
  // duplicate; other records (chain) and past events (Atividade) are not.
  const elsewhere = Array.from(
    layout.querySelectorAll<HTMLElement>('[data-slot="badge"]'),
  ).filter(
    (badge) =>
      !header.contains(badge) &&
      !badge.closest('[data-slot="quality-chain"]') &&
      !badge.closest('[data-slot="timeline-row"]') &&
      text(badge) === status,
  )
  expect(
    elsewhere.map((badge) => text(badge)),
    `the status "${status}" is not repeated as a badge`,
  ).toEqual([])
}

function expectHeaderBands(layout: HTMLElement) {
  const header = one(layout, '[data-slot="page-header"]')
  const section = one(header, '[data-slot="record-header"]')
  const title = one(section, '[data-slot="record-header-title"]')
  // The title block: the title line, then the identity line.
  const block = title.parentElement?.parentElement
  const rows = block?.children.length ?? 0
  expect(rows, 'title line + identity line').toBeLessThanOrEqual(2)
  // Band = one visual row: the back link, then the title block's rows, and
  // anything else the header grew.
  const bands = header.children.length - 1 + rows
  expect(bands, 'header bands').toBeLessThanOrEqual(3)
  expect(layout.querySelector('[data-slot="record-chips"]')).toBeNull()
  const identity = section.querySelector('[data-slot="record-header-identity"]')
  if (identity) {
    expect(identity.children.length, 'identity facts').toBeLessThanOrEqual(3)
  }
}

function expectTabLabelNotRepeated(layout: HTMLElement) {
  const evidence = one(layout, '[data-slot="record-evidence"]')
  for (const tab of Array.from(
    evidence.querySelectorAll<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    ),
  )) {
    // A stage tab is "label over caption": the label is its first line.
    const label = text(tab.firstElementChild ?? tab)
    const panelId = tab.getAttribute('aria-controls')
    const panel = panelId ? layout.ownerDocument.getElementById(panelId) : null
    if (!panel) continue
    const heading = panel.querySelector('h2, h3')
    expect(
      text(heading),
      `the "${label}" tab's panel does not open on a "${label}" heading`,
    ).not.toBe(label)
  }
}

/** Every skeleton rule above, on the record page rendered in `root`. */
export function expectRecordSkeleton(
  expectations: RecordSkeletonExpectations,
  root: ParentNode = document,
) {
  const layout = one(root, '[data-slot="record-layout"]')
  expectOnePrimaryInRail(layout, expectations)
  if (expectations.activity !== false) expectActivityLast(layout)
  expectOneStatusBadge(layout)
  expectHeaderBands(layout)
  expectTabLabelNotRepeated(layout)
}
