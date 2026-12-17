import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { type Feature, FeatureList } from "./feature-list";
import { Band, SectionHeading } from "./section";

function dailyFeatures(): Feature[] {
  return [
    {
      key: "home",
      title: t`Um início para cada função`,
      text: t`O técnico vê as próprias calibrações agrupadas pelo prazo; quem atende o cliente vê o progresso de cada solicitação; quem administra vê a carga da equipe na semana.`,
    },
    {
      key: "palette",
      title: t`Qualquer registro a um Ctrl+K`,
      text: t`A paleta de comandos busca em todos os módulos e nas configurações, leva a qualquer página e começa um registro novo. Os atalhos de teclado ficam todos numa folha de referência.`,
    },
    {
      key: "inbox",
      title: t`Uma caixa de entrada para os avisos`,
      text: t`Os avisos de cada pessoa numa página só, com os não lidos, os urgentes e o registro a um clique.`,
    },
    {
      key: "lists",
      title: t`Listas que guardam o seu jeito`,
      text: t`Filtros em chips, agrupamento e colunas à escolha, visões salvas só suas ou do laboratório, várias linhas selecionadas de uma vez e a prévia de um registro sem sair da lista.`,
    },
  ];
}

export function DailySection() {
  return (
    <Band
      id="dia-a-dia"
      labelledBy="dia-a-dia-title"
      className="border-y border-line bg-band"
    >
      <SectionHeading
        id="dia-a-dia-title"
        title={<Trans>Feito para o trabalho de todo dia</Trans>}
        continuation={
          <Trans>
            Cada pessoa encontra o que é dela e chega a qualquer registro pelo
            teclado
          </Trans>
        }
      />
      <FeatureList features={dailyFeatures()} className="mt-12 sm:mt-16" />
    </Band>
  );
}
