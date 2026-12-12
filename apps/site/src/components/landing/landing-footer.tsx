import {
  CONTRIBUTING_URL,
  DEPLOYMENT_URL,
  DOCS_URL,
  LICENSE_URL,
  REPOSITORY_URL,
  SECURITY_URL,
  VALIDATION_URL,
} from "@/lib/site";

import { BrandLockup } from "./brand";
import { Container, EXTERNAL } from "./section";
import { ThemeSwitch } from "./theme-switch";

type FooterLink = { label: string; href: string; external?: boolean };

const LINKS: FooterLink[] = [
  { label: "Repositório", href: REPOSITORY_URL, external: true },
  { label: "Documentação", href: DOCS_URL },
  { label: "Hospedagem", href: DEPLOYMENT_URL, external: true },
  { label: "Dossiês de validação", href: VALIDATION_URL, external: true },
  { label: "Como contribuir", href: CONTRIBUTING_URL, external: true },
  { label: "Segurança", href: SECURITY_URL, external: true },
];

export function LandingFooter() {
  return (
    <footer className="border-t border-line">
      <Container className="py-10 sm:py-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
          <BrandLockup />
          <nav aria-label="Rodapé" className="lg:flex-1">
            <ul className="grid grid-cols-2 gap-x-6 sm:flex sm:flex-wrap sm:gap-x-6 lg:justify-center">
              {LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    {...(link.external ? EXTERNAL : {})}
                    className="inline-flex min-h-9 items-center text-sm text-tx-2 transition-colors duration-150 ease-out hover:text-tx pointer-coarse:min-h-11"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <ThemeSwitch />
        </div>

        <div className="mt-8 flex flex-col gap-1.5 border-t border-line pt-6 text-[0.8125rem] leading-[1.55] text-tx-2 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
          <div className="space-y-1.5">
            <p>
              Capturas do laboratório de demonstração, com nomes e dados
              fictícios.
            </p>
            <p>
              Projeto independente, sem vínculo com o ITI nem com o Inmetro.
              Esta página não carrega analytics nem scripts de terceiros.
            </p>
          </div>
          <p className="shrink-0">
            Código aberto sob a{" "}
            <a
              href={LICENSE_URL}
              {...EXTERNAL}
              className="underline decoration-line-2 underline-offset-4 transition-colors duration-150 ease-out hover:text-tx pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            >
              licença MIT
            </a>
            .
          </p>
        </div>
      </Container>
    </footer>
  );
}
