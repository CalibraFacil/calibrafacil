import type { Translations } from "fumadocs-ui/i18n";
import type { Lang } from "./i18n";

// The strings of fumadocs' own interface (search, table of contents,
// pagination, theme switch, copy buttons) in each language. fumadocs ships
// them in English and in Title Case; both languages are written here, in
// sentence case, as in the product (docs/i18n-glossary.md).
type UiTranslations = Omit<
  Translations,
  | "pageActionsCopyMarkdown"
  | "pageActionsOpen"
  | "pageActionsOpenGitHub"
  | "pageActionsViewMarkdown"
  | "pageActionsOpenScira"
  | "pageActionsOpenChatGPT"
  | "pageActionsOpenClaude"
  | "pageActionsOpenCursor"
  | "pageActionsOpenInLLMPrompt"
  | "typeTableProp"
  | "typeTableType"
  | "typeTableDefault"
  | "typeTableParameters"
  | "typeTableReturns"
>;

const ptBrUi: UiTranslations = {
  displayName: "Português (Brasil)",
  search: "Buscar",
  searchNoResult: "Nenhum resultado encontrado",
  toc: "Nesta página",
  tocNoHeadings: "Sem seções",
  lastUpdate: "Atualizado em",
  chooseLanguage: "Idioma",
  nextPage: "Próxima página",
  previousPage: "Página anterior",
  chooseTheme: "Tema",
  editOnGithub: "Editar no GitHub",
  themeLight: "Claro",
  themeDark: "Escuro",
  themeSystem: "Sistema",
  codeBlockCopy: "Copiar",
  codeBlockCopied: "Copiado",
  accordionCopyAnchor: "Copiar link",
  headingCopyAnchor: "Copiar link da seção",
  bannerClose: "Fechar aviso",
  searchOpen: "Abrir busca",
  searchClose: "Fechar busca",
  menuToggle: "Abrir ou fechar o menu",
  themeToggle: "Alternar tema",
  sidebarOpen: "Abrir menu lateral",
  sidebarCollapse: "Recolher menu lateral",
  tocInline: "Nesta página",
  notFoundTitle: "Página não encontrada",
  notFoundDescription:
    "A página que você procura foi removida, mudou de endereço ou está indisponível no momento.",
  notFoundLink: "Voltar ao início",
};

const enUi: UiTranslations = {
  displayName: "English",
  search: "Search",
  searchNoResult: "No results found",
  toc: "On this page",
  tocNoHeadings: "No sections",
  lastUpdate: "Last updated on",
  chooseLanguage: "Language",
  nextPage: "Next page",
  previousPage: "Previous page",
  chooseTheme: "Theme",
  editOnGithub: "Edit on GitHub",
  themeLight: "Light",
  themeDark: "Dark",
  themeSystem: "System",
  codeBlockCopy: "Copy",
  codeBlockCopied: "Copied",
  accordionCopyAnchor: "Copy link",
  headingCopyAnchor: "Copy link to section",
  bannerClose: "Close banner",
  searchOpen: "Open search",
  searchClose: "Close search",
  menuToggle: "Open or close the menu",
  themeToggle: "Toggle theme",
  sidebarOpen: "Open sidebar",
  sidebarCollapse: "Collapse sidebar",
  tocInline: "On this page",
  notFoundTitle: "Page not found",
  notFoundDescription:
    "The page you are looking for was removed, moved to another address or is unavailable right now.",
  notFoundLink: "Back to the start",
};

export const uiTranslations: Record<Lang, UiTranslations> = {
  "pt-BR": ptBrUi,
  en: enUi,
};

// The docs' own strings: the chrome fumadocs does not name (landmarks, the
// skip link, the search dialog's extra text, the header links).
export type DocsStrings = {
  skipToContent: string;
  breadcrumbLandmark: string;
  pageNavLandmark: string;
  searchInputLabel: string;
  searchCloseLabel: string;
  searchResultsLabel: string;
  searchFailed: string;
  searching: string;
  /** What a screen reader hears of a link that opens another site in a new tab. */
  opensInNewTab: string;
  /** Where a search result that leaves the docs says it goes. */
  externalTrail: string;
  noResultsHint: string;
  noResultsHostingLink: string;
  noResultsAnd: string;
  noResultsArchitectureLink: string;
  projectSite: string;
  page: [singular: string, plural: string];
  externalLink: [singular: string, plural: string];
  excerpt: [singular: string, plural: string];
};

export const docsStrings: Record<Lang, DocsStrings> = {
  "pt-BR": {
    skipToContent: "Pular para o conteúdo",
    breadcrumbLandmark: "Trilha de navegação",
    pageNavLandmark: "Páginas anterior e seguinte",
    searchInputLabel: "Buscar na documentação",
    searchCloseLabel: "Esc para fechar a busca",
    searchResultsLabel: "Resultados da busca",
    searchFailed: "Não foi possível carregar a busca",
    searching: "Buscando…",
    opensInNewTab: "(abre em nova aba)",
    externalTrail: "Repositório (GitHub)",
    noResultsHint:
      "Procurando como hospedar ou como o código é organizado? Veja",
    noResultsHostingLink: "Hospedagem própria",
    noResultsAnd: "e",
    noResultsArchitectureLink: "Desenvolvimento",
    projectSite: "Site do projeto",
    page: ["página", "páginas"],
    externalLink: ["link externo", "links externos"],
    excerpt: ["trecho", "trechos"],
  },
  en: {
    skipToContent: "Skip to content",
    breadcrumbLandmark: "Breadcrumb",
    pageNavLandmark: "Previous and next pages",
    searchInputLabel: "Search the documentation",
    searchCloseLabel: "Esc to close the search",
    searchResultsLabel: "Search results",
    searchFailed: "The search could not be loaded",
    searching: "Searching…",
    opensInNewTab: "(opens in a new tab)",
    externalTrail: "Repository (GitHub)",
    noResultsHint:
      "Looking for how to host it or how the code is organized? See",
    noResultsHostingLink: "Self-hosting",
    noResultsAnd: "and",
    noResultsArchitectureLink: "Development",
    projectSite: "Project site",
    page: ["page", "pages"],
    externalLink: ["external link", "external links"],
    excerpt: ["excerpt", "excerpts"],
  },
};
