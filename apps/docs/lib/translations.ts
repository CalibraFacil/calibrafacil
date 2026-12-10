import type { defaultTranslations } from "fumadocs-ui/i18n";

// Not a fumadocs string: the label of the skip link in app/layout.tsx.
export const skipToContent = "Pular para o conteúdo";

// pt-BR strings for fumadocs' own interface (search, table of contents,
// pagination, theme switch, copy buttons). Without them the chrome around the
// Portuguese content is in English. Sentence case, as in the product.
export const ptBrTranslations = {
  displayName: "Português",
  search: "Buscar",
  searchNoResult: "Nenhum resultado encontrado",
  toc: "Nesta página",
  tocNoHeadings: "Sem seções",
  lastUpdate: "Atualizado em",
  chooseLanguage: "Escolher idioma",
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
} satisfies Partial<typeof defaultTranslations>;
