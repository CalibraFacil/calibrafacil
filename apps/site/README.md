# @calibra-facil/site

The project website, at `calibrafacil.com`: a home page about the open-source project, built
with Vite and React and prerendered to HTML at build time, with the user documentation
(`apps/docs`) published under `/docs`.

The home page is published in pt-BR at `/`, in English at `/en/`, in Canadian French at `/fr/`
and in Spanish at `/es/` (see "Languages" below). It is set in Mona Sans (IBM Plex Mono only for
the terminal), both self-hosted, on a studio grey with a dark counterpart; blue is used only for
measured data. One 7/5 column grid runs down the page, and each section carries one idea. In order:

1. The hero: the lab app on a laptop and the public verification page on a phone, on a worn table
   in a calibration laboratory (`desk-*` in `public/shots`, by day in the light theme and by night in
   the dark one, in each page's language), then the five points of one calibration (CAL-2026-0054, the
   Ohaus PX224 balance LCB-BAL-018 of the story demo seed), each with its error and uncertainty on one
   scale. Choosing a point opens its calculation.
2. The workflow in one sentence (`statement-section.tsx`).
3. The live calculation (`uncertainty-section.tsx`): moving one of the five readings recomputes the
   budget with the math engine itself, in the browser (`live-budget.ts`). The 1.5 MB WebAssembly
   module is fetched only when the reader reaches for a control. Below it, the engine's coverage
   factors beside an independent reference.
4. The certificate beside the public page its QR code opens, in any of the four languages.
5. Everyday work in the lab app, as tabs over real screens.
6. The client portal, with the offline desktop and the database isolation.
7. What a lab in Brazil or abroad sets, each Brazil-only feature marked as Brazil's.
8. How to install and run it, with the catalog of method templates, and the closing call.

`src/components/landing/calibration-example.ts` holds the weighing-instrument template's inputs and
its results on the math engine; tests recompute them, and check that the live calculation returns
the certificate's numbers at every point. The theme follows the OS unless the reader picks one in
the footer (kept in `localStorage`); nothing moves under `prefers-reduced-motion`.

```bash
pnpm --dir apps/site dev       # http://localhost:3002, the home page only
pnpm --dir apps/site build     # static site, documentation included, in apps/site/dist
pnpm --dir apps/site preview   # serve the build locally
pnpm --dir apps/site test      # Vitest
```

`pnpm build` runs three steps:

1. `vite build` bundles the page and writes `robots.txt` and `sitemap.xml` (every language,
   with their `hreflang` alternates).
2. `scripts/prerender.mjs` renders the page into `dist/index.html` (pt-BR),
   `dist/en/index.html`, `dist/fr/index.html` and `dist/es/index.html`, each with its localized `<head>` (`src/head.ts`), and writes
   `dist/404.html`. The browser bundle hydrates that markup, so the page reads without
   JavaScript.
3. `scripts/build-docs.mjs` copies the documentation's static export (`apps/docs/out`, built
   with `basePath: /docs`) into `dist/docs`. Under Turborepo the docs are built first and this
   step only copies them; run on its own, it installs the docs' dependencies when they are
   missing and builds them, which takes a few minutes.

The canonical URL, the Open Graph tags, `robots.txt` and `sitemap.xml` use `SITE_URL` (default
`https://calibrafacil.com`); set it at build time to host a copy elsewhere.

## Languages

The URL decides the language: `/` is pt-BR (the default and `x-default`), `/en/` English, `/fr/`
Canadian French and `/es/` Spanish; the `hreflang` of the last two is the whole language (`fr`,
`es`). Nothing redirects by `Accept-Language`; each page links to the others from the nav (a
menu), the phone menu and the footer, each language named in itself. The copy is in Lingui
(`src/locales/{pt-BR,en,fr-CA,es}.po`, in the root `lingui.config.ts`; `pnpm i18n:extract`
refreshes it, and the translators fill the translations). The
prerender activates each page's catalog before rendering it, and writes its `<html lang>`, which
is what `main.tsx` reads to activate the same catalog before hydrating; the shared number
formatters follow (`1,5` in pt-BR and French, `1.5` in English and in Spanish, written as
`es-419`). The user documentation (`/docs`) is in pt-BR and English: the French and Spanish
pages link to the English one. Each page shows the demo certificate in its own language (the
French page in Canadian French, the Spanish page in Mexican Spanish, which writes the decimal point
as the page does), and the other pages' caption names that language and the other
three.

The one `404.html` (Cloudflare serves it for every missing path, `/en/...`, `/fr/...` and `/es/...`
included) is the pt-BR page with a line in English, French and Spanish that leads to each home
page: a static page cannot know which language the
reader came from, and it never guesses from the browser.

## Screenshots

`public/shots` holds the app as the pt-BR page shows it, and `public/shots/en`, `/fr` and `/es` as
the English, French and Spanish pages show it, under the same names
(`src/components/landing/shots.ts`, which records each language's capture height where it
differs). They show the story demo seed (`apps/api/src/cli/seed-demo.ts`, the one `deploy/demo.sh`
runs) in a throwaway database, never the shared one: start your own Postgres (and S3, Gotenberg
and Mailpit) containers, point the worktree's own `apps/api/.env`, `apps/worker/.env` and
`packages/db/.env` at them (turbo does not pass a `DATABASE_URL` from the shell), run
`pnpm --dir packages/db db:bootstrap` and `bun src/cli/seed-demo.ts` in `apps/api`, and remove the
containers and their volumes by name afterwards. The seed dates its history back from the day it
runs, so the calibration's number, its public id and its verification token come from that run:

```bash
docker exec <your-postgres> psql -U calibra -d calibra -Atc \
  "select j.public_id, j.verification_token from calibration_job j join asset a on a.id = j.asset_id
   where a.tag = 'LCB-BAL-018' and j.status = 'APPROVED'"
```

`scripts/capture-shots.mjs` captures the app from it, one language per run
(`--locale pt-BR|en|fr-CA|es`; `--only` picks some of the views below, all of them by default).
It signs in through Mailpit, aborts every request that is not a GET except the sign-in's
(`/api/auth/*`) and `POST /api/dashboard/nav-counts`, a read that fills the sidebar's queue
counts, and freezes the clock at `--clock` (by default, now). `--job` takes the record's public
id, `--token` the verification token. The views:

- `record` (`record-phone`): the calibration's record at the certificate stage, on a phone.
- `app`: the same record inside the whole lab app at 1216×760, sidebar and queue counts included.
- `palette`: the command palette over the record, searching "E2".
- `inbox`: the first seven notifications of the admin's inbox.
- `home`: the technician's home (`tecnico@laboratorio.test`, signed in like the admin): the
  returned, the overdue and the first of the calibrations due in the next 7 days.
- `views`: the calibrations list filtered to "due in 7 days" and grouped by status, clipped to the
  main column (1080 wide).
- `portal` (`portal`, `portal-tablet`, `portal-phone`): the client portal's instruments by next
  calibration.
- `verify` (`verify`, `verify-phone`): the public verification page; the script
  sets the response's certificate language to the one the page's certificate crops show.
- `og` (pt-BR only): `public/og-image.jpg`, the lab app's home at 1200×630, shared by every
  language.

Every picture must come from one seed run and one clock, so the record, the certificate and the
portal tell the same dates: run the four languages and the certificate crops against the same
database, with `--clock` on the seed's own day (16:00 local), and recapture them all after a new
seed. The script turns off the reserved scrollbar gutter, hides toasts and dev overlays, and
dismisses the setup and passkey prompts. The API's hourly jobs may add notifications while it
runs (a capture across the hour can change the inbox and the counts between languages).

```bash
pnpm dev:isolated
node apps/site/scripts/capture-shots.mjs --locale fr-CA --web http://localhost:5193 \
  --portal http://localhost:5194 --mailpit http://localhost:8025 \
  --job <public id> --token <verification token> --clock 2026-12-17T16:00:00-03:00
```

The certificate crops (`cert-*`) come from the calibration's frozen certificate input, rendered
through the certificate layout in each page's language (`es-MX` for the Spanish page) and converted
by Gotenberg, with no write anywhere. The crops are found from the PDF's own words: the number in
the title, section 7 and the right border of its U column. `scripts/capture-certificate.mjs`
writes all four languages:

```bash
docker exec <your-postgres> psql -U calibra -d calibra -Atc \
  "select input from certificate_input where job_id = (select j.id from calibration_job j
   join asset a on a.id = j.asset_id where a.tag = 'LCB-BAL-018' and j.status = 'APPROVED')" \
  > /tmp/certificate-input.json
node apps/site/scripts/capture-certificate.mjs --input /tmp/certificate-input.json \
  --gotenberg http://localhost:3001
```

The calculation truncates ν_eff (34.7) to show where k comes from, as the certificate prints it. The
figures are the record's own: after a new seed run, take them from the calibration's data and results
(each point's measurement-model result and budget, in grams; the page shows milligrams).

## The hero picture

The picture is not a photograph. The table and what lies on it are a 3D scene; the laboratory
behind them and a light finish over the objects were generated with an open image model
(Z-Image-Turbo, Apache 2.0). The two screens, the printed certificate and the keyboard are then put
back from the 3D scene, whose screens are this site's own captures (`app-*`, `verify-*` and
`cert-page`), so no text of the product is generated. After recapturing those files, make the picture
again in the four languages.

## Tests

`pnpm --dir apps/site test` runs the Vitest suites in `src/`:

- `app.test.tsx` renders the home page on the server and checks its structure (one `h1`,
  landmarks, labelled sections and drawings, in-page anchors that resolve, external links that
  open safely, the
  license line and no copyright holder, no request to another origin), the numbers each drawing shows
  against the catalog template run on the math engine, the method list against the template
  registry, the verification checks against the portal's verification page, and the install
  commands against the root README, `.nvmrc` and `package.json`.
- `app-en.test.tsx` renders the English page: its copy and numbers in English, the English
  screenshots, the head (`lang`, canonical URL, `hreflang` alternates, `og:locale`), the
  language links both ways and the 404's lines in the other languages.
- `app-fr-es.test.tsx` does the same for the French and Spanish pages.
- `live-budget.test.ts` runs the live calculation on the engine: the certificate's readings give the
  certificate's numbers at every point, and equal or spread readings behave as they should.
- `app-daily.test.tsx` checks the everyday-work section's place and translation in all four
  languages.
- `landing-nav.test.tsx` covers the mobile menu (inert while closed, Escape returns focus to the
  button, a followed link closes it); `run-section.test.tsx` covers the copy buttons (a wrapped
  command is copied as one line).
- `app-lab.test.tsx` covers the section for labs in Brazil and abroad in all four languages: its
  place, its translation, the accrediting bodies it names against the product's list, "Brazil"
  on every Brazil-only feature, and the footer's disclaimer.

## Deploying

`dist/` is plain static files, so any static host works. `wrangler.jsonc` deploys it to
Cloudflare Workers as static assets only, which costs nothing on the free plan:

```bash
pnpm --dir apps/site build
cd apps/site && pnpm dlx wrangler deploy
```

With Cloudflare's Git integration (Workers Builds), set the root directory to `apps/site`, the
build command to `pnpm run build` and the deploy command to `npx wrangler deploy`.
`public/_headers` sets the security and cache headers; `public/_redirects` sends the old content
pages to the home page.
