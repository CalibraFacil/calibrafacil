# Shared UI Package (`@calibra-facil/ui`)

`packages/ui` is the single home of the coss/ui primitives (https://coss.com/ui,
built on Base UI), the
instrument-panel design system and the status-tone vocabulary that
`apps/web` and `apps/portal` share. Before it existed each app carried its own
`components/ui/*` copy (56 and 36 files, 34 of the shared names differing) and
`instrument-panel.tsx` was copied between them.

## Layout

```txt
packages/ui/src/
  components/   # one file per primitive: button, dialog, field, sidebar, ...
  lib/          # utils (cn), status-tone, panel-styles, button-variants, sidebar scroll-tap guard
  hooks/        # use-mobile, use-mount-effect (the one app-wide wrapper around raw useEffect),
                # use-debounced-search and use-clamped-page (the list-page search and pagination)
  styles/       # tokens.css (entry: palette, coss aliases, the text-label / text-readout presets), shadcn.css (data-* variants, accordion keyframes),
                # accreditation-seal.css (the seal's drop shadow and hover sheen)
```

Consumers import per-module subpaths, never a barrel, so a page only pays for
what it renders: `@calibra-facil/ui/button`, `@calibra-facil/ui/status-tone`,
`@calibra-facil/ui/panel-styles`, ... `panel-styles` and `button-variants` are
separate on purpose: the portal's router boundaries sit in the initial bundle
graph and must not pull in `instrument-panel` (motion, tooltip) or the base-ui
button.

The package runs from source like `packages/shared` (no build step) and has its
own Vitest setup; its component specs moved with the components.

## Theming

The look is **stock coss/ui** (https://coss.com/ui): white surfaces, alpha
hairline borders, neutral text, `--radius` `0.625rem` (controls `rounded-lg`
10px, cards `rounded-xl`/`rounded-2xl`), coss density (36px controls and rows),
coss motion. Nothing in the package hard-codes a colour: it is all in
`styles/tokens.css`. Two things differ from stock coss, both product decisions:

- **Geist Sans** for text (D2), Geist Mono for codes, serials, IDs and numeric
  readings only, never for labels or names. The apps load
  `@fontsource-variable/geist` (and `geist-mono`) and set `--font-sans`,
  `--font-heading` and `--font-mono`.
- **An ink primary action** (D1): `--primary` is near-black with a white label,
  near-white with a near-black label in dark. The Calibra blue (`--brand`) is
  kept for the focus ring (`--ring`, `--focus`), selection (`--select`,
  `--select-bg`), links (`--link`, `text-link`) and the logo, and colour
  otherwise means status.

The file has three layers; a component reads the second and third, so the coss
components never change when the palette moves:

1. **The palette**, one set per scheme (`:root` and `.dark`):
   - the coss surfaces `--background`, `--card`, `--popover`, `--sidebar`;
   - text `--ink` and `--ink-2` (muted), and the alpha steps `--hairline`,
     `--hairline-2`, `--hover`: short names for the coss neutrals that the
     record and queue primitives read (`text-ink-2`, `border-hairline`, ...);
   - `--brand` (+ `--brand-soft`, `--brand-foreground`);
   - the four coss status tones `--success`, `--warning`, `--destructive`,
     `--info`, each with a darker `-foreground` step that reads as text on a
     tinted surface (`text-success-foreground` on `bg-success/8`). The solid
     `--destructive` is `red-600` (not coss's `red-500`) so white on it and it
     on white both reach 4.5:1; in dark it is a lighter red and the solid
     Button/Badge variants switch to `red-700` for a white label.
2. **The coss names** the components read (`--foreground`, `--muted-foreground`,
   `--border`, `--input`, `--ring`, `--primary`, `--sidebar-*`, ...), plus the
   older `--signal-ok*` / `--signal-warning*` aliases of the status tones. They
   are declared on `:root, .dark` together, so a nested `.dark` subtree
   re-resolves them. `STATUS_TONE` reads the status tokens directly.
3. **Utilities.** `@theme inline` exposes the short names and status tones as
   colours, and two type presets exist because a record screen needs them:
   `text-label` (12/16, 500, sentence case, muted by the caller) and
   `text-readout` (36/40, 600, tabular, the one hero number per screen). Body
   text uses Tailwind's own sizes. `cn` (`lib/utils.ts`) knows these two names,
   so a colour utility next to a preset is not merged away; add a preset in
   `tokens.css` and in `cn` together. Numbers inside any `table` are tabular.

**Primary action, variant A or B.** Ink (A) is the default. Set
`<html data-primary="brand">` for variant B (a brand-blue primary, the decision of
PR #423); selection then moves to a neutral fill and an ink bar so it does not
collide with the buttons. Call sites that used `text-primary` as a link now
render ink: links use `text-link`, focus rings come from `--ring`, selection from
`--select` / `--select-bg`.

**Material and motion.** One surface: the coss card (alpha hairline, `shadow-xs`,
`rounded-xl`/`2xl`), and children are never rounder than their parent. Popovers,
dialogs and the peek use coss's own shadow and animation; there are no extra
elevation, density or motion tokens. Under `prefers-reduced-motion` movement
becomes a fade. `--page-gutter` is not a token: the lab shell and the portal
shell each set it on their own container.

**Contrast (WCAG, computed from the OKLCH values on the plain surfaces).** Text:
ink 15.1 on white (light), 16.5 on the dark background and 15.8 on the dark card;
ink-2 5.6 light, 5.2 and 5.0 dark; links in brand 6.8 light, 6.8 and 6.5 dark;
status `-foreground` on a plain surface at least 5.0 light and 6.0 dark; the
white label on the solid `destructive` fill 4.8 (`red-600`; dark uses `red-700`,
6.4, see `button-variants.ts`); the ink-fill label 15.1 light, 18.1 dark.
The brand focus ring is above the 3:1 non-text minimum in both schemes. Status
text on its own 8% tint is a little lower than on the plain surface, so
re-measure there, and whenever a token moves.

The `animate-skeleton` shimmer is static under reduced motion.

Each app imports the entry once, after `@import "tailwindcss"`:

```css
@import "@calibra-facil/ui/tokens.css";
```

`tokens.css` registers `packages/ui/src` as a Tailwind v4 `@source` (the classes
live in a workspace dependency Tailwind would not scan) and imports
`shadcn.css`. An app re-themes the package by overriding the variables in its
own `:root` / `.dark` (today they only add `--chart-*`).

The portal narrows the scan with `@source not "…/components/{…}.tsx"` for the
components it never renders, which keeps ~30 KiB of unused utilities out of its
render-blocking CSS. The failure mode is silent (import an excluded component and
it renders unstyled), so `apps/portal/src/lib/ui-source-coverage.test.ts` fails
when the portal imports, directly or through a sibling, a component on that list.

Toasts: `@calibra-facil/ui/toast` is the Base UI provider (~50 KiB with
floating-ui). The `toast()` facade lives in `@calibra-facil/ui/toast-facade`
without Base UI and queues calls until the provider module registers itself, so
an app can `React.lazy` the provider (the portal does, in `routes/__root.tsx`)
and import `toast` from the facade to keep it out of its initial bundle.
`toast.tsx` re-exports `toast`, so existing imports keep working.

## Status vocabulary

`SignalTone` (`ok | critical | warning | info | neutral`) maps to class tokens
through `STATUS_TONE` in `@calibra-facil/ui/status-tone` (ok = `success`,
critical = `destructive`, warning = `warning`, info = `info`, neutral = `muted`):

| slot      | use                                         |
| :-------- | :------------------------------------------ |
| `surface` | filled pill: tinted background + text       |
| `text`    | text colour only                            |
| `dot`     | solid indicator dot                         |
| `tile`    | tinted tile background (SignalTile)         |
| `value`   | the large numeric value inside a tile       |
| `icon`    | icon glyph                                  |
| `alert`   | bordered, tinted callout with coloured icon |

`Alert`'s `info`, `success` and `warning` variants, `StatusBadge` (a coss Badge
with a leading dot), `SignalTile`, the portal's `StatusPill` and its timeline
all read this map, so one tone is one colour everywhere. Feature code must not reach for a palette step; see "Lint guards".

## Fields

`Field` is the one field system. Composable mode (`Field` + `FieldLabel` +
`FieldDescription` + `FieldError`) is the shadcn shape. Labelled mode
(`<Field label description error>{control}</Field>`) is the former
`shared/forms/form-field`: it wires the label's `htmlFor`, the control's `id`,
`aria-describedby` (description, then error), `aria-invalid`, and renders the
error with `role="alert"`. An `id` or aria attribute already on the control wins,
and the label then points at the control's own id.

## Inputs

`Input` and `Textarea` keep the coss control surface on the native element
itself (coss wraps it in a `<span data-slot="input-control">`), so call sites
that size or pad the control through `className` keep working. The input height
comes from `--input-height`, so a caller's `h-*` wins at every breakpoint.

## Overlays, menus and toasts

The overlay components are coss/ui (Base UI) with a few deliberate adaptations:

- **Dialog / Sheet / Drawer.** New code composes `DialogPopup` + `DialogHeader` +
  `DialogPanel` (the scrolling body) + `DialogFooter`, as coss does. `DialogContent`
  keeps the shadcn-era composition (header, free-form body and footer as direct
  children) by wrapping them in one padded, scrolling `dialog-body`; the footer
  bleeds to the popup edges there. `AlertDialogContent` wraps
  `AlertDialogPopup` and insets any child that is not its header or footer
  (a reason field, a short form) by the header's side padding; `SheetContent` is
  a plain alias of `SheetPopup`; `AlertDialogAction` /
  `AlertDialogCancel` stay as Button-based helpers.
- **Popover.** The padding sits on the popup, not coss's viewport, so a caller's
  `p-0` / `p-2` still controls the inner spacing.
- **Menu.** `@calibra-facil/ui/menu` (coss names: `Menu`, `MenuTrigger`, `MenuPopup`,
  `MenuItem`, `MenuGroup`, `MenuGroupLabel`, ...) replaced `dropdown-menu`;
  `MenuPopup` defaults to `align="start"` like the old menu. `dropdown-menu` is a
  deprecated re-export shim, to delete once nothing imports it.
- **Toast.** `@calibra-facil/ui/toast` is the coss Base UI toast (`ToastProvider`,
  `toastManager`, `AnchoredToastProvider`) plus a sonner-shaped `toast` facade
  (`toast()`, `.success`, `.error`, `.info`, `.warning` with `description`, `id`,
  `duration`, `action`, `onDismiss`). Each app mounts one `ToastProvider`; the
  default icons are inline SVG so the portal's root keeps the icon runtime out of
  its initial bundle (the lab app passes its Lucide icons through `icons`). Tests mock
  `@calibra-facil/ui/toast`.
- **Command.** coss builds Command on its Autocomplete (an `items` collection); the
  palette filters children it renders (async groups, `keywords`, `shouldFilter`),
  so `command` keeps the cmdk engine under the coss surface.
- **Calendar** runs on react-day-picker v10 (coss targets `@daypicker/react`),
  pt-BR by default. **Combobox** / **Autocomplete** render their input with
  `Input`'s control classes; `ComboboxEmpty` shows only while the popup is empty,
  because Base UI clears its children only when the root has `items`.

## Page patterns

Every page of both apps is built from a few shared pattern components, one file
each in `components/`:

| module                         | exports                                                                                                      | use                                                                           |
| :----------------------------- | :----------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `page-container`               | `PageContainer`                                                                                              | centred, width-capped page column (`narrow`/`default`/`wide`/`full`)          |
| `page-header`                  | `PageHeader`, `PageMeta`, `PageTabs`                                                                         | title, meta row, primary + secondary actions (overflow menu on a phone), tabs |
| `stat-strip`                   | `StatStrip`, `SignalTile`                                                                                    | KPI strip; a tile can be a link (`render`)                                    |
| `progress-ring`                | `ProgressRing`, `progressRingFraction`                                                                       | small done/total ring beside its "7 de 12" text; tone from `SignalTone`       |
| `list-frame`                   | `ListFrame`, `ListToolbar`, `ListSearch`, `ListFilterTabs`, `ListToolbarEnd`, `ListFooter`, `ListPagination` | list page body: instant search, status filter with counts, table, pagination  |
| `details-list`                 | `DetailsSection`, `DetailsList`, `DetailsItem`                                                               | the "Detalhes" key/value card of a detail page                                |
| `form-section`, `form-actions` | `FormSection`, `FormRow`, `FormActions`                                                                      | sectioned page forms with a sticky save bar                                   |
| `empty`                        | `EmptyState` (plus the composable `Empty*` parts)                                                            | designed empty / zero states                                                  |

`SignalTile` lives in `stat-strip` and is re-exported from `instrument-panel`.
The lab app's shell owns the horizontal page gutter (`--page-gutter` on the
inset); pages add no padding of their own. A `DataTable` inside a `ListFrame`
drops its own frame (see [Tables](#tables)).

Rules the patterns carry (each is pinned by a test next to its component):

- **Tabs are views, filters are pressed buttons.** `PageTabs` switches what the
  page shows (a route per tab with `render={<Link />}`, which renders a real
  link with `aria-current="page"`, or in-page panels). `ListFilterTabs` narrows
  one list: a Base UI toggle group (`aria-pressed`, arrow keys), not a tab list.
- **One pager.** `ListPagination` is the only pager; `DataTablePagination` (what
  `DataTable` renders) is `ListFooter` + `ListPagination` fed from the API's
  pagination shape. The page is clamped to the last one, so a stale `?page=`
  reads as the last page instead of "81–40 de 40". The summary shows on a
  single page too; the buttons only with more than one.
- **`StatStrip` columns are a maximum.** With fewer tiles the strip uses one
  column per tile; every cell draws its own hairline on a `bg-card` surface,
  so an unfilled row never shows gap-painted cells.
- **Nothing hides focus.** A `TableFrame stickyHeader` scroller has a one-row
  `scroll-padding-top`; a sticky `FormActions` bar sets a bottom
  `scroll-padding` on the page (`tokens.css`). A `Table` container is always a
  named `region` (`scrollLabel`, else the table's `aria-label`; `DataTable`
  derives it from `itemName`) and becomes focusable while it overflows, so the
  keyboard can scroll it.
- **Pass-through props.** `FormSection`, `FormRow`, `FormActions`,
  `DetailsItem`, `EmptyState` and `PageMeta` forward `id`, `data-tour` and
  `aria-*` to their root. `EmptyTitle` is an `h3` by default (`as` /
  `EmptyState titleAs` picks `h2`, `h4` or `div`); `EmptyState size="sm"`
  shrinks the icon tile and its back tiles together.
- **Meta rows never start or end a line with "·".** `PageMeta` is a `div`
  whose items each carry a leading middot that a clipping box hides at the
  start of every line.

## Tables

One table system for the lab app and the portal (the tables council spec,
T0–T8). It stays inside stock coss/ui: the muted tray and opaque card rows of
coss `Frame` + `Table variant="card"`, hairline rows, a header with no fill,
sentence-case muted header text. No zebra, no vertical rules, no boxed cells,
no uppercase or letter-spaced headers.

| Need                                                                                       | Use                                                                            |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| A list page (register, queue)                                                              | `ListFrame` (toolbar, `DataTable`, `ListFooter`)                               |
| A table inside a card or record section (value tables, readings, a client's tabs, editors) | `TableFrame` (`@calibra-facil/ui/table-frame`)                                 |
| Cells                                                                                      | `TwoLineCell`, `TruncatedText`, `EmptyValue` (`@calibra-facil/ui/table-cells`) |
| A raw table                                                                                | `Table` + `TableHeader`/`TableBody`/`TableRow`/`TableHead`/`TableCell`         |

- **One frame.** `ListFrame` is the only frame of a list page. A `DataTable`, or
  any frame marked `data-slot="data-table"`, anywhere inside it (behind a
  `hidden md:block` or any other wrapper) draws no tray of its own
  (`tables.css`). Between the page and the first row there are at most two
  painted layers: the tray and the card rows. Header cells have no fill.
- **The page scrolls a paginated list.** `ListFrame stickyHeader` is a
  deprecated no-op. Only `TableFrame stickyHeader` (with `maxHeight`) scrolls
  inside its frame: the rounded frame clips the scroller, the sticky `th`
  takes the opaque fill of its own surface (the card, or the one header tint)
  and an inset bottom hairline.
- **Pinned first column.** `TableFrame pinFirstColumn` is for comparison,
  value and entry tables that scroll sideways (a phone, a wide bench grid):
  the first cell of every row (a row header included) sticks to the start
  edge, opaque in its row's own fill (header, row, hovered, selected). The
  rows are separated borders on the cells, so every row hairline runs through
  the pinned column, and once a column has scrolled under it the pinned
  column draws an end hairline, so two readings never butt into one.
- **Sideways overflow is measured, not guessed.** `Table` sets
  `data-overflow-start` / `data-overflow-end` on its scroll container from
  scroll measurements (scroll and resize; `lib/overflow-edges.ts`, shared
  with `ListFilterTabs`). An edge fades only while columns continue past it,
  never for a table that only scrolls down, and the end fade is off at the
  scroll end; a pinned table fades its end only. The card variant's container
  is rounded like the card, so a list that scrolls sideways ends in the
  card's curve and a fade into the tray, never a square cut.
- **Current row and focus.** A row with `aria-current="true"` (the peek's
  row, the list cursor: `useListPeek` sets only the attribute) is the card
  with the `--select-bg` tint laid over it (opaque, never the tray showing
  through) and a 2 px `--select` bar on the first cell. A keyboard-focused
  row gets a 2 px ring drawn as inset shadows on its cells; on the current
  row the first cell lists the ring and the bar (just inside it) in one
  `box-shadow`, so the ring stays whole across the identity cell. Do not
  style the current row with utility classes: a utility `box-shadow` beats
  the stylesheet and drops the ring.
- **Density, not overrides.** `density` on `ListFrame`, `DataTable`,
  `TableFrame` or `Table` sets `data-density`; the cells read CSS variables
  (`packages/ui/src/styles/tables.css`): `compact` 32 px rows and header, 13 px
  body, 12 px header; `default` 40/40, 14 px (stock); `rich` 56 px two-line
  rows (14/20 + 12/16 muted, `TwoLineCell`), 40 px header; `entry` 40 px rows,
  48 px on touch. Every density sets all five tokens, so the nearest
  `data-density` wins outright: a `default` or `entry` table inside a `rich`
  frame gets its own rows. Skeleton rows are ordinary cells, so they take the
  same height.
- **Cells stay on one line** (stock `whitespace-nowrap`). `TableCell wrap`
  (`data-wrap`) opts a cell in. Long free text truncates at the shared width
  scale (`xs` 8, `sm` 12, `md` 16, `lg` 24 rem) with the full text in a tooltip
  shown only when it is cut. Identifiers, numbers, dates and status never
  truncate.
- **Numbers** right-align, header and cells alike (`numeric` on `TableHead`/
  `TableCell`, `meta.numeric` or `meta.align: "end"` on a `DataTable` column);
  every table already uses tabular figures (`tokens.css`).
- **DataTable column meta** (`data-table-meta.ts`): `numeric`, `align`,
  `truncate`, `minWidth` (instead of a table-wide minimum width),
  `headerClassName`, `cellClassName`, `label`.
- **Sorting.** `DataTableColumnHeader` takes the header's own type (no 14 px
  button in a 12 px header) and shows an arrow on the sorted column only;
  `DataTable` sets `aria-sort` on the sorted `th`.
- **States replace the table.** `DataTable empty` / `error` (or `TableState`
  for a page that renders its own state) take the place of the whole table,
  headers included, in the same card the rows would be: never a second box
  inside the tray. Loading keeps the real headers, renders `loadingRows`
  skeleton rows at the column count and announces "Carregando …" in a
  `role="status"`.
- **Accessible names.** `th` gets `scope="col"` in a header and `scope="row"`
  in a body. Every table has a name: `DataTable label` (default from
  `itemName`), `TableFrame label`, or `aria-label` on `Table`.
- **Footer.** `DataTable pagination` renders the same `ListFooter` +
  `ListPagination` a page renders on its tray ("21–40 de 142 …"; the summary
  shows on one page too).
- **Phone filter strip.** `ListFilterTabs` is its own rounded track, so its
  rounded ends stay inside the scroller, and the end fades while options
  continue past it.

`apps/web/e2e/tables.e2e.ts` checks the system on mocked pages, in light and
dark: at most two painted layers between `main` and the first cell, no
painted frame in a painted frame, header cells transparent (or sticky and
opaque, inside the curve) and one header type, constant row height, no
unmarked wrapping cell, numeric cells right-aligned with tabular figures,
skeleton rows the real rows' height, the focus ring whole on the current
row's first cell, hover fills on the rounded cells, the pinned column in the
card's tone (dark mode, where card and page differ) with its row hairlines
and its end edge once scrolled, the end fade off at the scroll end and absent
for vertical-only overflow, lists fitting at 1280 px, and the phone status
filter as one menu button.

## Record and queue primitives

The redesign's record pattern (one header grammar for every object) and its
queues (split views, peeks, a bench focus surface) are built from nine
components, one subpath each (plus `stage-tabs`, the record pages' stage tabs). They carry no app wiring: the caller maps its
state machine, RBAC and engine output to props, formats every number and date
(the components never compute or re-format a value), and keeps selection and
open state in the URL.

They are drawn in the coss/ui visual language as it ships, composed from the
package's coss components rather than re-drawn: `DataPlate` is a `Card`
(rounded-2xl, hairline border, the coss shadow) with a title row and a
borderless details grid; verdicts are `StatusBadge`s; `RevisionStamp` is an
outline `Badge`; `Peek` is the coss inset sheet; `ActionPanel` is a `Command`
in a `Popover`; shortcuts are `Kbd`s; buttons are `Button`s. Labels are
sentence-case 12 px medium sans (`text-label`, muted); Geist Mono is only for
codes, serials, IDs and numeric readings (`DataPlateField mono`, a strip
item's `mono`, a decision's `detail`). The shared class fragments live in one
internal module, `record-styles.ts`.

| module            | exports                                                                                                           | use                                                                                                                                                                                                    |
| :---------------- | :---------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-plate`      | `DataPlate`, `DataPlateField`, `DataPlateStrip`                                                                   | header card of an identity record (instrument, standard, certificate, method); the bench meta row                                                                                                      |
| `readout`         | `Readout`, `DecisionPill`                                                                                         | value ± U with unit, k, coverage probability and the decision-rule verdict (`sm` inline, `md`, `lg`)                                                                                                   |
| `revision-stamp`  | `RevisionStamp`                                                                                                   | `Rev. 0 · GUM 0.6.0 · ROT-002 rev.1` outline badge; `stampIn` fades in from 0.96 scale on signing                                                                                                      |
| `stage-tracker`   | `StageTracker`, types `Stage`, `StageState`                                                                       | machine states in order: `horizontal` (record header), `compact` (rows, cards, peek), `vertical`                                                                                                       |
| `stage-tabs`      | `StageTabsList`, `StageTabTrigger`, `BlockedStageNote`, `useBlockedStageNote`, `STAGE_TAB_CLASS`, type `StageTab` | a workflow record's tabs that are also its progress: caption per stage, blocked future stages with the reason (tooltip, and a note under the list on tap), phone edge fade and active tab kept in view |
| `record-timeline` | `Timeline`, types `TimelineEvent`, `TimelineChange`                                                               | the readable audit trail: typed events, actor, time, inline/collapsible diff, grouping by lab day                                                                                                      |
| `peek`            | `Peek`, `PeekSection`                                                                                             | side drawer previewing a record from a row, card, search result or relation                                                                                                                            |
| `split-view`      | `SplitView`, `useListNavigation`                                                                                  | list \| detail \| aside of a queue; J/K, Home/End, Enter (activate), Space (peek) on a listbox                                                                                                         |
| `action-panel`    | `ActionPanel`, type `ActionPanelAction`, `Shortcut`                                                               | Raycast-style action list: primary on Enter, search, shortcuts, disabled-with-reason, destructive last                                                                                                 |
| `focus-shell`     | `FocusShell`, `FocusStepRail`                                                                                     | full-screen focus layout (Bench): exit + Esc, step rail, work, result rail, sticky bottom bar                                                                                                          |

The timeline is published as `record-timeline`, not `timeline`: the lab app
keeps its own generic `components/ui/timeline`, and
`calibra/no-app-ui-primitive-recreation` would flag it if the package owned
that name.

Rules the primitives carry (each pinned by a spec next to its component):

- **Portal-light.** `data-plate` and `readout` import only React, `cn`, the
  status tones and the coss `Card` / `Badge` (whose only dependency is Base
  UI's `useRender` helpers: no popup, tooltip or motion), so the portal can
  render them in its initial graph. The status and revision-stamp slots of
  `DataPlate` take elements; the plate never imports them. `stage-tracker` (tooltip),
  `peek`, `action-panel` (popover + cmdk) and `focus-shell` belong to the lab
  app or to lazy portal routes.
- **Colour means status, and never alone.** Verdicts and stage states are tone
  plus text (a badge with a dot, a marker with a glyph); done stages are ink.
  Blue is selection and focus only: the current stage's ring, the selected
  row's soft `--select-bg` fill and 2 px `--select` bar, the focus ring, links.
  Every colour is a `tokens.css` variable, so both themes and the
  `data-primary="brand"` variant re-theme the primitives.
- **Real data only.** A plate field with no value reads "não informado"; the
  stamp renders nothing without data. No decorative seals or serials.
- **Keyboard.** `useListNavigation` gives the list `role="listbox"` and each
  row `role="option"` with a roving tab stop (the selected row, else the
  first); rows are text-only: ARIA forbids links and buttons inside an option, so
  per-row actions go through Enter, Space or the `ActionPanel`. With `global`, J/K also move the selection from outside the
  list without stealing focus, never from a field or a dialog. `Peek` takes
  focus on its own surface: Enter opens the record, Space/Esc close, J/K call
  `onNavigate`; focus returns to the opener or to `returnFocus` (the row now
  selected). `FocusShell` binds Esc to exit unless a field, an open dialog or
  menu, or an earlier handler owns it. Global listeners go through
  `useWindowKeydown` (`useEffectEvent` + `useMountEffect`), so there is no raw
  `useEffect`. An `ActionPanel` shortcut always carries ⌘/Ctrl or Alt: a bare
  letter is neither bound nor shown, and `bindShortcuts` (from outside the open
  panel) never runs a destructive action (single keys never approve, cancel or
  delete).
- **Stage tabs are the progress.** A workflow record (service order,
  calibration) shows its machine as its tabs (`stage-tabs`), not as a separate
  tracker card: each `StageTabTrigger` carries a caption ("Concluída",
  "Atual", "Bloqueada"), a blocked stage stays focusable and `aria-disabled`
  with its reason, and the owner of the `Tabs` ignores a change to it through
  `useBlockedStageNote().intercept`, showing `BlockedStageNote` under the
  list. `StageTabsList` scrolls sideways on a phone with no scrollbar, fades
  the edge that hides more tabs, and keeps the open tab in view
  (`activeValue`).
- **No card inside a card.** `Peek` and sheets are already cards: put a record's
  fields in `<DataPlate variant="plain">` there. `FocusShell` renders the page's
  `<main>` by default; inside the app shell, whose `<main>` already exists, pass
  `landmark="region"`. Its save/offline status stays visible on a phone, on a
  row of its own.
- **Unavailable is visible.** An `ActionPanelAction` with `disabledReason`
  stays listed, dimmed, with the reason read as "Indisponível: …"; choosing it
  does nothing. A blocked stage is a focusable button whose reason shows in a
  tooltip and is always in its accessible name. The panel never confirms a
  regulated action: `onSelect` opens that action's own confirmation.
- **Motion.** The peek enters and leaves to the right in 160 ms
  (`cubic-bezier(0.2, 0, 0, 1)`); the stamp-in is a 200 ms `@starting-style`
  fade that scales up from 0.96; under `prefers-reduced-motion` both only fade.
  Nothing animates on J/K or on keyboard-driven changes.
- **Peek is non-modal by default** (no backdrop, no focus trap, an outside
  click does not dismiss it), so clicking another row re-targets it;
  `modal` restores the dialog behaviour.

## PDF preview

`@calibra-facil/ui/pdf-preview` shows a PDF with Mozilla's pdf.js (`pdfjs-dist`,
Apache-2.0, pinned exactly in `packages/ui/package.json`) instead of the
browser's PDF frame, which looked different in every browser and in Electron.

- **`PdfThumbnail`**: page 1 drawn to a canvas at the screen's pixel ratio, fit
  to width on white paper (rounded, clipped, soft shadow; the paper stays white
  in dark mode), a page-count chip for more than one page, a skeleton of the
  page's shape while loading. `url={null}` shows the skeleton without fetching
  (a presigned link still in flight). `onOpen` makes it a button.
  `renderFallback(error)` replaces it when the file cannot be fetched or parsed;
  the default is a card with an "Abrir PDF" link.
- **`PdfViewer`**: a near-full-screen `Dialog` (a bottom sheet on phones) with
  every page, drawn only while within about a screen of the view, pdf.js's text
  layer (selectable, readable by assistive technology), zoom (fit to width,
  100%, steps from 25% to 400%), the page indicator and navigation, "Baixar"
  (saves the bytes already fetched; `onDownload` replaces it) and "Abrir em nova
  aba" (`onOpenExternal` replaces the plain link, e.g. to fetch a fresh
  presigned URL). Keys: Esc closes, Ctrl/⌘ + / − / 0 zoom, PageUp/PageDown and
  Home/End move between pages. Smooth scrolling is off under reduced motion.
- **`documentKey`** names the document when its URL is re-signed on every
  request: thumbnail and viewer share one fetch and one parsed document
  (reference-counted, destroyed 20 s after the last user unmounts).

**Loading and the bundle.** Nothing from pdf.js is in an app's initial graph:
`pdf-document.ts` imports `pdf-runtime.ts` dynamically on first mount, and that
chunk carries pdf.js, the text-layer CSS and the worker, which is a file of the
same build (`pdfjs-dist/build/pdf.worker.min.mjs?url`), never a CDN. The portal
excludes the `pdf-*` components from its Tailwind scan (it does not use them).

**What the deployment must allow.** The file is fetched with `fetch` (CORS,
no cookies), so the file store must answer the app's origin with
`Access-Control-Allow-Origin` (the Versity gateway in `docker-compose.yml` and
`deploy/compose.yaml` runs with `--cors-allow-origin "*"`), and the CSP must list
the store in `connect-src` (`deploy/Caddyfile` `csp_web` does, via
`{$FILES_URL}`; `apps/web/public/_headers` and the desktop renderer's policy list
Cloudflare R2's S3 endpoint, `https://*.r2.cloudflarestorage.com`). The worker needs nothing beyond `default-src 'self'`; pdf.js 6
has no `eval` path and the preview turns its WebAssembly decoders off, so no
`'unsafe-eval'` or `'wasm-unsafe-eval'`. When the fetch is refused (no CORS rule,
or a store the CSP does not list) the thumbnail calls `renderFallback`; the lab app's
certificate preview falls back to the old frame there, which needs `frame-src`
to list the store (`_headers` lists R2; the desktop allows `https:`).

## Icon-only buttons

`Button` is typed so `size="icon" | "icon-xs" | "icon-sm" | "icon-lg" | "icon-xl"`
requires `aria-label`. `button.test.tsx` pins this with `@ts-expect-error`, so loosening
the type fails `check-types`.

## Lint guards

- `calibra/no-app-ui-primitive-recreation` — an `apps/*/src/components/ui/<name>.tsx`
  whose name is a package component, or an import of `@/components/ui/<name>` for
  one, is an error. The name list is read from `packages/ui/src/components`.
  Components only one app renders (web: `currency-input`, `date-input`,
  `input-otp`, `masked-input`, `timeline`, `direction`) stay in
  that app.
- `calibra/no-raw-palette-color-classes` — ratchet on `text|bg|border|ring-<palette>-<step>`
  in `apps/web|portal/src/features` (tests exempt). Files that still use a palette
  step are listed with their exact count in
  `packages/oxlint-plugin-calibra/src/lib/palette-baseline.ts`; a file may never
  gain one. After migrating a file to `STATUS_TONE` or a theme token, run
  `pnpm --filter @calibra-facil/oxlint-plugin-calibra baseline:palette` so the
  allowance shrinks (the plugin's tests fail when a count is stale in either
  direction).

## Adding or changing a component

Change `packages/ui/src/components/<name>.tsx`; do not copy it into an app. Add a
spec next to it. If the portal starts rendering a component, make sure it is not
on the portal's `@source not` list.

The package carries the full coss/ui set, including components no page renders
yet (autocomplete, checkbox-group, context-menu, drawer, fieldset, form, group,
meter, number-field, pagination, preview-card, radio-group, slider,
toggle-group, toolbar). The `./*` export hides them from knip, so a component
that stays unused after the redesign should be removed rather than kept as
stock.
