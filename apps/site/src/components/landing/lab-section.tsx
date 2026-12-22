import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ACCREDITATION_BODIES } from "@calibra-facil/shared/accreditation";
import { cn } from "@calibra-facil/ui/utils";

import { BODY, Band, SectionHead } from "./section";

type Feature = { key: string; title: string; text: string };

export const NAMED_BODIES = [
  "cgcre",
  "a2la",
  "anab",
  "scc",
  "ema",
  "ukas",
  "dakks",
  "cofrac",
  "enac",
] as const;

function bodyNames(): string {
  return NAMED_BODIES.map(
    (code) => ACCREDITATION_BODIES.find((body) => body.code === code)?.name,
  ).join(", ");
}

function labFeatures(): Feature[] {
  const bodies = bodyNames();
  return [
    {
      key: "languages",
      title: t`Português, inglês, francês e espanhol`,
      text: t`O sistema e o portal do cliente nos quatro idiomas. Cada pessoa escolhe o seu.`,
    },
    {
      key: "certificates",
      title: t`O certificado no idioma do cliente`,
      text: t`Português, inglês, francês canadense ou espanhol, ou francês e inglês no mesmo certificado.`,
    },
    {
      key: "numbers",
      title: t`Números como se escrevem no seu país`,
      text: t`Com a vírgula ou o ponto decimal do idioma, ao digitar e ao ler.`,
    },
    {
      key: "accreditation",
      title: t`Qualquer organismo de acreditação`,
      text: t`${bodies} e outros. O número sai no certificado exatamente como foi registrado.`,
    },
    {
      key: "currency",
      title: t`A moeda e o fuso horário do laboratório`,
      text: t`Preços na moeda do laboratório, sem conversão, e os e-mails agendados saem na hora local do laboratório.`,
    },
    {
      key: "sso",
      title: t`Entrada com a conta da empresa`,
      text: t`Login único (SSO) por OIDC, com o provedor de identidade do laboratório.`,
    },
    {
      key: "erp",
      title: t`No Brasil, Conta Azul e Omie`,
      text: t`Clientes, serviços e cobranças sincronizam com o ERP, só em reais.`,
    },
    {
      key: "nfse",
      title: t`No Brasil, a NFS-e pelo sistema nacional`,
      text: t`A nota sai só depois que uma pessoa confere. Nesta versão, para prestadores do Simples Nacional.`,
    },
  ];
}

export function LabSection() {
  return (
    <Band id="laboratorio" labelledBy="laboratorio-title">
      <SectionHead
        id="laboratorio-title"
        title={<Trans>Para laboratórios no Brasil e fora dele</Trans>}
      />
      <ul className="mt-10 border-b border-line sm:mt-14">
        {labFeatures().map((feature) => (
          <li
            key={feature.key}
            data-item={feature.key}
            className="grid gap-1.5 border-t border-line py-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16 lg:py-6"
          >
            <h3 className="text-xl leading-[1.35] font-medium tracking-[-0.02em] text-tx">
              {feature.title}
            </h3>
            <p className={cn(BODY, "max-w-[44rem]")}>{feature.text}</p>
          </li>
        ))}
      </ul>
    </Band>
  );
}
