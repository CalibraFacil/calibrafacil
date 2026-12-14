import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import {
  BadgeCheckIcon,
  CoinsIcon,
  DecimalsArrowRightIcon,
  FileTextIcon,
  KeyRoundIcon,
  LanguagesIcon,
  PlugIcon,
  ReceiptTextIcon,
} from "lucide-react";

import { ACCREDITATION_BODIES } from "@calibra-facil/shared/accreditation";
import { cn } from "@calibra-facil/ui/utils";

import { type Feature, FeatureList } from "./feature-list";
import { Container, LEDE, SectionTitle, reveal } from "./section";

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
      icon: LanguagesIcon,
      title: t`Português, inglês, francês e espanhol`,
      text: t`O sistema do laboratório e o portal do cliente nos quatro idiomas. Cada pessoa escolhe o seu, e o francês é o do Canadá.`,
    },
    {
      key: "certificates",
      icon: FileTextIcon,
      title: t`O certificado no idioma do cliente`,
      text: t`Português, inglês, francês canadense ou espanhol, também o do México, ou francês e inglês no mesmo certificado. Com o selo da Cgcre, as frases que ela prescreve ficam em português, com a tradução.`,
    },
    {
      key: "numbers",
      icon: DecimalsArrowRightIcon,
      title: t`Números como se escrevem no seu país`,
      text: t`Leituras se digitam e se leem com a vírgula ou o ponto decimal do idioma. Em espanhol, o formato segue a região do navegador.`,
    },
    {
      key: "accreditation",
      icon: BadgeCheckIcon,
      title: t`Qualquer organismo de acreditação`,
      text: t`${bodies} e outros. O número sai no certificado exatamente como foi registrado, e o selo da Cgcre só aparece para os laboratórios que ela acredita.`,
    },
    {
      key: "currency",
      icon: CoinsIcon,
      title: t`A moeda e o fuso horário do laboratório`,
      text: t`Preços e cobranças na moeda do laboratório, sem conversão. Prazos, vencimentos e as datas dos documentos e dos e-mails no fuso dele, e os e-mails agendados saem na hora local do laboratório.`,
    },
    {
      key: "sso",
      icon: KeyRoundIcon,
      title: t`Entrada com a conta da empresa`,
      text: t`Login único (SSO) por OIDC, com o provedor de identidade do laboratório. Numa instalação de um só laboratório, a tela de entrada pode ser um botão só.`,
    },
    {
      key: "erp",
      icon: PlugIcon,
      title: t`No Brasil, Conta Azul e Omie`,
      text: t`Clientes, serviços e cobranças sincronizam com o ERP. Os dois lançam só em reais; para outro ERP, há um conector HTTP genérico.`,
    },
    {
      key: "nfse",
      icon: ReceiptTextIcon,
      title: t`No Brasil, a NFS-e pelo sistema nacional`,
      text: t`A nota de cada cobrança sai pelo sistema nacional só depois que uma pessoa confere, com o DANFSe gerado na hora. Nesta versão, para prestadores do Simples Nacional.`,
    },
  ];
}

export function LabSection() {
  return (
    <section id="laboratorio" aria-labelledby="laboratorio-title">
      <Container className="py-16 sm:py-24">
        <div {...reveal()} className="max-w-[44rem]">
          <SectionTitle id="laboratorio-title">
            <Trans>Para laboratórios no Brasil e fora dele</Trans>
          </SectionTitle>
          <p className={cn(LEDE, "mt-4")}>
            <Trans>
              O sistema e o portal falam a língua da equipe e do cliente, e o
              laboratório escolhe a acreditação, a moeda e o fuso horário.
            </Trans>
          </p>
        </div>
        <FeatureList features={labFeatures()} className="mt-10 sm:mt-14" />
      </Container>
    </section>
  );
}
