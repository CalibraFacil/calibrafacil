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

const BLEED =
  "[mask-composite:intersect] [mask-image:linear-gradient(to_right,#000_72%,transparent),linear-gradient(to_bottom,#000_70%,transparent)]";

const NARROW_BLEED =
  "max-xl:[mask-image:linear-gradient(to_right,#000_80%,transparent)]";

function DailyCell({
  feature,
  spec,
  frame,
  inset,
  bleed,
  narrowBleed,
  height,
  index,
}: {
  feature: Feature;
  spec: ShotSpec;
  frame: string;
  inset?: string;
  bleed?: boolean;
  narrowBleed?: boolean;
  height: string;
  index: number;
}) {
  return (
    <Cell index={index}>
      <figure className="m-0 flex flex-1 flex-col" data-item={feature.key}>
        <CellMedia
          className={cn(height, bleed && BLEED, narrowBleed && NARROW_BLEED)}
        >
          <div
            className={cn(
              "absolute top-6 overflow-hidden rounded-xl bg-bg ring-1 ring-line sm:top-8",
              frame,
            )}
          >
            <Shot spec={spec} className={inset} imgClassName="max-w-none" />
          </div>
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
        continuation={<Trans>Qualquer registro, pelo teclado</Trans>}
      />
      <CellGroup className="mt-12 sm:mt-16">
        <DailyCell
          feature={lists}
          spec={viewsShot()}
          frame="left-5 w-[1080px] sm:left-8"
          narrowBleed
          height="h-[300px] sm:h-[414px]"
          index={0}
        />
      </CellGroup>
      <CellGroup columns={3} className="mt-4">
        <DailyCell
          feature={home}
          spec={homeShot()}
          frame="left-5 w-[696px] sm:left-8"
          bleed
          height="h-[300px] sm:h-[340px]"
          index={0}
        />
        <DailyCell
          feature={palette}
          spec={paletteShot()}
          frame="left-5 w-[576px] rounded-2xl sm:left-8"
          bleed
          inset="-m-6"
          height="h-[300px] sm:h-[340px]"
          index={1}
        />
        <DailyCell
          feature={inbox}
          spec={inboxShot()}
          frame="left-5 w-[600px] sm:left-8"
          bleed
          height="h-[300px] sm:h-[340px]"
          index={2}
        />
      </CellGroup>
    </Band>
  );
}
