import {
  CONTRIBUTING_URL,
  DEPLOYMENT_URL,
  DISCUSSIONS_URL,
  DOCS_URL,
  ISSUES_URL,
  LICENSE_URL,
  README_URL,
  REPOSITORY_URL,
  RUN_LOCALLY_LABEL,
  RUN_LOCALLY_URL,
  SECURITY_URL,
  VALIDATION_URL,
} from "@/lib/site";

import { BrandLockup } from "./brand";
import { Nowrap } from "./citation";
import { Container, EXTERNAL } from "./section";

type FooterLink = { label: string; href: string; external?: boolean };

const COLUMNS: { id: string; heading: string; links: FooterLink[] }[] = [
  {
    id: "rodape-produto",
    heading: "Produto",
    links: [
      { label: "Execução", href: "/#execucao" },
      { label: "Incerteza", href: "/#incerteza" },
      { label: "Certificado", href: "/#certificado" },
      { label: "Portal do cliente", href: "/#portal" },
      { label: "Desktop offline", href: "/#offline" },
      { label: "Métodos e módulos", href: "/#metodos" },
    ],
  },
  {
    id: "rodape-documentacao",
    heading: "Documentação",
    links: [
      { label: "Guia de uso", href: DOCS_URL },
      { label: RUN_LOCALLY_LABEL, href: RUN_LOCALLY_URL },
      { label: "Hospedagem", href: DEPLOYMENT_URL, external: true },
      { label: "README", href: README_URL, external: true },
      { label: "Dossiês de validação", href: VALIDATION_URL, external: true },
    ],
  },
  {
    id: "rodape-comunidade",
    heading: "Comunidade",
    links: [
      { label: "Repositório", href: REPOSITORY_URL, external: true },
      { label: "Como contribuir", href: CONTRIBUTING_URL, external: true },
      { label: "Discussões", href: DISCUSSIONS_URL, external: true },
      { label: "Issues", href: ISSUES_URL, external: true },
      { label: "Segurança", href: SECURITY_URL, external: true },
    ],
  },
];

export function LandingFooter() {
  return (
    <footer className="border-t bg-card">
      <Container className="pt-14 pb-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-8">
          <div className="max-w-[22rem]">
            <BrandLockup />
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              Software de código aberto para laboratórios de calibração sob a{" "}
              <Nowrap>ISO/IEC 17025</Nowrap> e oficinas permissionárias do
              Inmetro.
            </p>
            <p className="mt-4 text-xs leading-snug text-muted-foreground">
              Assina os certificados em PAdES com o certificado digital{" "}
              <Nowrap>ICP-Brasil A1</Nowrap> do próprio laboratório. Projeto
              independente, sem vínculo com o ITI nem com o Inmetro.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:contents">
            {COLUMNS.map((column) => (
              <nav key={column.id} aria-labelledby={column.id}>
                <h2
                  id={column.id}
                  className="font-mono text-[0.6875rem] font-medium tracking-[0.08em] text-muted-foreground uppercase"
                >
                  {column.heading}
                </h2>
                <ul className="mt-3">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        {...(link.external ? EXTERNAL : {})}
                        className="inline-flex min-h-9 items-center text-sm text-foreground/80 transition-colors duration-150 ease-out hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          {/* The copyright holder exactly as LICENSE names it, so the legal
              name keeps the spelling the license gives, not the wordmark's. */}
          <span>
            © 2025–2026 Pedro Seibel e os contribuidores do{" "}
            <Nowrap>Calibra Fácil</Nowrap>, titulares do direito autoral na{" "}
            <a
              href={LICENSE_URL}
              {...EXTERNAL}
              className="underline decoration-foreground/20 underline-offset-4 hover:text-foreground pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            >
              licença MIT
            </a>
          </span>
          <span>
            Esta página não carrega analytics nem scripts de terceiros.
          </span>
        </div>
      </Container>
    </footer>
  );
}
