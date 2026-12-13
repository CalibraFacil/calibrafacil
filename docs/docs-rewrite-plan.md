# Documentation rewrite: plan and page tree

Work plan for rewriting the user documentation (`apps/docs`, published at
calibrafacil.com/docs) for today's product, in pt-BR and English. **Delete this file when the
rewrite merges.**

The foundation is in place: bilingual routing, the language switch, per-language search,
sitemap and 404, the final page tree as stubs, the sidebar order (`meta.json` /
`meta.en.json`) and redirects from every old URL. What is left is the content: 80 pages
in two languages, split below into nine owner groups whose files do not overlap.

## Who the docs are for

Two parts, one sidebar:

- **Guide for the lab** (everything above "Hospedar e desenvolver"): people who work in a
  calibration lab that runs Calibra Fácil, by role: technicians, operators, reviewers and
  signatories, quality managers, managers and owners. Also the lab's customers, for the
  portal pages.
- **Host and develop** (`auto-hospedagem/`, `desenvolvimento/`, plus `integracoes/api/mudancas`):
  people who install, run, upgrade and back up an instance, and people who change the code
  or translate it.

The product is open source and self-hosted. Every lab runs its own instance (or someone
runs it for them). There is no company behind it, no hosted service, no plans, no support desk.

## How the bilingual docs work

- Fumadocs i18n with the **dot** convention: `page.mdx` is pt-BR, `page.en.mdx` is
  English, and `meta.json` / `meta.en.json` are the same for a folder (`apps/docs/lib/i18n.ts`).
- pt-BR is the default language and has **no URL prefix** (`/docs/metodos/formulas`), so links
  made before the English pages existed keep working. English pages live under `/docs/en/...`
  with the **same slug** (`/docs/en/metodos/formulas`). Slugs are Portuguese in both languages.
- A static export cannot run middleware, so each language is its own route tree and root
  layout: `app/(pt-BR)/[[...slug]]` and `app/(en)/en/[[...slug]]`, both rendering
  `components/docs-page.tsx` inside `components/docs-root.tsx` (which sets `<html lang>`).
- The language switch (sidebar footer) opens the same slug in the other language
  (`components/docs-provider.tsx`, `localizedPath` in `lib/i18n.ts`).
- Each language has its own search index (`/docs/search-index.json`,
  `/docs/en/search-index.json`) and its own 404 (`out/404.html` from `app/global-not-found.tsx`,
  `out/en/404.html` from `app/(en)/en/404/page.tsx`). The sitemap lists both languages with
  hreflang alternates.
- The chrome strings (fumadocs' own and the docs' landmarks, search dialog, Aside labels,
  region names) are in `lib/translations.ts` and the components. MDX content never
  hard-codes chrome.
- A page with no `.en.mdx` would show its pt-BR text in the English tree (fumadocs falls back
  to the default language). Every page has both files, so this does not happen; keep it that way.

## Shared writing rules (every owner)

**Truth**

1. Describe only what the code does **today**. Read the source paths listed for your page
   before writing, and run the app (`pnpm dev`, demo lab, `admin@laboratorio.test`) when you
   can. Cite no feature that is not there, nothing "coming soon", no roadmap.
2. The old pt-BR text in a kept page was written for the hosted SaaS before the redesign. Treat it as
   a source of structure and domain explanation, not as fact. Check every claim against the code.
   Remove what no longer exists.
3. Use the app's **exact on-screen labels** in each language: pt-BR from the code (the
   `msg`/`t`/`<Trans>` strings, e.g. `apps/web/src/app/router/route-registry.ts`), English from
   the catalogs (`apps/web/src/locales/en.po`, `apps/portal/src/locales/en.po`,
   `packages/ui/src/locales/en.po`). Write a label in bold the way it appears: **Meu trabalho** /
   **My work**. Menu paths with an arrow: **Configurações → Liberação ao cliente** /
   **Settings → Release to customer**.
4. Where the UI cannot be translated (the PDF certificate and the e-mails are always pt-BR;
   API error messages are still pt-BR), say so on the English page, and quote the pt-BR text
   when the reader will see it.

**Voice**

5. pt-BR: plain and direct, as in the app. Second person (você) or imperative, short sentences,
   no marketing ("poderoso", "completo", "revolucionário"), no exclamation marks.
6. English: US English, sentence case in titles and headings, the same plain voice, and the
   terms of `docs/i18n-glossary.md` (Service order, Reference standard, Calibration request,
   Customer portal, Amendment, Ready to bill...). **Write the English page natively** from the
   facts. Do not translate the pt-BR page sentence by sentence. Same structure and scope, but natural English.
7. Both languages in the same change: a page is done when `page.mdx` and `page.en.mdx` are both
   written. Keep the two in step (same sections, same facts).
8. No SaaS wording: no plans or pricing, no "our servers" or "our team", no "contact support",
   no "we" for the project in the user guide. In self-hosting pages, "you" is the operator. The
   project is an open-source repository, and issues and discussions on GitHub are the way to reach it.
9. Name the role a step needs (owner, admin, technician, operator, member; signatory where
   signing is meant), as `plataforma/permissoes` defines them.

**Form**

10. Frontmatter: `title` and `description` in the page's language. The stub's are a starting
    point; refine them. The `title` is the sidebar label, so keep it short.
11. Links between pages are **relative file links**, resolved per language by fumadocs
    (`createRelativeLink`): `[Ordens de serviço](../operacao/ordens-de-servico.mdx)` in the
    pt-BR page and `[Service orders](../operacao/ordens-de-servico.mdx)` in the English one
    (the same path: it resolves to the page in the reader's language). Do not write absolute
    `/docs/...` or `/en/...` links in content. Anchors: `../x.mdx#heading-id`. Links to the
    repository (DEPLOYMENT.md, code) are full GitHub URLs on `main`.
12. Components available in MDX (`apps/docs/mdx-components.tsx`): `<Aside type="note|tip|caution|danger" title?>`
    (its label follows the page language), `<Steps>` (a numbered procedure: `### Step` headings inside),
    `<CardGrid>` + `<Card title href icon?>` (icons in `components/mdx/cards.tsx`),
    `<EngineVersion />` and `<EngineDossierLink>`, fumadocs' `<Callout>`, GFM tables, fenced code
    with a `title="..."`, KaTeX math (`$...$`, `$$...$$`). An ASCII diagram is a ` ```text `
    block titled `Diagrama: ...` / `Diagram: ...`. Nothing else: no new components without the
    docs owner.
13. No screenshots unless you capture them yourself from the current app (demo lab, light theme,
    1280 px wide, `.webp` next to the page), in both languages if the UI shows text. The two
    Conta Azul images are third-party screens: keep them if they still match.
14. MDX that builds: escape `<` and `{` in prose, close every tag, keep the `{/* TODO */}` line
    until the page is done and then delete it.
15. Your files only: the `.mdx` and `.en.mdx` pages of your group (and images you add next to
    them). The `meta.json` / `meta.en.json` files are final. If a page must be renamed, added or
    split, ask the docs owner; do not edit meta files or another group's pages.
16. Before you hand over: `pnpm --filter @calibra-facil/docs build` passes, `pnpm --dir apps/docs test`
    passes, and you clicked through your pages in both languages (`pnpm --dir apps/docs dev`,
    http://localhost:4321/docs and http://localhost:4321/docs/en). Prettier does not run on MDX
    in this repo: keep lines and tables tidy by hand (wrap prose around 90-100 columns, as the
    existing pages do).

## The page tree

Sidebar order, pt-BR / English title, owner, and whether the pt-BR file keeps old text
(**kept**: `git mv` of an old page, rewrite it) or is a **new** stub.

- `index` — Bem-vindo ao CalibraFácil / Welcome to CalibraFácil · **U1** · kept

**Comece aqui** / **Start here** (section separator)

- `primeiros-passos/` — Primeiros passos / Getting started
  - `primeiros-passos/visao-geral` — Visão geral / Overview · **U1** · kept
  - `primeiros-passos/acesso` — Entrar no sistema / Signing in · **U1** · kept
  - `primeiros-passos/meu-trabalho` — Meu trabalho / My work · **U1** · kept
  - `primeiros-passos/navegacao` — Navegação: módulos, filas e registros / Navigation: modules, queues and records · **U1** · new
  - `primeiros-passos/paleta-de-comandos` — Paleta de comandos e atalhos / Command palette and shortcuts · **U1** · new
  - `primeiros-passos/idioma-e-preferencias` — Idioma e preferências / Language and preferences · **U1** · new
- `conceitos/` — Conceitos / Concepts
  - `conceitos/glossario` — Glossário / Glossary · **U1** · kept
  - `conceitos/iso-17025` — Conformidade com a ISO/IEC 17025 / ISO/IEC 17025 compliance · **U6** · kept
  - `conceitos/calibracao-vs-ordem-de-servico` — Calibração e ordem de serviço / Calibrations and service orders · **U3** · kept
  - `conceitos/rastreabilidade` — Rastreabilidade metrológica / Metrological traceability · **U5** · kept
  - `conceitos/snapshots-e-imutabilidade` — Snapshots e imutabilidade / Snapshots and immutability · **U4** · kept

**Operação do laboratório** / **Lab operations** (section separator)

- `operacao/` — Operação / Operations
  - `operacao/entrada-e-triagem` — Entrada e triagem / Intake and triage · **U2** · new
  - `operacao/solicitacoes` — Solicitações de calibração / Calibration requests · **U2** · kept
  - `operacao/ordens-de-servico` — Ordens de serviço / Service orders · **U2** · kept
  - `operacao/visitas` — Visitas / On-site visits · **U2** · kept
- `calibracoes/` — Calibrações / Calibrations
  - `calibracoes/visao-geral` — Calibrações / Calibrations · **U3** · kept
  - `calibracoes/execucao` — Execução na bancada / Running a calibration · **U3** · kept
  - `calibracoes/revisao-e-aprovacao` — Revisão e aprovação / Review and approval · **U3** · kept
- `certificados/` — Certificados / Certificates
  - `certificados/visao-geral` — Certificados de calibração / Calibration certificates · **U4** · kept
  - `certificados/emissao` — Emissão do certificado / Issuing a certificate · **U4** · kept
  - `certificados/assinatura-digital` — Assinatura digital / Digital signature · **U4** · kept
  - `certificados/liberacao-e-envio` — Liberação e envio ao cliente / Release and delivery to the customer · **U4** · new
  - `certificados/retificacao` — Retificação / Amendment · **U4** · kept
  - `certificados/verificacao-publica` — Verificação pública / Public verification · **U4** · kept
  - `certificados/layout-e-numeracao` — Layout e numeração / Layout and numbering · **U4** · kept
- `cadastros/` — Cadastros / Records
  - `cadastros/clientes` — Clientes e grupos / Customers and groups · **U3** · kept
  - `cadastros/instrumentos` — Instrumentos / Instruments · **U3** · kept
  - `cadastros/servicos` — Serviços / Services · **U3** · kept
  - `cadastros/materiais` — Materiais / Materials · **U3** · new

**Laboratório e qualidade** / **Laboratory and quality** (section separator)

- `laboratorio/` — Laboratório / Laboratory
  - `laboratorio/padroes` — Padrões de referência / Reference standards · **U6** · kept
  - `laboratorio/condicoes-ambientais` — Condições ambientais / Environmental conditions · **U6** · kept
  - `laboratorio/pessoal-e-competencias` — Pessoal e competências / Personnel and competence · **U6** · kept
  - `laboratorio/escopo-acreditado` — Escopo acreditado (CMC) / Accredited scope (CMC) · **U6** · new
- `metodos/` — Métodos / Methods
  - `metodos/visao-geral` — Métodos de calibração / Calibration methods · **U5** · kept
  - `metodos/a-partir-de-modelo` — Criar a partir de modelo / Creating from a template · **U5** · kept
  - `metodos/campos-de-entrada` — Campos de entrada / Input fields · **U5** · kept
  - `metodos/formulas` — Fórmulas / Formulas · **U5** · kept
  - `metodos/criterios-de-aceitacao` — Critérios de aceitação e incerteza / Acceptance criteria and uncertainty · **U5** · kept
  - `metodos/ciclo-de-vida` — Ciclo de vida dos métodos / Method lifecycle · **U5** · kept
- `incerteza/` — Incerteza de medição / Measurement uncertainty
  - `incerteza/motor-matematico` — Cálculos de incerteza / Uncertainty calculations · **U5** · kept
  - `incerteza/validacao` — Validação e referências / Validation and references · **U5** · kept
- `qualidade/` — Qualidade / Quality
  - `qualidade/nao-conformidades` — Não conformidades / Nonconformities · **U6** · kept
  - `qualidade/capa` — Ações corretivas (CAPA) / Corrective actions (CAPA) · **U6** · kept
  - `qualidade/ensaios-de-proficiencia` — Ensaios de proficiência / Proficiency tests · **U6** · new
  - `qualidade/cartas-de-controle` — Cartas de controle (CEP) / Control charts (SPC) · **U6** · new

**Gestão** / **Management** (section separator)

- `financeiro/` — Financeiro / Finance
  - `financeiro/visao-geral` — Visão geral do financeiro / Finance overview · **U2** · new
  - `financeiro/pronto-para-faturar` — Pronto para faturar / Ready to bill · **U2** · new
  - `financeiro/cobrancas-e-recebiveis` — Cobranças e recebíveis / Billing documents and receivables · **U2** · new
  - `financeiro/contratos` — Contratos comerciais / Commercial contracts · **U2** · new
- `portal-do-cliente/` — Portal do cliente / Customer portal
  - `portal-do-cliente/visao-geral` — O portal visto pelo cliente / The portal as customers see it · **U7** · kept
  - `portal-do-cliente/configuracao` — Configurar o portal e dar acesso / Setting up the portal and giving access · **U7** · new
- `plataforma/` — Administração / Administration
  - `plataforma/organizacao-e-membros` — Organização e membros / Organization and members · **U7** · new
  - `plataforma/permissoes` — Papéis e permissões / Roles and permissions · **U7** · kept
  - `plataforma/unidades` — Unidades e governança / Units and governance · **U7** · kept
  - `plataforma/notificacoes` — Notificações / Notifications · **U1** · kept
  - `plataforma/relatorios` — Relatórios / Reports · **U7** · new
  - `plataforma/aplicativo-desktop` — Aplicativo desktop e modo offline / Desktop app and offline mode · **U3** · kept
- `integracoes/` — Integrações / Integrations
  - `integracoes/api/` — API pública / Public API
    - `integracoes/api/conceitos` — Conceitos da API / API concepts · **U7** · kept
    - `integracoes/api/autenticacao` — Autenticação da API / API authentication · **U7** · kept
    - `integracoes/api/webhooks` — Webhooks / Webhooks · **U7** · kept
    - `integracoes/api/mudancas` — Mudanças da API / API changelog · **D2** · kept
  - `integracoes/conta-azul` — Conta Azul / Conta Azul · **U2** · kept
  - `integracoes/conectores-erp` — Conector HTTP genérico / Generic HTTP connector · **U2** · kept

**Hospedar e desenvolver** / **Host and develop** (section separator)

- `auto-hospedagem/` — Hospedagem própria / Self-hosting
  - `auto-hospedagem/inicio-rapido` — Início rápido com Docker / Quick start with Docker · **D1** · new
  - `auto-hospedagem/implantacao` — Implantação sem Docker Compose / Deploying without Docker Compose · **D1** · new
  - `auto-hospedagem/configuracao` — Referência de configuração / Configuration reference · **D1** · new
  - `auto-hospedagem/banco-de-dados` — Banco de dados e papéis / Database and roles · **D1** · new
  - `auto-hospedagem/atualizacoes` — Atualizações e migrações / Upgrades and migrations · **D1** · new
  - `auto-hospedagem/backups` — Backups e restauração / Backups and restore · **D1** · new
  - `auto-hospedagem/monitoramento` — Logs, saúde e métricas / Logs, health and metrics · **D1** · new
  - `auto-hospedagem/seguranca` — Modelo de segurança / Security model · **D1** · new
- `desenvolvimento/` — Desenvolvimento / Development
  - `desenvolvimento/ambiente-local` — Ambiente de desenvolvimento / Development environment · **D2** · new
  - `desenvolvimento/arquitetura` — Arquitetura / Architecture · **D2** · new
  - `desenvolvimento/contrato-api-cliente` — Contrato entre API e clientes / The API/client contract · **D2** · new
  - `desenvolvimento/maquinas-de-estado` — Máquinas de estado / State machines · **D2** · new
  - `desenvolvimento/isolamento-por-laboratorio` — Isolamento por laboratório (RLS) / Per-laboratory isolation (RLS) · **D2** · new
  - `desenvolvimento/motor-matematico` — Motor matemático: versões e dossiês / Math engine: versions and dossiers · **D2** · new
  - `desenvolvimento/contribuindo` — Como contribuir / Contributing · **D2** · new
  - `desenvolvimento/traduzindo` — Tradução / Translating · **D2** · new

## Owner groups

Each group owns the `.mdx` and `.en.mdx` files of its pages, and nothing else. The groups are
balanced by page count (8 to 10) and by weight: kept pages need a check and a rewrite, new pages
need writing from the code.

| Group | Area                                                             |  Pages | Kept / new |
| :---- | :--------------------------------------------------------------- | -----: | :--------- |
| U1    | Getting started, navigation and preferences                      |      9 | 6 / 3      |
| U2    | Operations: intake, requests, service orders, visits and billing |     10 | 5 / 5      |
| U3    | Calibrations and records                                         |      9 | 8 / 1      |
| U4    | Certificates                                                     |      8 | 7 / 1      |
| U5    | Methods, uncertainty and traceability                            |      9 | 9 / 0      |
| U6    | Laboratory and quality                                           |      9 | 6 / 3      |
| U7    | Administration, customer portal and API                          |      9 | 6 / 3      |
| D1    | Self-hosting                                                     |      8 | 0 / 8      |
| D2    | Development, contributing and translating                        |      9 | 1 / 8      |
|       | **Total**                                                        | **80** |            |

Cross-group links are expected (a calibration page links to the certificate pages). Link to
the other page (rule 11), do not repeat its content. If two groups disagree about where a topic
lives, the page whose scope below names it wins.

## U1 — Getting started, navigation and preferences

### `index`

- **Title:** Bem-vindo ao CalibraFácil / Welcome to CalibraFácil
- **Files:** `apps/docs/content/docs/index.mdx`, `apps/docs/content/docs/index.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** The landing page of each language. Keep the `## Escolha seu caminho` / `## Choose your path` heading and its first `<CardGrid>` of four `<Card title href [keywords]>` cards: lib/landing-cards.ts parses them into the search index and lib/landing-cards.test.ts checks them (pt-BR titles, hrefs, the hosting card's keywords). Below it, a short tour of what the system does today, linking into each section of the guide. No SaaS wording.
- **Read:** `apps/docs/lib/landing-cards.ts`; `apps/docs/lib/landing-cards.test.ts`; `apps/web/src/app/router/route-registry.ts`; `README.md`

### `primeiros-passos/visao-geral`

- **Title:** Visão geral / Overview
- **Files:** `apps/docs/content/docs/primeiros-passos/visao-geral.mdx`, `apps/docs/content/docs/primeiros-passos/visao-geral.en.mdx`
- **Starting point:** the old pt-BR text of `visao-geral` (moved here; `/docs/visao-geral` redirects)
- **Scope:** For lab staff meeting the system: what it covers (the flow from request to certificate), the three apps (lab app, customer portal, desktop app), the seven modules of the rail plus Configurações and who sees each (audience per role), and the one-line idea of each module with a link to its section. It replaces the old module catalogue, which described a hosted SaaS.
- **Read:** `apps/web/src/app/router/route-registry.ts` (dashboardNavModules, dashboardNavViews); `README.md` (Features); `apps/web/src/app/shell/module-rail.tsx`; `apps/portal/src/routes`; `apps/desktop`

### `primeiros-passos/acesso`

- **Title:** Entrar no sistema / Signing in
- **Files:** `apps/docs/content/docs/primeiros-passos/acesso.mdx`, `apps/docs/content/docs/primeiros-passos/acesso.en.mdx`
- **Starting point:** the old pt-BR text of `primeiros-passos/acesso-e-sso` (moved here; `/docs/primeiros-passos/acesso-e-sso` redirects)
- **Scope:** For every lab user: the sign-in page and the methods it offers today (check which: magic link, passkeys, password, SSO, by reading the code, not the old page), accepting an invitation, the first organization (onboarding), passkey setup (Configurações → Passkeys), session expiry, signing out. Organization-wide authentication settings (Configurações → Autenticação, Segurança) are described here only as far as a user meets them; API keys move to integracoes/api/autenticacao.
- **Read:** `apps/web/src/features/auth`; `apps/web/src/features/passkeys`; `apps/web/src/features/onboarding`; `apps/web/src/features/settings/authentication-page.tsx`; `apps/web/src/features/settings/security-page.tsx`; `apps/web/src/app/session-expiry.ts`; `packages/auth/src/auth.ts`; `packages/auth/src/auth-client.ts`

### `primeiros-passos/meu-trabalho`

- **Title:** Meu trabalho / My work
- **Files:** `apps/docs/content/docs/primeiros-passos/meu-trabalho.mdx`, `apps/docs/content/docs/primeiros-passos/meu-trabalho.en.mdx`
- **Starting point:** the old pt-BR text of `primeiros-passos/painel` (moved here; `/docs/primeiros-passos/painel` redirects)
- **Scope:** For every role: the Meu trabalho home (/dashboard) and its lens per role, the counts and lists it shows, the queues of the Meu trabalho module (Decisões, Calibrações em revisão, Falhas de emissão, Devolvidas, Em execução, Rascunhos, Avaliações de OS, Solicitações para triar, OS abertas, Aguardando cliente, Prontas para retirada...) with who sees which, and how a count always equals the rows the queue opens. The Decisões page (the approver's queue) is described here briefly and in detail in calibracoes/revisao-e-aprovacao.
- **Read:** `apps/web/src/features/dashboard/page.tsx`; `apps/web/src/features/dashboard/home-model.ts`; `apps/web/src/features/dashboard/home-lens.ts`; `apps/web/src/features/dashboard/home-lists.ts`; `apps/web/src/features/review/review-page.tsx`; `apps/web/src/app/router/route-registry.ts` (dashboardNavViews, module 'work'); `apps/web/src/app/shell/nav-counts.ts`

### `primeiros-passos/navegacao`

- **Title:** Navegação: módulos, filas e registros / Navigation: modules, queues and records
- **Files:** `apps/docs/content/docs/primeiros-passos/navegacao.mdx`, `apps/docs/content/docs/primeiros-passos/navegacao.en.mdx`
- **Starting point:** new page
- **Scope:** For every user: the module rail (seven modules plus Configurações at its foot), the views panel of each module (queues with live counts by urgency, registers), Recentes (record memory), the list pages (filters in the URL, peek panel), the record pages with one focus per state and the stage tabs that carry the workflow progress (captions, locked future tabs), the create menu, the unit switcher, and the offline views on the desktop. Generic: each domain page describes its own records.
- **Read:** `apps/web/src/app/shell/module-rail.tsx`; `apps/web/src/app/shell/views-panel.tsx`; `apps/web/src/app/shell/record-memory.ts`; `apps/web/src/app/shell/create-menu.tsx`; `apps/web/src/app/shell/unit-switcher.tsx`; `apps/web/src/app/router/route-registry.ts`; `apps/web/src/features/jobs/detail-page.tsx` (an example of stage tabs); `apps/web/src/features/service-orders/record-model.ts`

### `primeiros-passos/paleta-de-comandos`

- **Title:** Paleta de comandos e atalhos / Command palette and shortcuts
- **Files:** `apps/docs/content/docs/primeiros-passos/paleta-de-comandos.mdx`, `apps/docs/content/docs/primeiros-passos/paleta-de-comandos.en.mdx`
- **Starting point:** new page
- **Scope:** For every user: opening the command palette (Ctrl/Cmd+K), what it finds (records, pages, actions, recents), the result actions page, the full search page (/dashboard/search), the shortcuts sheet and every shortcut it lists, the G chord of each module (G M, G O, G C, G L, G Q, G F, G R, G S, from dashboardNavModules.chord) and history shortcuts. Copy the key names exactly as the shortcuts sheet shows them in each language.
- **Read:** `apps/web/src/features/command-palette`; `apps/web/src/features/search`; `apps/web/src/app/shell/shortcuts.ts`; `apps/web/src/app/shell/shortcuts-sheet.tsx`; `apps/web/src/runtime/history-shortcuts.ts`; `apps/web/src/app/router/route-registry.ts` (chord)

### `primeiros-passos/idioma-e-preferencias`

- **Title:** Idioma e preferências / Language and preferences
- **Files:** `apps/docs/content/docs/primeiros-passos/idioma-e-preferencias.mdx`, `apps/docs/content/docs/primeiros-passos/idioma-e-preferencias.en.mdx`
- **Starting point:** new page
- **Scope:** For every user: choosing the language (account menu → Idioma, and the switch on the sign-in page; the choice is stored in the browser and the page reloads), what is and is not translated (the PDF certificate and the e-mails stay in pt-BR; numbers and dates follow the language), the customer portal's own language switch, Configurações → Perfil and Aparência. State the languages the code offers today (packages/i18n/src/locales.ts), not planned ones.
- **Read:** `docs/architecture/i18n.md`; `packages/i18n/src/locales.ts`; `apps/web/src/app/shell/account-menu.tsx`; `apps/web/src/features/auth/components/sign-in-language-switch.tsx`; `apps/portal/src/features/auth/language-select.tsx`; `apps/web/src/features/settings/profile-page.tsx`; `apps/web/src/features/settings/appearance-page.tsx`

### `conceitos/glossario`

- **Title:** Glossário / Glossary
- **Files:** `apps/docs/content/docs/conceitos/glossario.mdx`, `apps/docs/content/docs/conceitos/glossario.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For everyone: the domain vocabulary (VIM, GUM, ISO/IEC 17025) and the system's own words (OS, calibração avulsa, snapshot, signatário...). The pt-BR page lists each term with its English equivalent; the English page lists each with the pt-BR label a reader will meet on Brazilian documents. docs/i18n-glossary.md is the source for the pairs.
- **Read:** `docs/i18n-glossary.md`; `packages/shared/src` (domain vocabularies); `apps/web/src/locales/en.po`

### `plataforma/notificacoes`

- **Title:** Notificações / Notifications
- **Files:** `apps/docs/content/docs/plataforma/notificacoes.mdx`, `apps/docs/content/docs/plataforma/notificacoes.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For every user: the notification centre, which events notify whom, the per-user preferences (Configurações → Notificações), e-mail delivery (sent by the lab's own server: no vendor wording), desktop native notifications and the unread badge. Lab-wide sending setup (e-mail domain) belongs to plataforma/organizacao-e-membros and auto-hospedagem/configuracao.
- **Read:** `apps/web/src/features/notifications`; `apps/web/src/features/settings/notifications-page.tsx`; `packages/notifications/src`; `apps/api/src/domains/notifications`; `apps/desktop/src/main/native-notifications.ts`

## U2 — Operations: intake, requests, service orders, visits and billing

### `operacao/entrada-e-triagem`

- **Title:** Entrada e triagem / Intake and triage
- **Files:** `apps/docs/content/docs/operacao/entrada-e-triagem.mdx`, `apps/docs/content/docs/operacao/entrada-e-triagem.en.mdx`
- **Starting point:** new page
- **Scope:** For operators and managers: the Entrada page (/dashboard/intake), its lanes (triage...), receiving an instrument at the counter, creating a service order or a minimal instrument stub from intake (also offline on the desktop), and how triage hands work on. Link to solicitacoes and ordens-de-servico for the records themselves.
- **Read:** `apps/web/src/features/intake/intake-page.tsx`; `apps/web/src/features/intake/model.ts`; `apps/web/src/features/intake/forms.ts`; `apps/web/src/app/router/route-registry.ts` (op-triage); `packages/client-runtime/src/data-policy.ts` (intake offline)

### `operacao/solicitacoes`

- **Title:** Solicitações de calibração / Calibration requests
- **Files:** `apps/docs/content/docs/operacao/solicitacoes.mdx`, `apps/docs/content/docs/operacao/solicitacoes.en.mdx`
- **Starting point:** the old pt-BR text of `operacao-comercial/solicitacoes` (moved here; `/docs/operacao-comercial/solicitacoes` redirects)
- **Scope:** For operators: where requests come from (customer portal, lab), the request list and record page, statuses as the calibration-request machine defines them, converting a request to a service order, rejecting, and what the customer sees in the portal at each step (link to portal-do-cliente/visao-geral).
- **Read:** `apps/web/src/features/requests`; `packages/schemas/src/machines/calibration-request.ts`; `apps/portal/src/features/requests`; `apps/api/src/domains/service-orders`

### `operacao/ordens-de-servico`

- **Title:** Ordens de serviço / Service orders
- **Files:** `apps/docs/content/docs/operacao/ordens-de-servico.mdx`, `apps/docs/content/docs/operacao/ordens-de-servico.en.mdx`
- **Starting point:** the old pt-BR text of `operacao-comercial/ordens-de-servico` (moved here; `/docs/operacao-comercial/ordens-de-servico` redirects)
- **Scope:** For operators and technicians: creating an OS (Nova OS), the OS record page and its stage tabs, the service-order and quote machines (awaiting_tech_evaluation, awaiting_quote_approval, ready_for_pickup...), the technical evaluation, the quote and the customer's approval (portal or lab), the calibrations it spawns, pickup/delivery and the service-order PDF. Billing of the order is described in financeiro/pronto-para-faturar (link).
- **Read:** `apps/web/src/features/service-orders`; `packages/schemas/src/machines/service-order.ts`; `packages/schemas/src/machines/service-order-quote.ts`; `packages/documents/src/ServiceOrderHtml.tsx`; `apps/api/src/domains/service-orders`

### `operacao/visitas`

- **Title:** Visitas / On-site visits
- **Files:** `apps/docs/content/docs/operacao/visitas.mdx`, `apps/docs/content/docs/operacao/visitas.en.mdx`
- **Starting point:** the old pt-BR text of `operacao-comercial/visitas` (moved here; `/docs/operacao-comercial/visitas` redirects)
- **Scope:** For operators and technicians: the visit list and record, the visit machine, scheduling and assigning, the calendar, the standards and jobs attached, field capture (desktop offline when relevant) and closing a visit; what the customer sees in the portal's visits and calendar pages.
- **Read:** `apps/web/src/features/visits`; `packages/schemas/src/machines/visits.ts`; `apps/api/src/domains/visits`; `apps/portal/src/features/visits`; `apps/portal/src/features/calendar`

### `financeiro/visao-geral`

- **Title:** Visão geral do financeiro / Finance overview
- **Files:** `apps/docs/content/docs/financeiro/visao-geral.mdx`, `apps/docs/content/docs/financeiro/visao-geral.en.mdx`
- **Starting point:** new page
- **Scope:** For managers: how the Finance module is enabled (requiredModule 'finance') and who sees it, the Painel financeiro, the analytics hub (Análises: cash forecast, margin dashboards, operations to cash, revenue leakage) and what each number means, and how finance follows the service order (billing by service order). Name only the views that exist in the route registry.
- **Read:** `apps/web/src/features/finance/overview-page.tsx`; `apps/web/src/features/finance/analytics-hub-page.tsx`; `apps/web/src/features/finance/cash-forecast-page.tsx`; `apps/web/src/features/finance/margin-dashboards-page.tsx`; `apps/web/src/features/finance/operations-to-cash-page.tsx`; `apps/web/src/features/finance/revenue-leakage-page.tsx`; `docs/architecture/finance-revamp.md`; `apps/web/src/app/router/route-registry.ts` (module 'finance')

### `financeiro/pronto-para-faturar`

- **Title:** Pronto para faturar / Ready to bill
- **Files:** `apps/docs/content/docs/financeiro/pronto-para-faturar.mdx`, `apps/docs/content/docs/financeiro/pronto-para-faturar.en.mdx`
- **Starting point:** new page
- **Scope:** For managers and billing staff: the Pronto para faturar page, the billing-readiness rules (what makes an order ready, what blocks it), billing lines, bulk actions and their outcome, the billing machine, outsourced costs, and how it hands over to cobrancas-e-recebiveis and to the ERP (integracoes/conta-azul).
- **Read:** `apps/web/src/features/finance/billing-readiness`; `apps/web/src/features/finance/billing-lines.tsx`; `apps/web/src/features/finance/bulk-outcome.ts`; `apps/api/src/domains/finance/billing-readiness.ts`; `apps/api/src/domains/finance/order-billing-preview.ts`; `packages/schemas/src/machines/billing.ts`; `docs/architecture/finance-revamp-specs.md`

### `financeiro/cobrancas-e-recebiveis`

- **Title:** Cobranças e recebíveis / Billing documents and receivables
- **Files:** `apps/docs/content/docs/financeiro/cobrancas-e-recebiveis.mdx`, `apps/docs/content/docs/financeiro/cobrancas-e-recebiveis.en.mdx`
- **Starting point:** new page
- **Scope:** For billing staff: creating a charge (Nova cobrança), the financial document page and its timeline, installments and payment methods, receivables and receipts, and certificate release tied to payment (link to certificados/liberacao-e-envio for the release rule itself).
- **Read:** `apps/web/src/features/finance/new-document-page.tsx`; `apps/web/src/features/finance/document-detail-page.tsx`; `apps/web/src/features/finance/document-timeline.tsx`; `apps/web/src/features/finance/installments-block.tsx`; `apps/web/src/features/finance/receivables`; `apps/web/src/features/finance/payment-methods.ts`; `apps/api/src/domains/finance/financial-timeline.ts`

### `financeiro/contratos`

- **Title:** Contratos comerciais / Commercial contracts
- **Files:** `apps/docs/content/docs/financeiro/contratos.mdx`, `apps/docs/content/docs/financeiro/contratos.en.mdx`
- **Starting point:** new page
- **Scope:** For managers: the contract list and record, creating a contract, the service terms editor, how agreed terms feed quotes and billing, recurring revenue.
- **Read:** `apps/web/src/features/finance/contracts-list-page.tsx`; `apps/web/src/features/finance/contract-detail-page.tsx`; `apps/web/src/features/finance/new-contract-page.tsx`; `apps/web/src/features/finance/service-terms-editor.tsx`; `apps/api/src/domains/finance/agreement-terms.ts`; `apps/api/src/domains/finance/recurring-revenue.ts`

### `integracoes/conta-azul`

- **Title:** Conta Azul / Conta Azul
- **Files:** `apps/docs/content/docs/integracoes/conta-azul.mdx`, `apps/docs/content/docs/integracoes/conta-azul.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For managers who use Conta Azul: registering the lab's own Conta Azul app (the two screenshots in this folder), connecting by OAuth in Configurações → Integrações, what is synced in each direction and on which schedule, the drift queue (Divergências de integração), and what the server operator must configure (link to auto-hospedagem/configuracao). Keep or retake the .webp screenshots only if they still match.
- **Read:** `apps/web/src/features/settings/integrations`; `apps/api/src/domains/finance/integrations` (conta-azul-\*.ts); `apps/web/src/features/finance/erp-page.tsx`; `DEPLOYMENT.md` (Conta Azul)

### `integracoes/conectores-erp`

- **Title:** Conector HTTP genérico / Generic HTTP connector
- **Files:** `apps/docs/content/docs/integracoes/conectores-erp.mdx`, `apps/docs/content/docs/integracoes/conectores-erp.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For managers and integrators: the generic connector in Configurações → Integrações, its targets and their order (customers, then service orders, then financial documents), connection setup, field mapping, runs and their summary, drift, and the outbound-request rules the server applies (link to auto-hospedagem/seguranca).
- **Read:** `apps/web/src/features/settings/integrations/generic-connector.tsx`; `apps/web/src/features/settings/integrations/target-list.tsx`; `apps/api/src/domains/finance/integrations` (generic-remote.ts, mapping.ts, sync-run.ts, payload-targets.ts); `DEPLOYMENT.md` (Outbound requests to customer-configured URLs)

## U3 — Calibrations and records

### `calibracoes/visao-geral`

- **Title:** Calibrações / Calibrations
- **Files:** `apps/docs/content/docs/calibracoes/visao-geral.mdx`, `apps/docs/content/docs/calibracoes/visao-geral.en.mdx`
- **Starting point:** the old pt-BR text of `calibracao/ordens-de-calibracao/visao-geral` (moved here; `/docs/calibracao/ordens-de-calibracao/visao-geral` redirects)
- **Scope:** For technicians and managers: the Calibrações list and its views (pipeline/board, em execução, em revisão, atrasadas...), creating one (Nova calibração, standalone or from an OS), the job status machine (DRAFT, IN_PROGRESS, REVIEW, GENERATING_PDF, RENDER_FAILED, REJECTED...) in on-screen words, the calibration record page with one focus per state and its stage tabs, assignment and due dates.
- **Read:** `apps/web/src/features/jobs/list-page.tsx`; `apps/web/src/features/jobs/board`; `apps/web/src/features/jobs/new-page.tsx`; `apps/web/src/features/jobs/detail-page.tsx`; `apps/web/src/features/jobs/detail-model`; `apps/web/src/features/jobs/allowed-actions.ts`; `apps/web/src/features/jobs/due-signal.ts`; `packages/schemas/src` (job status machine: grep IN_FLIGHT_JOB_STATUSES); `docs/architecture/state-machines.md`

### `calibracoes/execucao`

- **Title:** Execução na bancada / Running a calibration
- **Files:** `apps/docs/content/docs/calibracoes/execucao.mdx`, `apps/docs/content/docs/calibracoes/execucao.en.mdx`
- **Starting point:** the old pt-BR text of `calibracao/ordens-de-calibracao/execucao` (moved here; `/docs/calibracao/ordens-de-calibracao/execucao` redirects)
- **Scope:** For technicians: the Executar page, entering readings (and pasting them), the standards chosen and their warnings (expired, out of tolerance), environmental limits, as-found vs as-left, the unsaved-changes guard and the execution draft, sending to review, and running a job offline on the desktop (link to plataforma/aplicativo-desktop).
- **Read:** `apps/web/src/features/jobs/execute-page.tsx`; `apps/web/src/features/jobs/execution`; `apps/web/src/features/jobs/bench`; `apps/web/src/features/jobs/execution-draft.ts`; `apps/web/src/features/jobs/standard-warnings.ts`; `apps/local-server/src/execution.ts`; `packages/method-definition/src`

### `calibracoes/revisao-e-aprovacao`

- **Title:** Revisão e aprovação / Review and approval
- **Files:** `apps/docs/content/docs/calibracoes/revisao-e-aprovacao.mdx`, `apps/docs/content/docs/calibracoes/revisao-e-aprovacao.en.mdx`
- **Starting point:** the old pt-BR text of `calibracao/ordens-de-calibracao/aprovacao-e-certificado` (moved here; `/docs/calibracao/ordens-de-calibracao/aprovacao-e-certificado` redirects)
- **Scope:** For reviewers and signatories: the Decisões queue, the review of a calibration (results, uncertainty, conformity statement), returning it (Devolvida) with a reason, approving (which starts certificate generation; link to certificados/emissao), separation of duties as the code enforces it (who may not approve their own work), and render failures (Falhas de emissão).
- **Read:** `apps/web/src/features/review`; `apps/web/src/features/jobs/approval-model.ts`; `apps/web/src/features/jobs/approve-command.ts`; `apps/web/src/features/jobs/job-detail-guards.ts`; `packages/schemas/src/machines`; `docs/operations/certificates-stuck-in-generation.md`

### `cadastros/clientes`

- **Title:** Clientes e grupos / Customers and groups
- **Files:** `apps/docs/content/docs/cadastros/clientes.mdx`, `apps/docs/content/docs/cadastros/clientes.en.mdx`
- **Starting point:** the old pt-BR text of `operacao-comercial/clientes` (moved here; `/docs/operacao-comercial/clientes` redirects)
- **Scope:** For operators and managers: the customer list and record page with its tabs (Visão geral, Dados, Usuários, Instrumentos, Calibrações, Conformidade, Pedidos, Certificados), creating a customer, customer groups (Grupos: Visão geral, Unidades, Gestor), and inviting portal users from the Usuários tab (the portal itself: portal-do-cliente).
- **Read:** `apps/web/src/features/customers`; `apps/web/src/features/customer-groups`; `apps/web/src/app/router/route-registry.ts` (/dashboard/clients...); `apps/api/src/domains/customers`

### `cadastros/instrumentos`

- **Title:** Instrumentos / Instruments
- **Files:** `apps/docs/content/docs/cadastros/instrumentos.mdx`, `apps/docs/content/docs/cadastros/instrumentos.en.mdx`
- **Starting point:** the old pt-BR text of `calibracao/ativos` (moved here; `/docs/calibracao/ativos` redirects)
- **Scope:** For operators and technicians: the instrument list and record, creating and editing, instrument type and family, calibration history, calibration intervals (interval analysis), out-of-tolerance flags, and printing thermal labels for an instrument (ZPL/TSPL).
- **Read:** `apps/web/src/features/assets`; `apps/web/src/features/entity-labels`; `apps/web/src/features/printing`; `packages/interval-analysis/src`; `packages/label-rendering/src`; `docs/architecture/thermal-label-printing.md`; `packages/schemas/src/machines/inventory.ts`

### `cadastros/servicos`

- **Title:** Serviços / Services
- **Files:** `apps/docs/content/docs/cadastros/servicos.mdx`, `apps/docs/content/docs/cadastros/servicos.en.mdx`
- **Starting point:** the old pt-BR text of `operacao-comercial/servicos` (moved here; `/docs/operacao-comercial/servicos` redirects)
- **Scope:** For managers: the service list and record, creating and editing a service, linking methods and prices, and how services appear in quotes, service orders and billing.
- **Read:** `apps/web/src/features/services`; `apps/api/src/domains/catalog`

### `cadastros/materiais`

- **Title:** Materiais / Materials
- **Files:** `apps/docs/content/docs/cadastros/materiais.mdx`, `apps/docs/content/docs/cadastros/materiais.en.mdx`
- **Starting point:** new page
- **Scope:** For technicians and managers: the Materiais register (list, new, edit), what a material records (lot, expiry, certificate...) as the form shows it today, and where materials are used.
- **Read:** `apps/web/src/features/materials`; `apps/api/src/domains/catalog`; `packages/schemas/src/machines/inventory.ts`

### `conceitos/calibracao-vs-ordem-de-servico`

- **Title:** Calibração e ordem de serviço / Calibrations and service orders
- **Files:** `apps/docs/content/docs/conceitos/calibracao-vs-ordem-de-servico.mdx`, `apps/docs/content/docs/conceitos/calibracao-vs-ordem-de-servico.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For everyone: the two records, their separate state machines, standalone calibrations (calibração avulsa), how an OS spawns calibrations and how their states roll up into the OS (ready for pickup, billing).
- **Read:** `packages/schemas/src/machines/service-order.ts`; `packages/schemas/src/machines/derived.ts`; `apps/web/src/features/service-orders/detail-model.tsx`; `apps/web/src/features/jobs/new-page.tsx`

### `plataforma/aplicativo-desktop`

- **Title:** Aplicativo desktop e modo offline / Desktop app and offline mode
- **Files:** `apps/docs/content/docs/plataforma/aplicativo-desktop.mdx`, `apps/docs/content/docs/plataforma/aplicativo-desktop.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For technicians and operators: installing and signing in, what works offline (field capture of an assigned job from a read-only pack, intake, reference reads; data-policy registry), what does not, sync status, sync conflicts (Conflitos de sincronização) and dead events, updates. Install packages and update channels for operators are in auto-hospedagem/implantacao.
- **Read:** `packages/client-runtime/src/data-policy.ts`; `apps/web/src/runtime/desktop-offline-routes.ts`; `apps/web/src/runtime/sync-status.tsx`; `apps/web/src/runtime`; `apps/web/src/features/sync/conflicts-page.tsx`; `apps/desktop/src/main`; `apps/local-server/src/sync.ts`; `docs/desktop-auto-update.md`

## U4 — Certificates

### `certificados/visao-geral`

- **Title:** Certificados de calibração / Calibration certificates
- **Files:** `apps/docs/content/docs/certificados/visao-geral.mdx`, `apps/docs/content/docs/certificados/visao-geral.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For everyone who handles certificates: the certificate list and record page, what a certificate contains (certificate-data), its lifecycle from approval to issued, released, amended, and the language rule (the PDF is pt-BR whatever the UI language).
- **Read:** `apps/web/src/features/certificates/register-page.tsx`; `apps/web/src/features/certificates/record-page.tsx`; `packages/certificate-data/src`; `packages/documents/src/certificate`; `docs/architecture/certificate-input.md`

### `certificados/emissao`

- **Title:** Emissão do certificado / Issuing a certificate
- **Files:** `apps/docs/content/docs/certificados/emissao.mdx`, `apps/docs/content/docs/certificados/emissao.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For signatories and managers: what happens after approval (background PDF generation through Gotenberg, numbering, signing), the GENERATING_PDF and RENDER_FAILED states, retrying, issuing without a signature when the lab allows it, and the frozen content of an issued certificate.
- **Read:** `packages/jobs-core/src` (certificate PDF handler); `packages/certificate-data/src/frozen-content.ts`; `apps/web/src/features/settings/unsigned-issuance-form.ts`; `docs/operations/certificates-stuck-in-generation.md`

### `certificados/assinatura-digital`

- **Title:** Assinatura digital / Digital signature
- **Files:** `apps/docs/content/docs/certificados/assinatura-digital.mdx`, `apps/docs/content/docs/certificados/assinatura-digital.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For signatories and managers: Configurações → Assinatura digital and Certificados ICP, uploading an A1 certificate, who may sign, PAdES and the RFC 3161 time-stamp, chain and revocation checks, and how a reader validates the signature. Key custody on the server is for operators (link to auto-hospedagem/seguranca).
- **Read:** `packages/signing/src`; `apps/web/src/features/settings/signature-page.tsx`; `apps/web/src/features/settings/certificates-page.tsx`; `apps/web/src/features/settings/signing-policy-summary.ts`; `DEPLOYMENT.md` (Certificate time-stamping, Signing certificate custody)

### `certificados/liberacao-e-envio`

- **Title:** Liberação e envio ao cliente / Release and delivery to the customer
- **Files:** `apps/docs/content/docs/certificados/liberacao-e-envio.mdx`, `apps/docs/content/docs/certificados/liberacao-e-envio.en.mdx`
- **Starting point:** new page
- **Scope:** For managers: Configurações → Liberação ao cliente and Envio automático, the release rules as the code applies them, the portal showing released certificates, the e-mail with the certificate, and the audit of what was sent.
- **Read:** `apps/web/src/features/settings/certificate-release-page.tsx`; `apps/web/src/features/settings/automatic-send-page.tsx`; `apps/web/src/features/finance/certificate-release.tsx`; `apps/api/src/domains/finance/certificate-release.ts`; `apps/api/src/domains/finance/automatic-send.ts`; `apps/api/src/domains/finance/certificate-issued-send.ts`

### `certificados/retificacao`

- **Title:** Retificação / Amendment
- **Files:** `apps/docs/content/docs/certificados/retificacao.mdx`, `apps/docs/content/docs/certificados/retificacao.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For signatories: when an amendment is needed, how to start one, what changes and what is kept, the numbering of the revision, what the customer and the public verification page show for the replaced certificate.
- **Read:** `apps/web/src/features/certificates/record-page.tsx`; `apps/api/src/domains/jobs` (amendment); `packages/certificate-data/src`

### `certificados/verificacao-publica`

- **Title:** Verificação pública / Public verification
- **Files:** `apps/docs/content/docs/certificados/verificacao-publica.mdx`, `apps/docs/content/docs/certificados/verificacao-publica.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For labs and their customers: the QR code and /v/:token link on the PDF, the portal page that answers, what it shows for valid, amended and revoked certificates, and what it never shows.
- **Read:** `apps/portal/src/routes/v`; `apps/portal/src/features/verification`; `apps/api/src/domains/verify`

### `certificados/layout-e-numeracao`

- **Title:** Layout e numeração / Layout and numbering
- **Files:** `apps/docs/content/docs/certificados/layout-e-numeracao.mdx`, `apps/docs/content/docs/certificados/layout-e-numeracao.en.mdx`
- **Starting point:** the old pt-BR text of `certificados/templates` (moved here; `/docs/certificados/templates` redirects)
- **Scope:** For managers: Configurações → Numeração de certificados, the branding and the accreditation seal on the certificate, what the template shows and what it cannot change, the PDF layout as packages/documents renders it.
- **Read:** `apps/web/src/features/settings/certificate-numbering-page.tsx`; `apps/web/src/features/settings/accreditation-seal-preview.tsx`; `packages/accreditation-seal/src`; `packages/documents/src/certificate`

### `conceitos/snapshots-e-imutabilidade`

- **Title:** Snapshots e imutabilidade / Snapshots and immutability
- **Files:** `apps/docs/content/docs/conceitos/snapshots-e-imutabilidade.mdx`, `apps/docs/content/docs/conceitos/snapshots-e-imutabilidade.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For quality managers and auditors: the snapshot taken at issue (method version, standards, results), evidence immutability, records retention, and how this supports ISO/IEC 17025 record requirements.
- **Read:** `packages/certificate-data/src/frozen-content.ts`; `docs/operations/evidence-immutability.md`; `docs/architecture/records-retention.md`; `docs/operations/records-purge.md`

## U5 — Methods, uncertainty and traceability

### `metodos/visao-geral`

- **Title:** Métodos de calibração / Calibration methods
- **Files:** `apps/docs/content/docs/metodos/visao-geral.mdx`, `apps/docs/content/docs/metodos/visao-geral.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For technical managers: the method list and record, the parts of a method, how a method version drives execution and the certificate, and where to start (from a template or blank).
- **Read:** `apps/web/src/features/methods`; `packages/method-definition/src`; `docs/method-builder`

### `metodos/a-partir-de-modelo`

- **Title:** Criar a partir de modelo / Creating from a template
- **Files:** `apps/docs/content/docs/metodos/a-partir-de-modelo.mdx`, `apps/docs/content/docs/metodos/a-partir-de-modelo.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For technical managers: the template catalogue (A partir de modelo), each template's provenance, conformity and validation evidence, creating a method from it, and what must be reviewed before approval. Fold in the old metodos/modelos page (git show 2687764e:apps/docs/content/docs/metodos/modelos.mdx).
- **Read:** `packages/method-templates/src`; `apps/web/src/features/methods` (from-template page); `validation/`

### `metodos/campos-de-entrada`

- **Title:** Campos de entrada / Input fields
- **Files:** `apps/docs/content/docs/metodos/campos-de-entrada.mdx`, `apps/docs/content/docs/metodos/campos-de-entrada.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For method authors: every input field type the method definition supports today, units (packages/shared units), repetitions and points, validation, and how each appears on the Executar page.
- **Read:** `packages/method-definition/src`; `packages/shared/src` (units); `apps/web/src/features/methods`

### `metodos/formulas`

- **Title:** Fórmulas / Formulas
- **Files:** `apps/docs/content/docs/metodos/formulas.mdx`, `apps/docs/content/docs/metodos/formulas.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For method authors: the expression language as the compiler accepts it today (operators, functions, references, units), evaluation (exact arithmetic), and the compiler's error messages in each language.
- **Read:** `packages/method-definition/src`; `packages/math-engine/src`; `packages/math-engine/README.md`

### `metodos/criterios-de-aceitacao`

- **Title:** Critérios de aceitação e incerteza / Acceptance criteria and uncertainty
- **Files:** `apps/docs/content/docs/metodos/criterios-de-aceitacao.mdx`, `apps/docs/content/docs/metodos/criterios-de-aceitacao.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For method authors: declaring uncertainty sources (Type A and B, distributions, sensitivities), the decision rule and guard bands, conformity statements, and how they reach the certificate.
- **Read:** `packages/method-definition/src`; `packages/math-engine/src`; `packages/certificate-data/src`

### `metodos/ciclo-de-vida`

- **Title:** Ciclo de vida dos métodos / Method lifecycle
- **Files:** `apps/docs/content/docs/metodos/ciclo-de-vida.mdx`, `apps/docs/content/docs/metodos/ciclo-de-vida.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For technical managers: the calibration-method machine (PENDING_APPROVAL, approved, retired...) in on-screen words, the Métodos em aprovação queue, versioning and which version a job uses, editing an approved method.
- **Read:** `packages/schemas/src/machines/calibration-method.ts`; `apps/web/src/features/methods`; `apps/web/src/app/router/route-registry.ts` (work-methods-approval)

### `incerteza/motor-matematico`

- **Title:** Cálculos de incerteza / Uncertainty calculations
- **Files:** `apps/docs/content/docs/incerteza/motor-matematico.mdx`, `apps/docs/content/docs/incerteza/motor-matematico.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For technical managers and auditors: the GUM propagation as the engine does it (exact evaluation, float64 propagation of u_c, ν_eff, k, U), rounding for reporting, the <EngineVersion/> component, worked examples. Keep the existing equations (KaTeX).
- **Read:** `packages/math-engine/src`; `packages/math-engine/README.md`; `packages/certificate-data/src/reporting-rounding.ts`; `apps/docs/components/mdx/engine-version.tsx`; `apps/docs/lib/engine.ts`

### `incerteza/validacao`

- **Title:** Validação e referências / Validation and references
- **Files:** `apps/docs/content/docs/incerteza/validacao.mdx`, `apps/docs/content/docs/incerteza/validacao.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For auditors and assessors: the validation dossier per engine version (validation/math-engine/v<version>/), the golden cases, how to reproduce them, the source pin, and the normative references (GUM, VIM, ISO/IEC 17025, ILAC, NIT-DICLA...). Fold in the old incerteza/referencias-normativas page (git show 2687764e:apps/docs/content/docs/incerteza/referencias-normativas.mdx).
- **Read:** `validation/math-engine`; `packages/math-engine/src/audit/engine-source-pin.spec.ts`; `apps/docs/components/mdx/engine-version.tsx`; `docs/referencias`

### `conceitos/rastreabilidade`

- **Title:** Rastreabilidade metrológica / Metrological traceability
- **Files:** `apps/docs/content/docs/conceitos/rastreabilidade.mdx`, `apps/docs/content/docs/conceitos/rastreabilidade.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For quality managers and auditors: the chain from the customer's instrument to the standards used and their own calibration certificates, what a job snapshots of each standard, composition profiles, and how expiry and out-of-tolerance standards are handled.
- **Read:** `apps/web/src/features/standards`; `apps/web/src/features/jobs/standard-warnings.ts`; `packages/certificate-data/src`

## U6 — Laboratory and quality

### `laboratorio/padroes`

- **Title:** Padrões de referência / Reference standards
- **Files:** `apps/docs/content/docs/laboratorio/padroes.mdx`, `apps/docs/content/docs/laboratorio/padroes.en.mdx`
- **Starting point:** the old pt-BR text of `calibracao/padroes` (moved here; `/docs/calibracao/padroes` redirects)
- **Scope:** For technicians and quality managers: the standards list and record page, creating and editing a standard, its calibration certificates and validity, the queues Padrões a vencer and Padrões fora de tolerância, intermediate checks, composition profiles (Perfis de composição), and how a standard becomes unavailable for execution.
- **Read:** `apps/web/src/features/standards`; `apps/api/src/domains/standards`; `apps/web/src/app/router/route-registry.ts` (lab-standards-\*)

### `laboratorio/condicoes-ambientais`

- **Title:** Condições ambientais / Environmental conditions
- **Files:** `apps/docs/content/docs/laboratorio/condicoes-ambientais.mdx`, `apps/docs/content/docs/laboratorio/condicoes-ambientais.en.mdx`
- **Starting point:** the old pt-BR text of `calibracao/monitoramento-ambiental` (moved here; `/docs/calibracao/monitoramento-ambiental` redirects)
- **Scope:** For technicians and quality managers: Configurações → Condições ambientais, the limits per area or method, recording conditions during execution, warnings when out of limits, and what reaches the certificate.
- **Read:** `apps/web/src/features/settings/environment-page.tsx`; `apps/web/src/features/settings/environment-form.ts`; `apps/web/src/features/jobs/execute-page.tsx` (environmental limits)

### `laboratorio/pessoal-e-competencias`

- **Title:** Pessoal e competências / Personnel and competence
- **Files:** `apps/docs/content/docs/laboratorio/pessoal-e-competencias.mdx`, `apps/docs/content/docs/laboratorio/pessoal-e-competencias.en.mdx`
- **Starting point:** the old pt-BR text of `qualidade/competencias` (moved here; `/docs/qualidade/competencias` redirects)
- **Scope:** For quality managers: the Pessoal e competências list, a competence request and its evaluation (Competências a avaliar queue), trainings, the history, and how competence gates who may execute or approve.
- **Read:** `apps/web/src/features/personnel`; `packages/schemas/src/machines/people.ts`; `apps/web/src/app/router/route-registry.ts` (/dashboard/personnel)

### `laboratorio/escopo-acreditado`

- **Title:** Escopo acreditado (CMC) / Accredited scope (CMC)
- **Files:** `apps/docs/content/docs/laboratorio/escopo-acreditado.mdx`, `apps/docs/content/docs/laboratorio/escopo-acreditado.en.mdx`
- **Starting point:** new page
- **Scope:** For quality managers: Configurações → Escopo acreditado (CMC), entering scope lines and CMCs, how a calibration is checked against the scope, the accreditation seal on in-scope certificates, and what happens out of scope.
- **Read:** `apps/web/src/features/settings/accredited-scope-page.tsx`; `apps/web/src/features/settings/accredited-scope-forms.ts`; `packages/accreditation-seal/src`

### `qualidade/nao-conformidades`

- **Title:** Não conformidades / Nonconformities
- **Files:** `apps/docs/content/docs/qualidade/nao-conformidades.mdx`, `apps/docs/content/docs/qualidade/nao-conformidades.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For everyone who raises NCs and for quality managers: the Qualidade overview page (/dashboard/quality) and its numbers, registering an NC (Registrar NC), the NC record, the quality machine for NCs, disposition (NC sem disposição queue), and opening a CAPA from an NC.
- **Read:** `apps/web/src/features/quality/overview-page.tsx`; `apps/web/src/features/quality/nc-list-page.tsx`; `apps/web/src/features/quality/nc-detail-page.tsx`; `apps/web/src/features/quality/nc-new-page.tsx`; `apps/web/src/features/quality/nc-model.ts`; `packages/schemas/src/machines/quality.ts`

### `qualidade/capa`

- **Title:** Ações corretivas (CAPA) / Corrective actions (CAPA)
- **Files:** `apps/docs/content/docs/qualidade/capa.mdx`, `apps/docs/content/docs/qualidade/capa.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For quality managers: creating a CAPA, its record page and stages, root cause, actions, due dates (CAPA atrasadas), verification of effectiveness (CAPA em verificação), closing, and the NC→CAPA chain.
- **Read:** `apps/web/src/features/quality/capa-list-page.tsx`; `apps/web/src/features/quality/capa-detail-page.tsx`; `apps/web/src/features/quality/capa-new-page.tsx`; `apps/web/src/features/quality/capa-record-model.ts`; `apps/web/src/features/quality/chain-model.ts`; `packages/schemas/src/machines/quality.ts`

### `qualidade/ensaios-de-proficiencia`

- **Title:** Ensaios de proficiência / Proficiency tests
- **Files:** `apps/docs/content/docs/qualidade/ensaios-de-proficiencia.mdx`, `apps/docs/content/docs/qualidade/ensaios-de-proficiencia.en.mdx`
- **Starting point:** new page
- **Scope:** For quality managers: the participation plan (Plano de participação, Plano de EP queue), registering a test, entering results and scores, and linking unsatisfactory results to an NC.
- **Read:** `apps/web/src/features/proficiency-tests`; `apps/web/src/app/router/route-registry.ts` (/dashboard/proficiency-tests)

### `qualidade/cartas-de-controle`

- **Title:** Cartas de controle (CEP) / Control charts (SPC)
- **Files:** `apps/docs/content/docs/qualidade/cartas-de-controle.mdx`, `apps/docs/content/docs/qualidade/cartas-de-controle.en.mdx`
- **Starting point:** new page
- **Scope:** For quality managers and technicians: the CEP overview, creating a chart, the chart page (limits, rules, points), where points come from, and what an out-of-control signal does.
- **Read:** `apps/web/src/features/spc`; `apps/web/src/app/router/route-registry.ts` (/dashboard/spc)

### `conceitos/iso-17025`

- **Title:** Conformidade com a ISO/IEC 17025 / ISO/IEC 17025 compliance
- **Files:** `apps/docs/content/docs/conceitos/iso-17025.mdx`, `apps/docs/content/docs/conceitos/iso-17025.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For quality managers and assessors: a clause-by-clause map (6.2 personnel, 6.3 environment, 6.4 equipment, 6.5 traceability, 7.2 methods, 7.6 uncertainty, 7.8 reporting, 7.10 nonconforming work, 8.7 corrective action...) to the pages and features that exist today. Claim nothing the code does not do.
- **Read:** the other U-pages; `apps/web/src/features/quality`; `apps/web/src/features/personnel`; `apps/web/src/features/standards`; `docs/referencias`

## U7 — Administration, customer portal and API

### `plataforma/organizacao-e-membros`

- **Title:** Organização e membros / Organization and members
- **Files:** `apps/docs/content/docs/plataforma/organizacao-e-membros.mdx`, `apps/docs/content/docs/plataforma/organizacao-e-membros.en.mdx`
- **Starting point:** new page
- **Scope:** For owners and admins: Configurações → Organização (Geral), Membros e convites, inviting a member and choosing a role, Domínio de e-mail (the lab's own sending domain and its DNS records), branding, and Zona de perigo (deleting the organization).
- **Read:** `apps/web/src/features/settings/organization-page.tsx`; `apps/web/src/features/settings/organization`; `apps/web/src/features/settings/email-domain-page.tsx`; `apps/web/src/features/settings/email-domain-records.ts`; `apps/web/src/features/settings/danger-page.tsx`; `packages/lab-email-domain/src`

### `plataforma/permissoes`

- **Title:** Papéis e permissões / Roles and permissions
- **Files:** `apps/docs/content/docs/plataforma/permissoes.mdx`, `apps/docs/content/docs/plataforma/permissoes.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For owners and admins: every role and its permissions as the RBAC layer defines them (a table generated from the code, not from the old page), module visibility per role (it only hides; RBAC gates), unit-scoped roles, and separation of duties (fold in the old conceitos/separacao-de-responsabilidades page: git show 2687764e:apps/docs/content/docs/conceitos/separacao-de-responsabilidades.mdx).
- **Read:** `packages/auth/src` (roles and permissions); `apps/web/src/app/router/route-registry.ts` (DashboardAudience); `docs/architecture/tenancy.md`; `packages/schemas/src/machines/tenancy.ts`

### `plataforma/unidades`

- **Title:** Unidades e governança / Units and governance
- **Files:** `apps/docs/content/docs/plataforma/unidades.mdx`, `apps/docs/content/docs/plataforma/unidades.en.mdx`
- **Starting point:** the old pt-BR text of `plataforma/multiunidade` (moved here; `/docs/plataforma/multiunidade` redirects)
- **Scope:** For owners and admins of multi-site labs: Configurações → Unidades e governança, the default unit, assigning members to units, unit admins, the unit switcher, settings scoped per unit, and consolidated reports.
- **Read:** `apps/web/src/features/settings/organization/units-section.tsx`; `apps/web/src/app/shell/unit-switcher.tsx`; `docs/architecture/tenancy.md`

### `plataforma/relatorios`

- **Title:** Relatórios / Reports
- **Files:** `apps/docs/content/docs/plataforma/relatorios.mdx`, `apps/docs/content/docs/plataforma/relatorios.en.mdx`
- **Starting point:** new page
- **Scope:** For managers: the Relatórios page, each report it offers today, filters (period, unit), exports, and the fleet-status and interval reports that customers receive.
- **Read:** `apps/web/src/features/reports/page.tsx`; `apps/web/src/features/reports/model.ts`; `apps/api/src/domains/reports`; `packages/documents/src/FleetStatusReportHtml.ts`; `packages/documents/src/IntervalReportHtml.ts`

### `portal-do-cliente/visao-geral`

- **Title:** O portal visto pelo cliente / The portal as customers see it
- **Files:** `apps/docs/content/docs/portal-do-cliente/visao-geral.mdx`, `apps/docs/content/docs/portal-do-cliente/visao-geral.en.mdx`
- **Starting point:** the old pt-BR text of `plataforma/portal-do-cliente` (moved here; `/docs/plataforma/portal-do-cliente` redirects)
- **Scope:** For lab staff who support their customers (and for customers): signing in to the portal (magic link, access code, invitation), the dashboard, fleet and instruments, certificates and downloads, requests, service orders and quote approval, visits and calendar, out-of-tolerance alerts, reliability, notifications, the portal's settings and language switch. Describe pages by the portal's own labels.
- **Read:** `apps/portal/src/features`; `apps/portal/src/routes`; `apps/portal/src/locales/en.po`; `docs/architecture/portal-frontend.md`

### `portal-do-cliente/configuracao`

- **Title:** Configurar o portal e dar acesso / Setting up the portal and giving access
- **Files:** `apps/docs/content/docs/portal-do-cliente/configuracao.mdx`, `apps/docs/content/docs/portal-do-cliente/configuracao.en.mdx`
- **Starting point:** new page
- **Scope:** For admins: Configurações → Domínio do portal, branding the portal, inviting customer users (from the customer's Usuários tab), customer-group managers, access codes and the public service-order access link, and what each customer user can see.
- **Read:** `apps/web/src/features/settings/portal-domain-page.tsx`; `apps/web/src/features/settings/domain-setup.tsx`; `apps/portal/src/features/invitations`; `apps/portal/src/features/public-access`; `apps/portal/src/routes/service-order-access`; `apps/portal/src/features/branding`; `apps/api/src/domains/portal`

### `integracoes/api/conceitos`

- **Title:** Conceitos da API / API concepts
- **Files:** `apps/docs/content/docs/integracoes/api/conceitos.mdx`, `apps/docs/content/docs/integracoes/api/conceitos.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For developers integrating with a lab's instance: the public API's resources as the routes define them today, base URL (the lab's own host), pagination, idempotency keys, error format, rate limits. Replaces the old integrations overview (fold in what is still true).
- **Read:** `apps/api/src/domains/public-api`; `packages/contracts/src`; `docs/architecture/api-client-contract.md`

### `integracoes/api/autenticacao`

- **Title:** Autenticação da API / API authentication
- **Files:** `apps/docs/content/docs/integracoes/api/autenticacao.mdx`, `apps/docs/content/docs/integracoes/api/autenticacao.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For admins and developers: where API keys are created, the approval step (api-key-approver), scopes, using the key in requests, revoking and rotating, and the server-side master key for operators (link to auto-hospedagem/configuracao).
- **Read:** `apps/api/src/domains/public-api/api-key-approver.ts`; `apps/api/src/domains/public-api/public-api.ts`; `apps/web/src/features/settings/integrations-page.tsx`

### `integracoes/api/webhooks`

- **Title:** Webhooks / Webhooks
- **Files:** `apps/docs/content/docs/integracoes/api/webhooks.mdx`, `apps/docs/content/docs/integracoes/api/webhooks.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For developers: subscribing, the event types, payload shape, signature verification, retry schedule, delivery log and replay, and the outbound-request restrictions the server applies (link to auto-hospedagem/seguranca).
- **Read:** `apps/api/src/domains/public-api/public-api-webhooks.ts`; `packages/schemas/src/machines/webhooks.ts`; `DEPLOYMENT.md` (Outbound requests to customer-configured URLs)

## D1 — Self-hosting

### `auto-hospedagem/inicio-rapido`

- **Title:** Início rápido com Docker / Quick start with Docker
- **Files:** `apps/docs/content/docs/auto-hospedagem/inicio-rapido.mdx`, `apps/docs/content/docs/auto-hospedagem/inicio-rapido.en.mdx`
- **Starting point:** new page
- **Scope:** For people hosting a lab's instance: what you need, deploy/setup.sh and deploy/compose.yaml, the Caddy front, the first laboratory and first admin, signing in, and trying it locally. Ends with links to configuracao, backups and atualizacoes. Translate DEPLOYMENT.md's 'One server with Docker' into a guided page; the repository file stays the reference.
- **Read:** `DEPLOYMENT.md` (One server with Docker, Trying it on your own computer, Images); `deploy/setup.sh`; `deploy/compose.yaml`; `deploy/Caddyfile`; `docker-compose.yml`; `README.md` (Quick start, Self-hosting)

### `auto-hospedagem/implantacao`

- **Title:** Implantação sem Docker Compose / Deploying without Docker Compose
- **Files:** `apps/docs/content/docs/auto-hospedagem/implantacao.mdx`, `apps/docs/content/docs/auto-hospedagem/implantacao.en.mdx`
- **Starting point:** new page
- **Scope:** For operators who host the pieces themselves: the component table, hosts and the /api layout, the API and worker processes (BACKGROUND_JOBS_MODE, the queue), the static frontends (SPA fallback; Cloudflare or any static host), object storage (two buckets), SMTP or Resend, Gotenberg, the internal cron scheduler, individual Docker images, and distributing the desktop app (builds, auto-update, minimum version).
- **Read:** `DEPLOYMENT.md` (Other ways to host, API and worker, Frontends, Scheduled jobs, A server with Bun, Individual Docker images); `apps/api/src/bun.ts`; `apps/api/src/lib/cron-scheduler.ts`; `apps/worker`; `packages/email-sender/src/transport.ts`; `docs/desktop-auto-update.md`; `docs/operations/minimum-desktop-version.md`; `apps/desktop/electron-builder.yml`

### `auto-hospedagem/configuracao`

- **Title:** Referência de configuração / Configuration reference
- **Files:** `apps/docs/content/docs/auto-hospedagem/configuracao.mdx`, `apps/docs/content/docs/auto-hospedagem/configuracao.en.mdx`
- **Starting point:** new page
- **Scope:** For operators: every variable the API, the worker, the local server and the frontends read, grouped as packages/config groups them, with type, default, required-in-production and description; start-up validation and its error format; the generated .env.example files. Consider generating the tables from packages/config (a script under apps/docs/scripts) so they cannot drift; if so, coordinate with the docs owner.
- **Read:** `packages/config/src` (catalog.ts, define.ts, groups/); `apps/api/.env.example`; `deploy/.env.example`; `DEPLOYMENT.md` (Configuration)

### `auto-hospedagem/banco-de-dados`

- **Title:** Banco de dados e papéis / Database and roles
- **Files:** `apps/docs/content/docs/auto-hospedagem/banco-de-dados.mdx`, `apps/docs/content/docs/auto-hospedagem/banco-de-dados.en.mdx`
- **Starting point:** new page
- **Scope:** For operators: PostgreSQL version and extensions (pg_trgm, unaccent), the two roles (calibra_app in DATABASE_URL, the owner in DATABASE_OWNER_URL), DATABASE_RLS_MODE (enforced, shadow) and the start-up refusals, bootstrapping a new database (db:bootstrap), creating the first laboratory, and managed Postgres caveats.
- **Read:** `DEPLOYMENT.md` (Database and first laboratory); `docs/operations/row-level-security.md`; `docs/architecture/org-bound-db.md`; `packages/db/package.json` (db:bootstrap, db:migrate); `packages/db/sql/schema-extras.sql`

### `auto-hospedagem/atualizacoes`

- **Title:** Atualizações e migrações / Upgrades and migrations
- **Files:** `apps/docs/content/docs/auto-hospedagem/atualizacoes.mdx`, `apps/docs/content/docs/auto-hospedagem/atualizacoes.en.mdx`
- **Starting point:** new page
- **Scope:** For operators: the update procedure (Docker and other layouts), how migrations run, the per-release upgrade notes (From 0.3.x to 0.4.0, From before 0.3.0) and where future notes go, rolling back, and the one-off migration runbooks.
- **Read:** `DEPLOYMENT.md` (Updating, Upgrading to this release); `docs/operations/migration-0118-organization.md`; `docs/operations/migration-0119-job-status-guard.md`; `packages/db/drizzle`; `CONTRIBUTING.md` (Releases)

### `auto-hospedagem/backups`

- **Title:** Backups e restauração / Backups and restore
- **Files:** `apps/docs/content/docs/auto-hospedagem/backups.mdx`, `apps/docs/content/docs/auto-hospedagem/backups.en.mdx`
- **Starting point:** new page
- **Scope:** For operators: what holds data (Postgres, the two buckets, keys and secrets), deploy/backup and restore.sh, scheduling, off-site copies, restoring, and a restore drill.
- **Read:** `DEPLOYMENT.md` (Backups); `deploy/backup`; `deploy/restore.sh`; `docs/operations/backup-restore.md`

### `auto-hospedagem/monitoramento`

- **Title:** Logs, saúde e métricas / Logs, health and metrics
- **Files:** `apps/docs/content/docs/auto-hospedagem/monitoramento.mdx`, `apps/docs/content/docs/auto-hospedagem/monitoramento.en.mdx`
- **Starting point:** new page
- **Scope:** For operators: the one-line redacted JSON error log (no third-party error tracking), health endpoints, alerts and metrics as DEPLOYMENT.md lists them, the runbooks, and the queue and certificate-generation checks.
- **Read:** `DEPLOYMENT.md` (Logs and errors, Health, alerts and metrics, Runbooks); `packages/shared/src/telemetry`; `docs/operations/queue-idempotency.md`; `docs/operations/certificates-stuck-in-generation.md`

### `auto-hospedagem/seguranca`

- **Title:** Modelo de segurança / Security model
- **Files:** `apps/docs/content/docs/auto-hospedagem/seguranca.mdx`, `apps/docs/content/docs/auto-hospedagem/seguranca.en.mdx`
- **Starting point:** new page
- **Scope:** For operators and security reviewers: the trust boundaries, RLS as the tenant boundary, auth (Better Auth) and cookies, the master keys (SIGNING_MASTER_KEY, PUBLIC_API_MASTER_KEY, EMAIL_DOMAIN_MASTER_KEY) and their rotation, signing-certificate envelope encryption, outbound requests to customer-configured URLs, the desktop's security model, compose hardening, and how to report a vulnerability (SECURITY.md if present).
- **Read:** `DEPLOYMENT.md` (Signing certificate custody, Outbound requests); `docs/operations/compose-hardening.md`; `docs/desktop-security.md`; `docs/operations/row-level-security.md`; `packages/signing/src/envelope.ts`; `packages/auth/src/auth.ts`

## D2 — Development, contributing and translating

### `desenvolvimento/ambiente-local`

- **Title:** Ambiente de desenvolvimento / Development environment
- **Files:** `apps/docs/content/docs/desenvolvimento/ambiente-local.mdx`, `apps/docs/content/docs/desenvolvimento/ambiente-local.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors: requirements, pnpm setup:dev, docker-compose services (Postgres, S3, Mailpit, Gotenberg), the demo lab and passwordless sign-in, pnpm dev / dev:isolated / dev:all / dev:desktop, tests per package (Vitest, Playwright), lint, format, check-types (tsrs), knip, check:cycles, and the docs app itself.
- **Read:** `CLAUDE.md` (Commands); `AGENTS.md`; `README.md` (Quick start, Development); `CONTRIBUTING.md` (Getting started); `docker-compose.yml`; `package.json` (scripts)

### `desenvolvimento/arquitetura`

- **Title:** Arquitetura / Architecture
- **Files:** `apps/docs/content/docs/desenvolvimento/arquitetura.mdx`, `apps/docs/content/docs/desenvolvimento/arquitetura.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors: every app and package and its role, the cloud path (Hono API, worker and jobs-core, Postgres, S3, Gotenberg, e-mail), the desktop path (Electron, local server, SQLite, outbox and sync), the offline scope (data-policy registry), the API organised by domain, the web frontend's feature-first layout and the portal, the shared UI package. Link the deeper pages instead of repeating them.
- **Read:** `CLAUDE.md` (Architecture sections); `README.md` (Architecture); `docs/architecture/api-domains.md`; `docs/architecture/web-frontend-architecture.md`; `docs/architecture/portal-frontend.md`; `docs/architecture/shared-ui-package.md`; `docs/architecture/sync-change-seq.md`; `packages/client-runtime/src/data-policy.ts`

### `desenvolvimento/contrato-api-cliente`

- **Title:** Contrato entre API e clientes / The API/client contract
- **Files:** `apps/docs/content/docs/desenvolvimento/contrato-api-cliente.mdx`, `apps/docs/content/docs/desenvolvimento/contrato-api-cliente.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors: the rule and its lint enforcement, packages/contracts (DTOs, ENDPOINT_GROUPS), the routes spec test, packages/client-runtime (product-level methods, transport, cloud vs desktop switch), and adding an endpoint end to end.
- **Read:** `docs/architecture/api-client-contract.md`; `packages/contracts/src`; `packages/client-runtime/src`; `apps/api/src/server/api-app-routes.spec.ts`; `packages/oxlint-plugin-calibra`

### `desenvolvimento/maquinas-de-estado`

- **Title:** Máquinas de estado / State machines
- **Files:** `apps/docs/content/docs/desenvolvimento/maquinas-de-estado.mdx`, `apps/docs/content/docs/desenvolvimento/maquinas-de-estado.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors: defineStateMachine, commands and compare-and-set, the generated Postgres guards (SQLSTATE CF001), changing a machine (migration with the regenerated guard), withStatusRepair in fixtures, and the list of machines.
- **Read:** `docs/architecture/state-machines.md`; `packages/schemas/src/machines`; `packages/db/src/status-machines.ts`; `packages/db` (gen:status-guards-sql)

### `desenvolvimento/isolamento-por-laboratorio`

- **Title:** Isolamento por laboratório (RLS) / Per-laboratory isolation (RLS)
- **Files:** `apps/docs/content/docs/desenvolvimento/isolamento-por-laboratorio.mdx`, `apps/docs/content/docs/desenvolvimento/isolamento-por-laboratorio.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors: tenancy, the tenant_isolation policies, orgDb(lab).transaction / forOrg vs systemDb, DATABASE_RLS_MODE, the integration tier running as calibra_app, writing a migration for a new tenant table (and schema-extras.sql), and the shadow baseline.
- **Read:** `docs/architecture/org-bound-db.md`; `docs/architecture/tenancy.md`; `docs/operations/row-level-security.md`; `apps/api/test/integration/app-role-mode.ts`; `packages/db/sql/schema-extras.sql`; `CLAUDE.md` (Database)

### `desenvolvimento/motor-matematico`

- **Title:** Motor matemático: versões e dossiês / Math engine: versions and dossiers
- **Files:** `apps/docs/content/docs/desenvolvimento/motor-matematico.mdx`, `apps/docs/content/docs/desenvolvimento/motor-matematico.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors touching packages/math-engine: the source pin spec, the golden results, bumping ENGINE_VERSION and the package version, adding the dossier directory, engine:pin, and what is exact vs float64. The user-facing description lives in incerteza/\*; link it.
- **Read:** `packages/math-engine/src/audit/engine-source-pin.spec.ts`; `packages/math-engine/README.md`; `packages/math-engine/package.json` (engine:pin); `validation/math-engine`

### `desenvolvimento/contribuindo`

- **Title:** Como contribuir / Contributing
- **Files:** `apps/docs/content/docs/desenvolvimento/contribuindo.mdx`, `apps/docs/content/docs/desenvolvimento/contribuindo.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors: CONTRIBUTING.md and AGENTS.md as a page (expectations, making a change, commit conventions, releases, dependency rules and blocked versions, areas that need extra care, AI-assisted contributions, license), the repo guards (no useEffect, no `as`, oxlint rules), and how to write and build these docs (apps/docs, the dot i18n convention, both languages).
- **Read:** `CONTRIBUTING.md`; `AGENTS.md`; `.oxlintrc.json`; `scripts/check-blocked-deps.mjs`; `apps/docs` (README via this plan); LICENSE

### `desenvolvimento/traduzindo`

- **Title:** Tradução / Translating
- **Files:** `apps/docs/content/docs/desenvolvimento/traduzindo.mdx`, `apps/docs/content/docs/desenvolvimento/traduzindo.en.mdx`
- **Starting point:** new page
- **Scope:** For contributors and translators: pt-BR as source and fallback, writing UI text with the macros, extracting and translating catalogs (the .po files of web, portal and ui), the shared vocabulary, the glossary and its style rules, what is not translated (PDF, e-mails, API errors), the enforcement, adding a language, and translating these docs (page.en.mdx).
- **Read:** `docs/architecture/i18n.md`; `docs/i18n-glossary.md`; `packages/i18n/src`; `apps/web/src/locales`; `apps/portal/src/locales`; `packages/ui/src/locales`

### `integracoes/api/mudancas`

- **Title:** Mudanças da API / API changelog
- **Files:** `apps/docs/content/docs/integracoes/api/mudancas.mdx`, `apps/docs/content/docs/integracoes/api/mudancas.en.mdx`
- **Starting point:** the old pt-BR text, kept in place
- **Scope:** For developers integrating and for contributors who change the public API: the changelog, with dates and versions as released. Check every entry against git history and the current routes; drop entries about the hosted service. State where new entries are added when the API changes (and add that rule to desenvolvimento/contribuindo).
- **Read:** `apps/api/src/domains/public-api`; `packages/contracts/src`; `git log -- apps/api/src/domains/public-api`

## Old URLs and redirects

Every old `/docs/...` page that moved or was merged redirects (301) to its new page in
`apps/site/public/_redirects`, which the project site publishes with the docs. The rules that
predate the rewrite now point straight at the final pages (no redirect chains). Pages that kept
their path need no rule. English pages are new and have no old URLs.

| Old URL                                                         | New URL                                    | Why                      |
| :-------------------------------------------------------------- | :----------------------------------------- | :----------------------- |
| `/docs/visao-geral`                                             | `/docs/primeiros-passos/visao-geral`       | moved                    |
| `/docs/primeiros-passos/acesso-e-sso`                           | `/docs/primeiros-passos/acesso`            | moved                    |
| `/docs/primeiros-passos/painel`                                 | `/docs/primeiros-passos/meu-trabalho`      | moved                    |
| `/docs/operacao-comercial/solicitacoes`                         | `/docs/operacao/solicitacoes`              | moved                    |
| `/docs/operacao-comercial/ordens-de-servico`                    | `/docs/operacao/ordens-de-servico`         | moved                    |
| `/docs/operacao-comercial/visitas`                              | `/docs/operacao/visitas`                   | moved                    |
| `/docs/calibracao/ordens-de-calibracao/visao-geral`             | `/docs/calibracoes/visao-geral`            | moved                    |
| `/docs/calibracao/ordens-de-calibracao/execucao`                | `/docs/calibracoes/execucao`               | moved                    |
| `/docs/calibracao/ordens-de-calibracao/aprovacao-e-certificado` | `/docs/calibracoes/revisao-e-aprovacao`    | moved                    |
| `/docs/operacao-comercial/clientes`                             | `/docs/cadastros/clientes`                 | moved                    |
| `/docs/calibracao/ativos`                                       | `/docs/cadastros/instrumentos`             | moved                    |
| `/docs/operacao-comercial/servicos`                             | `/docs/cadastros/servicos`                 | moved                    |
| `/docs/certificados/templates`                                  | `/docs/certificados/layout-e-numeracao`    | moved                    |
| `/docs/calibracao/padroes`                                      | `/docs/laboratorio/padroes`                | moved                    |
| `/docs/calibracao/monitoramento-ambiental`                      | `/docs/laboratorio/condicoes-ambientais`   | moved                    |
| `/docs/qualidade/competencias`                                  | `/docs/laboratorio/pessoal-e-competencias` | moved                    |
| `/docs/plataforma/multiunidade`                                 | `/docs/plataforma/unidades`                | moved                    |
| `/docs/plataforma/portal-do-cliente`                            | `/docs/portal-do-cliente/visao-geral`      | moved                    |
| `/docs/conceitos/separacao-de-responsabilidades`                | `/docs/plataforma/permissoes`              | merged into the new page |
| `/docs/metodos/modelos`                                         | `/docs/metodos/a-partir-de-modelo`         | merged into the new page |
| `/docs/incerteza/referencias-normativas`                        | `/docs/incerteza/validacao`                | merged into the new page |
| `/docs/integracoes/visao-geral`                                 | `/docs/integracoes/api/conceitos`          | merged into the new page |

Merged pages: their text is gone from the tree but not from git. The owner of the target page
folds in what is still true (`git show 2687764e:apps/docs/content/docs/<old path>.mdx`).

## Integration checklist (docs owner, when every group is done)

1. No `TODO(` left: `grep -rn "TODO(" apps/docs/content` is empty.
2. Search: rewrite the claims in `apps/docs/lib/search-rank.test.ts` (titles and queries of
   the new pages, and English claims run against `out/en/search-index.json`), regenerate the fixture
   (`pnpm --dir apps/docs build && pnpm --dir apps/docs search:fixture`), and set
   `REWRITE_IN_PROGRESS` to `false` so the claims run on the built index again.
3. `lib/landing-cards.test.ts` still holds (the four cards of each landing page).
4. Build the site (`pnpm --filter @calibra-facil/site build`) and click through both languages:
   every page, the language switch on a few pages, search in both languages, both 404s.
5. Check that every `_redirects` target exists in `apps/site/dist/docs` and that no redirected
   source exists any more.
6. Decide whether DEPLOYMENT.md stays the reference for operators, with the self-hosting
   pages as the guided version, or shrinks to a pointer. Either way, the two must not disagree.
7. Delete this file.
