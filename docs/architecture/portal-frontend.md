# Portal Frontend Architecture

This document defines the architecture rules for `apps/portal` — the client-facing
portal that calibration-lab customers use to track calibration status, retrieve
certificates, request calibrations, and follow instruments in for repair.

The portal is a Vite SPA (React 19 + TanStack Router/Query). It is smaller and
narrower than `apps/web`, but it shares the same design language and the same
package-boundary discipline. Read `docs/architecture/web-frontend-architecture.md`
for the dashboard rules — this doc covers what is **specific to the portal**.

## Goals

- Compose **stock coss/ui** from `@calibra-facil/ui` (Card, Badge/StatusBadge,
  ListFrame/DataTable/TableFrame, StageTracker, Readout), the same look as the
  lab app; never invent a parallel aesthetic (see "Design system" below).
- Keep the portal a thin, cookie-authenticated client over a narrow `/api/portal/*`
  surface, with no dependency on API server implementation files.
- Move page implementations into feature modules as they grow, mirroring `apps/web`.
- Speak the customer's language: copy is written in pt-BR and translated with Lingui
  (`docs/architecture/i18n.md`), status is shown through a single
  semantic tone vocabulary, and identifiers in URLs are opaque.

## Directory Responsibilities

```txt
apps/portal/src/
  routes/            # TanStack file-based routes (route tree). Public + _authenticated
    _authenticated/  # Cookie-gated app shell + pages
    v/               # Public certificate verification (/v/$token)
    service-order-access/  # Public service-order view (/service-order-access/$token)
  features/          # Extracted domain modules (page + queries + types + components + tests)
  components/        # Portal-wide building blocks: portal-page, query-error-alert,
                     # list-search-box, stacked-rows, record-icon-tile, status-pill,
                     # certificate-lifecycle-pill, timeline, route-boundaries…
                     # (primitives, page patterns and instrument-panel come from @calibra-facil/ui)
  lib/               # calibration-status, status-labels, format, platform, api-fetch (getApiBaseUrl), portal-api (createPortalClient), portal-clients/ (one client per endpoint group)
  hooks/             # use-large-screen (use-mount-effect and use-mobile come from @calibra-facil/ui)
```

### Routes and feature modules

The portal is **partially feature-first**. The mature pattern — already used by
`features/dashboard/` and `features/service-orders/` — extracts page UI, its
TanStack Query hooks (`queries.ts`), view-model `types.ts`, and tests into a
feature module, leaving the route file as a thin adapter.

Every route file is a thin adapter: `createFileRoute`, `beforeLoad`/search
validation, and a small wrapper that reads `Route.useParams()`/`useSearch()`/
`useRouteContext()` and passes them to the page in `features/<domain>/` as props.
Page UI, queries and mutations live in the feature module (the authenticated
shell is `features/shell/portal-layout.tsx`, the sign-in pages are in
`features/auth`, the invite page in `features/invitations`). Do not add
route-local `-components` folders or grow a route file past an adapter.

`components/`, `lib/`, `utils/` and `hooks/` are low layers and never import
`features/*` (`calibra/no-features-import-from-low-layers`, empty baseline, same
rule as the web app). The shell chrome (sidebar, header, nav, access switcher,
command menu) is under `features/shell`; `Brand` is in `features/branding`.

## Route registry

`lib/route-registry.ts` is the one declaration of what each portal route is
called and where it shows up, keyed by the router's `to` (`portalRoutes`). It
replaces the hand lists that used to restate the routes:

| Reader           | Field / helper                                                             |
| :--------------- | :------------------------------------------------------------------------- |
| sidebar          | `nav` (`portalNavSections`, badges from `useOverview`, `activeOn`)         |
| command palette  | `command` (`portalCommandRoutes`: "Ir para" pages and actions)             |
| breadcrumb       | `title` (`routeCrumbs`)                                                    |
| settings sidebar | `settingsNav` (`settingsNavRoutes`)                                        |
| tab title        | `title` (`routeTitle`, read by `BrandingProvider`: "<page> \| <brand>")    |
| sign-in redirect | `afterSignIn` (`portalRedirectPrefixes`, used by `sanitizePortalRedirect`) |

The table is `satisfies Record<PortalRouteId, RouteDef>`, so a route added to the
route tree does not compile until it is declared there. A new page therefore
needs one entry (title, nav placement if it has one, `afterSignIn`) and no edit in
the sidebar, the palette, the header or `auth-redirect.ts`. The module is in the
initial bundle graph (the sign-in redirect reads it), so it imports no component:
icons are ids, mapped to glyphs by `components/portal-icons.ts`.

The nav is flat (spec §2.7): **Início · Instrumentos · Pedidos · Documentos**,
Configurações at the sidebar's foot. Each entry has an `order`, and `activeOn`
lists the pages folded into it, which light it (`isNavItemActive`): calendar,
reliability and out-of-tolerance under Instrumentos, service orders and the
quote page under Pedidos. Those pages keep their routes.

## Page Anatomy and Shared Pieces

The portal is built from the same coss/ui page patterns as the lab app (from
`@calibra-facil/ui`, frozen in `packages/ui`), plus a few portal-local pieces
for what the portal cannot import from `apps/web/src/shared`:

| Piece                                                                  | Where                                             | Use                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| :--------------------------------------------------------------------- | :------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PageHeader` (+ `PageMetaItem`)                                        | `@calibra-facil/ui/page-header`                   | Every page's header: title, meta facts, back link, secondary `actions` (an overflow menu on phones) and one `primaryAction`. The portal's own `components/page-header.tsx` is gone.                                                                                                                                                                                                                                                                                                                                          |
| `PortalPage`                                                           | `components/portal-page.tsx`                      | The page column: `PageContainer` wearing `.portal-shell` (or `size="narrow"` → `.portal-shell-sm`). Every authenticated page root.                                                                                                                                                                                                                                                                                                                                                                                           |
| Counts (no tiles)                                                      | `Card` + plain numbers                            | Numbers that inform a decision are plain counts in one `Card` (label with a small tone dot, number in foreground), never tinted tiles (`StatStrip`/`SignalTile` are legacy; do not add new ones). A count that summarises a list links to it with the same filter, so the number is the list's total (Início's fleet strip: Em dia / Vencem em 30 dias / Vencidos open Instrumentos on `dueStatus`; "sem data" and "no laboratório" are a note under it).                                                                    |
| `OrderStatusCard`                                                      | `features/requests/order-status-card.tsx`         | The C1 status card of a request or service order: the state in the customer's words as the title, one sentence, who acts ("Com você" / "Com o laboratório"), the next action in place of an estimate (the API gives none), then the `StageTracker` (horizontal; `list` on phones). The detail page's one focus: the facts below it are not repeated in it.                                                                                                                                                                   |
| `order-stages.ts`                                                      | `features/requests/order-stages.ts`               | The Pedidos stage model (Recebido → Em avaliação → Orçamento → Em calibração/Em serviço → Certificado emitido/Pronto → Entregue) mapped from each machine onto the stages it has: a request has no quote and no delivery (4 stages; a converted request reads its calibrations' states on the detail only, and elsewhere, where the list carries no job progress, it reads as handed over: "Convertida em calibração", finished, no owner), a service order drops Orçamento when it never had a quote. Pure and unit-tested. |
| `ListFrame`, `ListToolbar`, `ListFilterTabs`, `ListPagination`         | `@calibra-facil/ui/list-frame`                    | List pages: toolbar, filter tabs with counts, table, footer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `ListSearchBox`                                                        | `components/list-search-box.tsx`                  | A list's search: `useDebouncedSearch` inside its own component, so a keystroke re-renders the box only and the page renders on commit (URL `q`). Remount with a new `key` for "Limpar filtros".                                                                                                                                                                                                                                                                                                                              |
| `StackedRows` / `StackedRow`                                           | `components/stacked-rows.tsx`                     | The phone layout of a list. A list renders it **instead of** the `DataTable` below `md` (`useIsMobile`), never both.                                                                                                                                                                                                                                                                                                                                                                                                         |
| `QueryErrorAlert`                                                      | `components/query-error-alert.tsx`                | The error state of a page or list, with a retry. A detail page shows it for a failed load and keeps "não encontrado" for a real 404/400 (`isPortalNotFound`, `lib/api-fetch.ts`); detail queries use `retry: retryUnlessClientError` so a 404 does not wait out three retries.                                                                                                                                                                                                                                               |
| `DetailsSection` / `DetailsList` / `DetailsItem`                       | `@calibra-facil/ui/details-list`                  | The Detalhes rail of a two-column detail page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `EmptyState`                                                           | `@calibra-facil/ui/empty`                         | Empty lists and not-found pages (`titleAs="h2"` when it is the page's first heading after the header).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `RecordIconTile`, `CertificateLifecyclePill`, `StatusPill`, `Timeline` | `components/`                                     | Header media tile, the certificate lifecycle chip (Vigente / Substituído / Retirado), status chips by tone, the order timeline.                                                                                                                                                                                                                                                                                                                                                                                              |
| `PublicShell` / `PublicStatusCard`                                     | `features/branding/public-shell.tsx`              | Every page outside the app shell (magic link, invitation, access code, public quote, `/v/$token`): the lab lockup and one card or a document column.                                                                                                                                                                                                                                                                                                                                                                         |
| `QuoteRejectDialog`                                                    | `features/service-orders/quote-reject-dialog.tsx` | The quote refusal confirmation, shared by the signed-in order page and the public quote link: cannot be dismissed mid-request, keeps the typed reason on failure, keeps focus (read-only field, `focusableWhenDisabled` buttons), and words the loss by the order's stage (`midJob` from `isMidJobQuote`). Both pass `reasonRequired` (no refusal without a reason), and both gate approval on the same `QuoteAcknowledgement` checkbox (`quote-acknowledgement.tsx`).                                                       |

Lists follow the wave rules of the lab app: search through `ListSearchBox`
(URL state set on commit; list and counts read the committed value),
pagination through `useClampedPage` (`@calibra-facil/ui/use-clamped-page`:
skeleton while `isLoading`, an empty state only when `isEmpty`), counts that
never cost a request the list's own total already answers and that match the
sidebar and dashboard definitions (`useOverview`).

**Toasts** go through `toast` from `@calibra-facil/ui/toast-facade`, never the
provider module: the facade queues calls until the provider registers, and
`routes/__root.tsx` mounts `ToastProvider` with `React.lazy`, so Base UI Toast
(~50 KiB) stays out of the initial graph. Toast by outcome: an error is
`toast.error`, never a green success.

## Design System: stock coss

The portal composes the **stock coss/ui** components of `@calibra-facil/ui`,
exactly as the lab app does (spec §5): `Card` (`CardHeader`/`CardPanel`),
`Badge` and `StatusBadge` (the tone vocabulary below), `ListFrame` +
`DataTable` for lists and `TableFrame` for tables in a section, `StageTracker`
for workflow progress, `Readout` for a measured value, `Alert`, `Checkbox`,
`Dialog`. Sections of a detail page are flat (a heading and content, 32 px
apart); cards hold lists, tables and the one status or decision block.

Rejected looks, do not reintroduce: tinted stat tiles, boxed key/value cells
with internal borders, uppercase letter-spaced mono micro-labels, beige tints.

The older **instrument-panel** kit (`@calibra-facil/ui/instrument-panel`:
`Panel`, `PanelHeader`, `SignalTile`, `BlueprintGrid`, `StaggerGroup`) is
legacy. Keep `Panel` only where it is a plain, untinted container on a page
not yet converted; new surfaces use `Card`. Início, Pedidos, the request and
service-order pages and the quote approval page no longer use it.

Typography uses **Geist Sans** (`--font-sans`) for text and **Geist Mono**
(`--font-mono`) for codes, serials, IDs and numeric readings, never for labels or
names. Numbers that update should use tabular figures so the layout does not shift.

Tables follow the shared table system (`docs/architecture/shared-ui-package.md`,
"Tables"): one `ListFrame` tray with the opaque card rows and no fill on header
cells, a `density` per table (`rich` for two-line identity rows, `default` for one
line), column `meta` for numeric alignment and truncation, `EmptyValue` ("—") for
missing values, `TableState` for empty / no results / error, and `TableFrame` for
tables inside a page section.

When in doubt, look at how the same shape is rendered in `apps/web` and match it.

## Status Vocabulary

All status is expressed through one tone vocabulary, `SignalTone`:

| Tone       | Color       | Meaning                        |
| :--------- | :---------- | :----------------------------- |
| `ok`       | emerald     | scheduled / healthy / released |
| `critical` | destructive | overdue / breached / rejected  |
| `warning`  | amber       | due soon / attention           |
| `info`     | primary     | in progress / informational    |
| `neutral`  | muted       | unscheduled / inert            |

- `lib/calibration-status.ts` — `getCalibrationStatus(nextCalibrationDate, now?)`
  returns `{ status, tone, label, daysDelta, description }`
  (OVERDUE→critical, DUE_SOON→warning, SCHEDULED→ok, UNSCHEDULED→neutral;
  `DUE_SOON_DAYS = 30`). It also exports the deep-linkable `CALIBRATION_FILTERS`.
  It is unit-tested (`calibration-status.test.ts`) — keep it pure and testable.
- `lib/status-labels.ts` — request and service-order status → label + `SignalTone`.
- `@calibra-facil/ui/status-tone` — the `STATUS_TONE` class map (theme tokens, no
  raw palette steps). `components/status-pill.tsx` — `StatusPill`, keyed by
  `SignalTone`, used everywhere a status renders.

Do not introduce ad-hoc color choices for status; map to a tone instead.

## Data and Transport

The portal does **not** use `@calibra-facil/client-runtime` and must **never**
import `@calibra-facil/api` or `apps/api/*`. It talks to a narrow, cookie-
authenticated `/api/portal/*` surface with raw `fetch`, wrapped in TanStack Query.

Each endpoint is declared **once**, as an endpoint definition in
`packages/contracts/src/endpoints/portal*.ts` (method, path, query/body schemas,
response schema, failure message), grouped in `PORTAL_ENDPOINT_GROUPS`. The portal
turns a group into a typed client with `createPortalClient` (`lib/portal-api.ts`),
one module per group in `lib/portal-clients/` (`portalShellApi`,
`portalDashboardApi`, `portalAssetsApi`, ...):

```ts
const overview = await portalDashboardApi.overview();
const { data } = await portalAssetsApi.list({ query: { page: 2, limit: 20 } });
await portalVisitsApi.confirm({ params: { id } }, { serverErrorMessage: true });
```

A page imports only the groups it calls, so its chunk carries only their
response schemas. There is no object over every group: the authenticated route
sits in the initial graph and calls the shell group, and one client over all
twelve groups put every portal schema on every page.

- The input is one object, `{ params, query, body }` (each key only when the
  endpoint has it); the result is the response schema's type. Never write a
  `/api/portal/...` string, a `URLSearchParams` or a hand-typed response in the
  portal: add or change the definition instead. Types of a response are
  `z.infer` aliases of the contract (`PortalOverviewResponse`, ...).
- It is the portal's own transport (`fetchPortalJson`: `credentials: "include"`,
  non-2xx becomes a `PortalApiError` with the definition's `failure` message, or
  the API's own message with `{ serverErrorMessage: true }`, and the body is
  parsed with the schema: strict in development and tests, a warning in
  production). It is not `endpointClient` of `client-runtime` because the portal
  must not depend on that package; the two share only the pure request builder of
  `@calibra-facil/contracts` (`buildEndpointRequest`: how a definition and an input
  become a path and a query string).
- A link the browser opens (a document, not JSON) uses `portalEndpointUrl(def, input)`.
- The API mounts its handlers against the same definitions (`mount`), and the
  route-drift spec checks that every definition is served at its method and path.
  The portal groups are kept out of `ENDPOINT_GROUPS`: the lab SDK, the data-policy
  registry and the desktop stubs are built from that list, and none of them call
  the portal. The portal never runs on the desktop, so every portal definition is
  `cloud-only`.

**Session state is the exception:** it goes through the Better Auth client
(`portalAuthClient` — `usePortalSession`, magic-link sign-in), not raw `fetch`. That client is distinct from
`@calibra-facil/client-runtime`, so the rule above still holds: the portal never
imports `client-runtime` or `@calibra-facil/api`. Only business data under
`/api/portal/*` uses raw `fetch`.

- `getApiBaseUrl()` (`lib/api-fetch.ts`, over `resolveApiBaseUrl` in `@calibra-facil/shared/api-base-url`, which the lab app uses too) resolves the API origin per host
  (localhost:3000 in dev, `VITE_API_URL` when set, else the same origin). Always go through it; never hardcode the origin.
- Wrap reads in `useQuery` with a stable `queryKey` and a sensible `staleTime`.
- **Authenticated query keys carry the active portal access; the switch is
  what guarantees tenant scope.** The API answers for whichever access the
  _session_ names (`portal_session.active_access_id`; a person can have access to
  several customers, at several laboratories), never for the access in a key, so a
  key cannot make a request answer for another customer. The guarantee is the
  switch path (`handleSwitch` in `features/shell/portal-access-switcher.tsx`): it
  cancels in-flight portal queries, calls `POST /api/portal/accesses/active` (a
  failure keeps the old access, its cache and its stored choice), then
  `adoptActiveAccess` (`lib/portal-access-sync.ts`) removes every portal entry of
  the other accesses. Startup clears the whole cache only when a different user
  signs in (`loadPortalStartup`). The access in the key keeps an entry fetched for
  one customer from being read under another's key and scopes `placeholderData`.
  The lab app has the same rule with a different mechanism (a full reset on switch,
  `apps/web/src/lib/switch-scope.ts`, see `web-frontend-architecture.md`). A
  second portal tab follows a switch made in another one: the switcher stores
  `portal-active-access`, the `storage` event reaches only the other tabs, and
  `watchOtherTabAccess` (`lib/portal-access-sync.ts`, mounted by
  `CrossTabAccessSync` in the layout) cancels the portal queries, applies the
  access to its own session and removes the other accesses'
  entries. Keys are built only by the factory in `lib/portal-keys.ts` (`usePortalKeys()`:
  `keys.asset(id)`, `keys.requests`, ...), which prepends the access through
  `portalQueryKey` (`lib/portal-query-keys.ts`) — for `useQuery`,
  `invalidateQueries`, `setQueryData` and placeholder scopes alike; never a
  literal array or a retyped `key("portal-...")` string at a call site. Public
  and pre-auth queries (verification, invites, magic link, branding) and the
  user-level access list stay unscoped, under `portalPublicKeys`.
- **Contracts come from `@calibra-facil/contracts/portal-client`, never the
  barrel** (`packages/contracts/src/portal-client.ts`, a lint error otherwise).
  The barrel builds every Zod schema of the lab app, the sync protocol and the
  desktop at import time, which a bundler cannot drop. A name the portal needs
  and the entry lacks is added to the entry. What the initial graph needs has
  smaller entries: `@calibra-facil/contracts/portal-shell` (the shell group and
  its schemas) and `@calibra-facil/contracts/endpoint-client` (the request builder
  and response validation).
- **No barrel of the lab reaches the portal.** The portal's contract modules
  import `@calibra-facil/schemas` and `@calibra-facil/shared` by subpath
  (`schemas/asset-query`, `schemas/machines/visits`, `shared/service-orders`, ...),
  never `@calibra-facil/schemas`, `@calibra-facil/schemas/machines` or
  `@calibra-facil/shared` (each pulls every lab schema or machine, which a bundler
  cannot drop either); the portal's own code does the same for values (a
  type-only import is erased). Sign-in and the session come from
  `@calibra-facil/auth/portal-client`, never `@calibra-facil/auth/client`, which
  builds the lab's client (passkey, SSO, organization roles). A route file is in
  the initial graph (its `validateSearch` and `beforeLoad` are not split), so it
  imports small modules only (`features/fleet/instrument-view.ts`, not the
  feature's `types.ts`). The initial graph is held by
  `apps/portal/scripts/check-bundle-size.mjs`, which CI runs after the build
  (`Bundle budgets` step); the script's header says what the budget contains.
- Início is powered by `GET /api/portal/overview` (an aggregation endpoint
  in `apps/api/src/domains/portal/routes/portal-dashboard.ts`) via `features/dashboard/queries.ts:useOverview`;
  the sidebar badges and the Pedidos tab counts reuse the same hook so counts cannot drift.
  Its "Precisa de você" checklist (`features/dashboard/attention.ts`) adds the open
  out-of-tolerance events and the unacknowledged §7.10 notices, and every count it
  states is the total of the list the row opens (see the module's header). The
  overdue row reads the overdue fleet list (`useOverdueAssets`, split by `inLab` in
  `features/requests/overdue.ts`): instruments already at the laboratory are left out
  of "Solicitar os N vencidos" and its preselection and listed under "Com o
  laboratório" instead. The §7.10 acknowledgement happens only on Fora de
  tolerância; the instrument page links to the notice's card (`#aviso-…`).
- **Pedidos** (`/requests`) merges calibration requests and service orders into one
  list (`features/requests/pedidos.ts`, `usePedidos`). A type filter (`?tipo=solicitacao|os`)
  pages one endpoint on the server; "Todos" fetches the first `page × size` rows of
  each (both sort newest first) and merges them, up to the API's 100-row page. The
  `/service-orders` list route redirects to `/requests?tipo=os` (with its `status`
  and `q`); the order detail and the quote page keep their routes. The API has no
  request ↔ order link, so the list never draws one.
- **Quote approval** (`/service-orders/$id/quote`) is the existing approve / reject
  commands on a page of their own: itemized quote, total, validity, who issued it,
  the consequence before the button, an acknowledgement checkbox (sent as
  `acceptedTerms`), a required refusal reason, no optimistic success (the decided
  state shown is the refetched order's).
- The server redacts what customers must not see — e.g. the portal service-order
  endpoints return client-visible projections, and the assets list accepts a
  portal-local `dueStatus` filter without touching the shared list schema.

## Startup, Boundaries and Lists

- **Startup is parallel.** `_authenticated`'s `beforeLoad` calls
  `loadPortalStartup` (`features/shell/portal-startup.ts`), which starts the session read,
  the accesses query (`ensureQueryData`, user-level key `["portal-accesses"]`) and the
  branding prefetch together. The active access is read off the session, so the only
  dependent request is `POST /api/portal/accesses/active`, and only when the session does
  not already name the stored access. Do not add a request that waits on another without a
  real data dependency, and do not move the access switch back into a mount effect.
- **Branding never blocks.** The root route kicks the branding request first
  thing and its loader waits at most `BRANDING_FIRST_PAINT_WAIT_MS`; a failed
  or slow request leaves the CalibraFácil default brand, which swaps to the
  lab's once it lands.
- **Boundaries are router defaults** (`components/route-boundaries.tsx`:
  `defaultErrorComponent`, `defaultPendingComponent`, `defaultNotFoundComponent`,
  `defaultOnCatch`). Crashes are reported through `reportClientError` from `@calibra-facil/shared/client-error`:
  one structured `console.error` line (JSON), no third-party SDK, no network
  call. The boundaries are in the
  initial graph, so they use `@calibra-facil/ui/panel-styles`,
  `@calibra-facil/ui/button-variants` and inline glyphs instead of
  `instrument-panel`, the `button` primitive or the icon barrel. The package
  toaster takes no icon set for the same reason: the lab app passes its own.
- **Paginated lists keep their rows while the next page loads**: pass
  `placeholderData: keepPreviousDataInScope(key("portal-<list>"))`
  (from `@calibra-facil/shared/query-scope`). The scope guard (portal root + active
  access + list name) stops one customer's rows from showing under another after
  a switch, which plain `keepPreviousData` would allow.

## Opaque Identifiers

Customer-facing URLs should not leak the lab's internal sequence. Service orders
are routed by an opaque `public_id` (uuid): the portal SO endpoints resolve it via
`resolvePortalServiceOrderIdByPublicId(publicId, customerId)` (scoped to the
customer) before touching the serial id, and the overview/list payloads carry
`publicId` so links never expose the numeric id.

Not every entity is opaque yet — asset, calibration-request, and certificate detail
routes still use serial ids. When making a new entity addressable from the portal,
prefer an opaque public id (`gen_random_uuid()` column + a scoped resolver).

## Page Shell and Large-Monitor Layout

Every page root is a `PortalPage` (`components/portal-page.tsx`), which applies
one of two shells defined in `styles.css`:

- `.portal-shell` — lists and dashboards.
- `.portal-shell-sm` — focused detail pages and forms.

Both center and cap content, then **progressively widen** on large monitors so the
portal is not stranded in a thin column on FHD+/ultrawide displays
(`1536px → 1920px → 2400px` tiers). The `3xl` (1920px) and `4xl` (2560px)
breakpoints are declared in the `@theme` block.

> Tailwind v4 `@theme` changes (new breakpoints, fonts) are **not** picked up by
> HMR — restart the dev server after editing them.

The authenticated shell lives in `features/shell/portal-layout.tsx` (mounted by `routes/_authenticated/route.tsx`); `SidebarInset`
carries `min-w-0 overflow-x-hidden` so the inset frame keeps its rounded corners.

## Repo Guards (apply here too)

- **`useEffect` is banned.** Use derived state, event handlers, data hooks, keyed
  remounts, or `@calibra-facil/ui/use-mount-effect`.
- **`as` type assertions are banned** (oxlint `consistent-type-assertions`). Use
  type guards, `satisfies`, or schema parsing. Where a single narrowing is
  genuinely unavoidable, isolate it behind an `oxlint-disable` with a reason.
- base-ui primitives use the `render` prop, not `asChild`.
- OS-aware shortcut hints: render `⌘K` / `Ctrl K` via `lib/platform.ts`
  (`shortcutLabel`), never a hardcoded `⌘`.
- Copy is **pt-BR**.

## Bundle Budget

The router plugin runs with `autoCodeSplitting: true`, so every route's page is
its own chunk and `index.html` only loads the shell. Keep it that way:

- Heavy, decorative or chart-only code is imported with `React.lazy` where it is
  used (`SignInShaderPanel`, `DriftChart`, `TrendBarChartBody`) — never from a
  module the entry or layout imports statically.
- `styles.css` excludes the `@calibra-facil/ui` components the portal never renders
  from Tailwind's scan (`@source not`); `src/lib/ui-source-coverage.test.ts` fails
  if the portal starts importing one of them.
- `vite.config.ts` pins vendor chunks (`vendor-react`, `vendor-ui-utils`,
  `vendor-motion`, `vendor-charts`). `clsx`/`tailwind-merge`/`cva` have their own
  higher-priority chunk because recharts imports `clsx` too: without it Rolldown
  folds them into `vendor-charts` and every page preloads recharts/d3.
- `pnpm --filter @calibra-facil/portal build:ci` builds and runs
  `scripts/check-bundle-size.mjs`, which measures the **initial graph** (entry +
  every `modulepreload` in `index.html`, raw and gzip), fails if
  `vendor-charts`/`vendor-motion`/the shader panel/`pdf-runtime` appear in it, and enforces
  budgets just above the current size. The certificate preview's pdf.js code is lazy
  with ceilings of its own: the `pdf-runtime` chunk and the pdf.js worker
  (`pdf.worker.min-*.mjs`, which must never be referenced by `index.html`).
  Raise a budget only with a reason.

## Scope

The portal is **cloud-only** — it is not part of the desktop/offline split, so
there is no `runtime/` cloud-vs-desktop logic here. Do not add SQLite/outbox/sync
concerns to this app.

## Validation Checklist

For portal changes, run:

```bash
pnpm --dir apps/portal check        # prettier --write + oxlint --fix
pnpm --dir apps/portal test
pnpm --dir apps/portal build
pnpm check-types
pnpm lint
```

When the change touches a `/api/portal/*` endpoint, also run the API tests:

```bash
pnpm --dir apps/api test:run
```

Before opening a PR, confirm the boundary holds — this scan should be empty:

```bash
rg -n -g '*.ts' -g '*.tsx' -- "from ['\"]@calibra-facil/api|from ['\"]apps/api" apps/portal
```
