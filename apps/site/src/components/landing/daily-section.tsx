import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { cn } from "@calibra-facil/ui/utils";

import type { Feature } from "./feature-list";
import {
  Band,
  Cell,
  CellCaption,
  CellGroup,
  CellMedia,
  SectionHeading,
} from "./section";
import { Shot, type ShotSpec } from "./shot";
import { homeShot, inboxShot, paletteShot, viewsShot } from "./shots";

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

function Crop({
  spec,
  width,
  className,
}: {
  spec: ShotSpec;
  width: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "absolute top-6 left-5 overflow-hidden rounded-xl bg-bg ring-1 ring-line sm:top-8 sm:left-8",
        width,
        className,
      )}
    >
      <Shot spec={spec} imgClassName="max-w-none" />
    </div>
  );
}

function DailyCell({
  feature,
  spec,
  width,
  height,
  index,
}: {
  feature: Feature;
  spec: ShotSpec;
  width: string;
  height: string;
  index: number;
}) {
  return (
    <Cell index={index}>
      <figure className="m-0 flex flex-1 flex-col" data-item={feature.key}>
        <CellMedia className={height}>
          <Crop spec={spec} width={width} />
        </CellMedia>
        <figcaption className="contents">
          <CellCaption lead={feature.title}>{feature.text}</CellCaption>
        </figcaption>
      </figure>
    </Cell>
  );
}

export function DailySection() {
  const [home, palette, inbox, lists] = dailyFeatures();
  if (!home || !palette || !inbox || !lists) return null;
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
      <CellGroup className="mt-12 sm:mt-16">
        <DailyCell
          feature={lists}
          spec={viewsShot()}
          width="w-[1080px]"
          height="h-[300px] sm:h-[400px]"
          index={0}
        />
      </CellGroup>
      <CellGroup columns={3} className="mt-4">
        <DailyCell
          feature={home}
          spec={homeShot()}
          width="w-[696px]"
          height="h-[300px] sm:h-[340px]"
          index={0}
        />
        <DailyCell
          feature={palette}
          spec={paletteShot()}
          width="w-[624px]"
          height="h-[300px] sm:h-[340px]"
          index={1}
        />
        <DailyCell
          feature={inbox}
          spec={inboxShot()}
          width="w-[600px]"
          height="h-[300px] sm:h-[340px]"
          index={2}
        />
      </CellGroup>
    </Band>
  );
}
