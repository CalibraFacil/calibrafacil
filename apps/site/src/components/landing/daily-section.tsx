import { useRef, useState, type KeyboardEvent } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { cn } from "@calibra-facil/ui/utils";

import { BODY, Band, SectionHead } from "./section";
import { Shot, type ShotSpec } from "./shot";
import { appShot, homeShot, inboxShot, paletteShot, viewsShot } from "./shots";

type View = {
  key: string;
  tab: string;
  title: string;
  text: string;
  spec: ShotSpec;
  frame: string;
  inset?: string;
  bleed?: boolean;
};

function views(): View[] {
  return [
    {
      key: "record",
      tab: t`Registro`,
      title: t`Tudo de uma calibração numa página`,
      text: t`Execução, revisão e certificado em etapas, com a próxima ação no topo.`,
      spec: appShot(),
      frame: "w-full max-lg:w-[1100px] max-sm:w-full",
      bleed: true,
    },
    {
      key: "lists",
      tab: t`Listas`,
      title: t`Listas que guardam o seu jeito`,
      text: t`Filtros, agrupamento e colunas à escolha, com visões salvas só suas ou do laboratório.`,
      spec: viewsShot(),
      frame: "w-[1080px]",
    },
    {
      key: "home",
      tab: t`Início`,
      title: t`Um início para cada função`,
      text: t`O técnico vê o que vence primeiro; quem atende, cada solicitação; quem administra, a carga da equipe.`,
      spec: homeShot(),
      frame: "w-[696px]",
    },
    {
      key: "palette",
      tab: t`Busca`,
      title: t`Qualquer registro a um Ctrl+K`,
      text: t`Busca em todos os módulos e configurações, abre qualquer página e começa um registro novo.`,
      spec: paletteShot(),
      frame: "w-[576px]",
      inset: "-m-6",
    },
    {
      key: "inbox",
      tab: t`Avisos`,
      title: t`Uma caixa de entrada para os avisos`,
      text: t`Os avisos de cada pessoa, com o registro a um clique.`,
      spec: inboxShot(),
      frame: "w-[600px]",
    },
  ];
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

export function DailySection() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const items = views();

  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : step === undefined
            ? null
            : (active + step + items.length) % items.length;
    if (next === null) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <Band id="dia-a-dia" labelledBy="dia-a-dia-title">
      <SectionHead
        id="dia-a-dia-title"
        title={<Trans>Feito para o trabalho de todo dia</Trans>}
      />

      <div
        role="tablist"
        aria-label={t`Telas do sistema`}
        onKeyDown={onKeyDown}
        className="mt-10 flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none] sm:mt-14 sm:gap-8"
      >
        {items.map((item, index) => (
          <button
            key={item.key}
            ref={(node) => {
              tabs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`tela-${item.key}-aba`}
            aria-controls={`tela-${item.key}`}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            className={cn(
              "relative h-12 shrink-0 cursor-pointer text-base font-medium text-tx-2 transition-colors duration-150 ease-out outline-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-transparent hover:text-tx focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              index === active && "text-tx after:bg-tx",
            )}
          >
            {item.tab}
          </button>
        ))}
      </div>

      {items.map((item, index) => (
        <div
          key={item.key}
          role="tabpanel"
          id={`tela-${item.key}`}
          aria-labelledby={`tela-${item.key}-aba`}
          hidden={index !== active}
          data-item={item.key}
          className="pt-8"
        >
          <div className="grid gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
            <h3 className="max-w-[26ch] text-xl font-medium tracking-[-0.025em] text-tx sm:text-[1.625rem]">
              {item.title}
            </h3>
            <p className={cn(BODY, "max-w-[34rem]")}>{item.text}</p>
          </div>
          <div
            className={cn(
              "relative mt-8 overflow-hidden rounded-2xl bg-s3 dark:bg-s1",
              item.bleed
                ? "h-[30rem] px-3 pt-3 sm:h-[41rem] sm:px-10 sm:pt-10"
                : "grid h-[24rem] items-center overflow-x-auto p-4 sm:h-[41rem] sm:p-10",
            )}
          >
            <div className={cn("c-window mx-auto shrink-0", item.frame)}>
              <Shot
                spec={item.spec}
                className={item.inset}
                imgClassName="max-w-none"
              />
            </div>
          </div>
        </div>
      ))}
    </Band>
  );
}
