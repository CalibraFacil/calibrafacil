import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import {
  CommandIcon,
  InboxIcon,
  LayoutDashboardIcon,
  ListFilterIcon,
} from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";

import { type Feature, FeatureList } from "./feature-list";
import { Container, LEDE, SectionTitle, reveal } from "./section";

function dailyFeatures(): Feature[] {
  return [
    {
      key: "home",
      icon: LayoutDashboardIcon,
      title: t`Um início para cada função`,
      text: t`O técnico vê as próprias calibrações agrupadas pelo prazo; quem atende o cliente vê o progresso de cada solicitação; quem administra vê a carga da equipe na semana.`,
    },
    {
      key: "palette",
      icon: CommandIcon,
      title: t`Qualquer registro a um Ctrl+K`,
      text: t`A paleta de comandos busca em todos os módulos e nas configurações, leva a qualquer página e começa um registro novo. Os atalhos de teclado ficam todos numa folha de referência.`,
    },
    {
      key: "inbox",
      icon: InboxIcon,
      title: t`Uma caixa de entrada para os avisos`,
      text: t`Os avisos de cada pessoa numa página só, com os não lidos, os urgentes e o registro a um clique.`,
    },
    {
      key: "lists",
      icon: ListFilterIcon,
      title: t`Listas que guardam o seu jeito`,
      text: t`Filtros em chips, agrupamento e colunas à escolha, visões salvas só suas ou do laboratório, várias linhas selecionadas de uma vez e a prévia de um registro sem sair da lista.`,
    },
  ];
}

export function DailySection() {
  return (
    <section
      id="dia-a-dia"
      aria-labelledby="dia-a-dia-title"
      className="border-y border-line bg-band"
    >
      <Container className="py-16 sm:py-24">
        <div {...reveal()} className="max-w-[44rem]">
          <SectionTitle id="dia-a-dia-title">
            <Trans>Feito para o trabalho de todo dia</Trans>
          </SectionTitle>
          <p className={cn(LEDE, "mt-4")}>
            <Trans>
              Cada pessoa encontra o que é dela e chega a qualquer registro pelo
              teclado.
            </Trans>
          </p>
        </div>
        <FeatureList
          features={dailyFeatures()}
          className="mt-10 sm:mt-14 lg:grid-cols-2"
        />
      </Container>
    </section>
  );
}
