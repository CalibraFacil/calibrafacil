import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { cn } from "@calibra-facil/ui/utils";

import { REPOSITORY_URL } from "@/lib/site";

import { BODY, Band, EXTERNAL, SectionHead, TEXT_LINK } from "./section";
import { Shot } from "./shot";
import { portalShot } from "./shots";

const ISOLATION_URL = `${REPOSITORY_URL}/blob/main/docs/architecture/org-bound-db.md`;

function facts() {
  return [
    {
      key: "certificates",
      title: t`O cliente baixa os certificados`,
      text: t`Cada instrumento mostra o certificado em vigor, com o PDF e o link de verificação para repassar.`,
    },
    {
      key: "offline",
      title: t`O técnico trabalha sem internet`,
      text: t`No aplicativo desktop, executa as calibrações atribuídas, abre ordens de serviço e cadastra instrumentos. A fila sincroniza ao reconectar.`,
    },
    {
      key: "isolation",
      title: t`Cada laboratório vê só os seus dados`,
      text: t`O próprio banco recusa toda consulta que não informe o laboratório.`,
      link: {
        href: ISOLATION_URL,
        label: t`Como o banco isola os laboratórios`,
      },
    },
  ];
}

export function FieldSection() {
  return (
    <Band id="portal" labelledBy="portal-title">
      <SectionHead
        id="portal-title"
        title={<Trans>O cliente acompanha os próprios instrumentos</Trans>}
      >
        <Trans>
          Ele vê o que venceu, pede a calibração e baixa o certificado, num
          portal com o domínio do laboratório.
        </Trans>
      </SectionHead>
      <div className="c-window mt-10 bg-bg sm:mt-14 sm:max-lg:mx-auto sm:max-lg:w-[680px]">
        <Shot spec={portalShot()} />
      </div>
      <ul className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-12">
        {facts().map((fact) => (
          <li key={fact.key} data-item={fact.key}>
            <h3 className="text-[1.125rem] font-medium tracking-[-0.015em] text-tx">
              {fact.title}
            </h3>
            <p className={cn(BODY, "mt-2 max-w-[34rem]")}>{fact.text}</p>
            {fact.link ? (
              <p className="mt-3 text-[0.9375rem]">
                <a href={fact.link.href} {...EXTERNAL} className={TEXT_LINK}>
                  {fact.link.label}
                </a>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </Band>
  );
}
