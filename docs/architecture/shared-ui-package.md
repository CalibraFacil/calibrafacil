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
  styles/       # tokens.css (entry), shadcn.css (data-* variants, accordion keyframes),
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

Nothing in the package hard-codes a colour. The components are coss/ui
(https://coss.com/ui) ports and use the coss token set (`--border` and
`--input` as alpha hairlines, `--radius: 0.625rem`, ...), all defined once in
`styles/tokens.css`:

- the coss status tokens `--success`, `--warning`, `--info` and
  `--destructive-foreground`, each with a `-foreground` text step;
- the core coss tokens (`--background`, `--foreground`, `--border`, `--input`,
  `--muted`, `--sidebar*`, ...), light and dark, so both apps share one theme
  and add only their chart series. `--primary` is the Calibra brand blue
  (default buttons, links, selected and active states; in dark mode a light
  blue-400 fill with dark text, as coss does, so it also reads as text);
  everything else is the coss neutral. `--destructive` is red-600 (coss uses
  red-500) so `text-destructive` body text and white-on-red labels reach 4.5:1;
- `--brand` / `--brand-foreground` — aliases of the primary, for code that means
  "the brand" rather than "the primary action";
- `--signal-ok*`, `--signal-warning*` — aliases of the success / warning tokens
  for older call sites;
- `--ink` — the neutral the console shadows mix from;
- the `animate-skeleton` shimmer (static under reduced motion).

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
  its initial bundle (the lab app passes its Hugeicons through `icons`). Tests mock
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
| `list-frame`                   | `ListFrame`, `ListToolbar`, `ListSearch`, `ListFilterTabs`, `ListToolbarEnd`, `ListFooter`, `ListPagination` | list page body: instant search, status filter with counts, table, pagination  |
| `details-list`                 | `DetailsSection`, `DetailsList`, `DetailsItem`                                                               | the "Detalhes" key/value card of a detail page                                |
| `form-section`, `form-actions` | `FormSection`, `FormRow`, `FormActions`                                                                      | sectioned page forms with a sticky save bar                                   |
| `empty`                        | `EmptyState` (plus the composable `Empty*` parts)                                                            | designed empty / zero states                                                  |

`SignalTile` lives in `stat-strip` and is re-exported from `instrument-panel`.
The lab app's shell owns the horizontal page gutter (`--page-gutter` on the
inset); pages add no padding of their own. A `DataTable` inside a `ListFrame`
drops its own frame.

Rules the patterns carry (each is pinned by a test next to its component):

- **Tabs are views, filters are pressed buttons.** `PageTabs` switches what the
  page shows (a route per tab with `render={<Link />}`, which renders a real
  link with `aria-current="page"`, or in-page panels). `ListFilterTabs` narrows
  one list: a Base UI toggle group (`aria-pressed`, arrow keys), not a tab list.
- **One pager.** `ListPagination` is the only pager; `DataTablePagination` (what
  `DataTable` renders) is an adapter over it. The page is clamped to the last
  one, so a stale `?page=` reads as the last page instead of "81–40 de 40".
- **`StatStrip` columns are a maximum.** With fewer tiles the strip uses one
  column per tile; every cell draws its own hairline on a `bg-card` surface,
  so an unfilled row never shows gap-painted cells.
- **Nothing hides focus.** A `ListFrame stickyHeader` scroller has a one-row
  `scroll-padding-top`; a sticky `FormActions` bar sets a bottom
  `scroll-padding` on the page (`tokens.css`). A `Table` container that
  overflows becomes a focusable, named `region` (`scrollLabel`, `DataTable`
  derives it from `itemName`) so the keyboard can scroll it.
- **Pass-through props.** `FormSection`, `FormRow`, `FormActions`,
  `DetailsItem`, `EmptyState` and `PageMeta` forward `id`, `data-tour` and
  `aria-*` to their root. `EmptyTitle` is an `h3` by default (`as` /
  `EmptyState titleAs` picks `h2`, `h4` or `div`); `EmptyState size="sm"`
  shrinks the icon tile and its back tiles together.
- **Meta rows never start or end a line with "·".** `PageMeta` is a `div`
  whose items each carry a leading middot that a clipping box hides at the
  start of every line.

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
