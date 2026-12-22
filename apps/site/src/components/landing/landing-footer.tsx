import { useId } from "react";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { homePath } from "@/i18n";
import {
  CONTRIBUTING_URL,
  DEPLOYMENT_URL,
  docsUrl,
  LICENSE_URL,
  RELEASE_URL,
  REPOSITORY_URL,
  SECURITY_URL,
  VALIDATION_URL,
} from "@/lib/site";

import { LanguageListItems } from "./language-link";
import { Container, EXTERNAL } from "./section";
import { ThemeSwitch } from "./theme-switch";

type FooterLink = {
  label: MessageDescriptor;
  href: () => string;
  external?: boolean;
};

const LINK =
  "inline-flex min-h-8 items-center text-sm text-tx-2 transition-colors duration-150 ease-out hover:text-tx pointer-coarse:min-h-11";

const COLUMNS: { title: MessageDescriptor; links: FooterLink[] }[] = [
  {
    title: msg`Produto`,
    links: [
      { label: msg`Incerteza`, href: () => `${homePath()}#incerteza` },
      { label: msg`Certificado`, href: () => `${homePath()}#certificado` },
      { label: msg`Dia a dia`, href: () => `${homePath()}#dia-a-dia` },
      { label: msg`Portal`, href: () => `${homePath()}#portal` },
    ],
  },
  {
    title: msg`Projeto`,
    links: [
      { label: msg`Repositório`, href: () => REPOSITORY_URL, external: true },
      { label: msg`Notas da versão`, href: () => RELEASE_URL, external: true },
      {
        label: msg`Como contribuir`,
        href: () => CONTRIBUTING_URL,
        external: true,
      },
      { label: msg`Segurança`, href: () => SECURITY_URL, external: true },
    ],
  },
  {
    title: msg({ message: "Documentação", context: "footer" }),
    links: [
      { label: msg`Guia do usuário`, href: docsUrl },
      { label: msg`Hospedagem`, href: () => DEPLOYMENT_URL, external: true },
      {
        label: msg`Dossiês de validação`,
        href: () => VALIDATION_URL,
        external: true,
      },
    ],
  },
];

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: FooterLink[];
}) {
  const id = useId();
  return (
    <nav aria-labelledby={id}>
      <p id={id} className="text-sm font-medium text-tx">
        {title}
      </p>
      <ul className="mt-3 flex flex-col gap-1">
        {links.map((link) => (
          <li key={i18n._(link.label)}>
            <a
              href={link.href()}
              {...(link.external ? EXTERNAL : {})}
              className={LINK}
            >
              {i18n._(link.label)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function LandingFooter() {
  const languagesId = useId();
  return (
    <footer className="border-t border-line">
      <Container className="pt-14 pb-8 sm:pt-20 sm:pb-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4 lg:grid-cols-[minmax(0,2.2fr)_repeat(4,minmax(0,1fr))]">
          <div className="col-span-2 max-w-[24rem] space-y-3 text-[0.8125rem] leading-[1.6] text-tx-2 max-lg:order-last sm:col-span-4 lg:col-span-1">
            <p>
              <Trans>
                Capturas do laboratório de demonstração, com nomes e dados
                fictícios.
              </Trans>
            </p>
            <p>
              <Trans>
                Projeto independente, sem vínculo com o ITI, o Inmetro ou
                qualquer organismo de acreditação. Esta página não carrega
                analytics nem scripts de terceiros.
              </Trans>
            </p>
            <p>
              <Trans>
                Código aberto sob a{" "}
                <a
                  href={LICENSE_URL}
                  {...EXTERNAL}
                  className="text-tx underline decoration-line-2 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-tx pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                >
                  licença MIT
                </a>
                .
              </Trans>
            </p>
            <div className="pt-3">
              <ThemeSwitch />
            </div>
          </div>
          {COLUMNS.map((column) => (
            <FooterColumn
              key={i18n._(column.title)}
              title={i18n._(column.title)}
              links={column.links}
            />
          ))}
          <div>
            <p id={languagesId} className="text-sm font-medium text-tx">
              <Trans>Outros idiomas</Trans>
            </p>
            <ul
              aria-labelledby={languagesId}
              className="mt-3 flex flex-col gap-1"
            >
              <LanguageListItems className={LINK} />
            </ul>
          </div>
        </div>
        <p
          aria-hidden
          className="@container mt-16 leading-[0.8] font-medium tracking-[-0.06em] text-tx select-none sm:mt-28"
        >
          <span className="-ml-[0.04em] block text-[17.7cqw] whitespace-nowrap">
            CalibraFácil
          </span>
        </p>
      </Container>
    </footer>
  );
}
