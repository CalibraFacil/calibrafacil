import type { ComponentType, ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon } from "@hugeicons/core-free-icons";

import { cn } from "@calibra-facil/ui/utils";

import { ENGINE_VERSION } from "./calibration-example";
import { Nowrap, keepCitations } from "./citation";
import {
  BudgetMock,
  CertificateMock,
  DesktopMock,
  ExecutionMock,
  PortalMock,
} from "./product-mocks";
import { Container, SectionHeading } from "./section";

type Surface = {
  id: string;
  index: string;
  label: string;
  title: string;
  body: string;
  /** Set under the body, before the points. */
  detail?: ReactNode;
  points: string[];
  Mock: ComponentType;
  /** Runs the illustration the full width of the column, under the text. */
  wide?: boolean;
  /** A line under the illustration. */
  caption?: string;
};

const K = <i className="font-serif">k</i>;
const T = <i className="font-serif">t</i>;

/**
 * How each catalog template gets its coverage factor k. app.test.tsx reads
 * TEMPLATE_REGISTRY and checks every row against its templates, so a template
 * that changes how it sets k fails the test until this text follows.
 */
export const COVERAGE_ROWS: {
  basis: "student-t-95.45" | "student-t-95" | "k2-cg15" | "k2-type-b";
  templates: string[];
  quantity: string;
  k: ReactNode;
  why: ReactNode;
}[] = [
  {
    basis: "student-t-95.45",
    templates: [
      "weighing-instrument",
      "force-indication",
      "frequency-indication",
    ],
    quantity: "Pesagem, força e frequência",
    k: <>{T} de Student, 95,45&nbsp;%</>,
    why: (
      <>
        com os graus de liberdade efetivos do ponto; {K}&nbsp;=&nbsp;2 se a
        repetibilidade for zero
      </>
    ),
  },
  {
    basis: "student-t-95",
    templates: ["volume-glassware"],
    quantity: "Volume",
    k: <>{T} de Student, 95&nbsp;%</>,
    why: "com os graus de liberdade efetivos que o motor calcula",
  },
  {
    basis: "k2-cg15",
    templates: ["electrical-indication"],
    quantity: "Elétrica",
    k: <>{K}&nbsp;=&nbsp;2</>,
    why: (
      <>
        mesmo com o termo Tipo A, como recomenda a{" "}
        <Nowrap>EURAMET cg-15</Nowrap>
      </>
    ),
  },
  {
    basis: "k2-type-b",
    templates: ["humidity-magnus"],
    quantity: "Umidade",
    k: <>{K}&nbsp;=&nbsp;2</>,
    why: "pois todas as entradas são do Tipo B",
  },
];

function CoverageList() {
  return (
    <ul className="mt-4 divide-y rounded-xl border bg-card text-sm">
      {COVERAGE_ROWS.map((row) => (
        <li
          key={row.basis}
          data-coverage={row.basis}
          className="grid gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]"
        >
          <span className="font-medium text-foreground">{row.quantity}</span>
          <span className="text-muted-foreground">
            <span className="text-foreground">{row.k}</span>, {row.why}
          </span>
        </li>
      ))}
    </ul>
  );
}

// Every statement here is what the code does today, with the condition it
// depends on when it has one.
const SURFACES: Surface[] = [
  {
    id: "execucao",
    index: "01",
    label: "Execução",
    title: "Leituras, padrões e ambiente na mesma tela.",
    body: "O técnico executa a calibração pelo método publicado, que define o que registrar e como calcular. Cada leitura fica ligada aos padrões usados e ao registro do equipamento, e as condições ambientais são comparadas com os limites que o laboratório cadastrou.",
    points: [
      "Padrão vencido é recusado na execução e de novo na aprovação",
      "Quando o laboratório registra competências, só recebe a calibração quem tem competência válida para o tipo de instrumento",
      "Condições fora dos limites exigem justificativa para aprovar",
    ],
    Mock: ExecutionMock,
  },
  {
    id: "incerteza",
    index: "02",
    label: "Incerteza",
    title: "O orçamento de incerteza, calculado conforme o GUM.",
    body: "Avaliação dos tipos A e B, entradas correlacionadas e graus de liberdade efetivos por Welch–Satterthwaite. Cada resultado guarda a versão do motor e uma impressão digital SHA-256 das entradas, para ser conferido depois. O fator de abrangência segue o guia de cada método:",
    detail: <CoverageList />,
    points: [
      "Aritmética decimal exata na avaliação das fórmulas",
      "Métodos compilados com verificação dimensional",
      "Dossiê de validação publicado a cada versão do motor",
    ],
    Mock: BudgetMock,
    wide: true,
    caption: `Números calculados pelo motor ${ENGINE_VERSION} com o modelo de instrumento de pesagem do catálogo (EURAMET cg-18). Dados fictícios.`,
  },
  {
    id: "certificado",
    index: "03",
    label: "Certificado",
    title: "Revisão, aprovação e um PDF assinado em ICP-Brasil.",
    body: "O técnico executa e envia para revisão; revisar e aprovar cabem ao administrador ou ao proprietário. Quem executou não aprova o próprio trabalho: num laboratório acreditado a autoaprovação é sempre bloqueada, e nos demais sempre que outra pessoa pode aprovar. A aprovação congela a versão, gera o certificado conforme a ISO/IEC\u00a017025 §7.8 e o assina no padrão PAdES com o certificado A1 do laboratório. Uma mudança depois vira retificação, e a versão anterior fica preservada.",
    points: [
      "Carimbo do tempo (RFC 3161) quando o servidor tem uma ACT configurada",
      "Página pública e QR code que conferem a assinatura e a cadeia, e a revogação pela LCR quando a lista pode ser obtida",
      "Etiqueta de calibração em impressora térmica (ZPL ou TSPL)",
    ],
    Mock: CertificateMock,
  },
  {
    id: "portal",
    index: "04",
    label: "Portal do cliente",
    title: "O cliente acompanha os próprios equipamentos.",
    body: "Cada cliente vê seus instrumentos, vencimentos e certificados, pede calibrações e aprova orçamentos, sem precisar ligar para o laboratório. O portal pode usar o domínio próprio do laboratório, com o nome e o logotipo dele.",
    points: [
      "Vencidos em destaque e os que vencem em até 30 dias",
      "Certificados para baixar e verificar",
      "Solicitações que o laboratório aprova e converte em calibrações",
    ],
    Mock: PortalMock,
  },
  {
    id: "offline",
    index: "05",
    label: "Desktop offline",
    title: "Trabalho em campo, mesmo sem internet.",
    body: "O aplicativo desktop guarda um banco local e uma fila de saída. Sem conexão, o técnico executa as calibrações atribuídas a ele, abre ordens de serviço, cadastra equipamentos e consulta clientes, padrões e métodos. Ao reconectar, a fila sincroniza com o servidor e os conflitos aparecem para resolução.",
    points: [
      "Escopo offline deliberadamente estreito",
      "O resto do sistema segue on-line",
      "Instalador para Windows; macOS e Linux compilam a partir do código",
    ],
    Mock: DesktopMock,
  },
];

export function ProductTour() {
  return (
    <section
      id="produto"
      aria-labelledby="produto-title"
      className="border-t py-20 sm:py-28"
    >
      <Container>
        <SectionHeading
          id="produto-title"
          eyebrow="O produto"
          title="Cada etapa da calibração no mesmo registro."
          lede="Do pedido do cliente ao certificado assinado, o histórico de quem fez o quê fica ligado à calibração, ao equipamento, ao padrão e ao método. As ilustrações abaixo usam as cores, os ícones e os selos de status do sistema, mas são desenhos, não capturas de tela."
        />

        <nav aria-label="Telas do produto" className="mt-10">
          <ol className="flex flex-wrap gap-2">
            {SURFACES.map((surface) => (
              <li key={surface.id}>
                <a
                  href={`#${surface.id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border bg-card px-3.5 text-sm text-foreground shadow-xs transition-colors duration-150 ease-out hover:bg-accent"
                >
                  <span className="font-mono text-xs text-primary tabular-nums">
                    {surface.index}
                  </span>
                  {surface.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-16 space-y-20 sm:mt-20 sm:space-y-28">
          {SURFACES.map((surface, position) => (
            <SurfaceRow
              key={surface.id}
              surface={surface}
              flipped={position % 2 === 1}
            />
          ))}
        </div>
      </Container>
    </section>
  );
}

function SurfaceCopy({ surface }: { surface: Surface }) {
  return (
    <>
      <p className="font-mono text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
        <span className="text-primary tabular-nums">{surface.index}</span>
        <span aria-hidden className="mx-2 text-foreground/25">
          /
        </span>
        {surface.label}
      </p>
      <h3
        id={`${surface.id}-title`}
        className="mt-3 text-2xl leading-tight font-semibold tracking-[-0.02em] text-foreground sm:text-[1.75rem]"
      >
        {keepCitations(surface.title)}
      </h3>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        {keepCitations(surface.body)}
      </p>
      {surface.detail}
    </>
  );
}

function SurfacePoints({
  surface,
  className,
}: {
  surface: Surface;
  className?: string;
}) {
  return (
    <ul className={cn("space-y-2.5", className)}>
      {surface.points.map((point) => (
        <li key={point} className="flex gap-2.5 text-sm text-foreground">
          <HugeiconsIcon
            icon={Tick02Icon}
            strokeWidth={2}
            className="mt-0.5 size-4 shrink-0 text-primary"
          />
          <span>{keepCitations(point)}</span>
        </li>
      ))}
    </ul>
  );
}

function SurfaceMock({ surface }: { surface: Surface }) {
  const { Mock, caption } = surface;
  return (
    <figure className="min-w-0">
      <Mock />
      {caption ? (
        <figcaption className="mt-3 text-center font-mono text-xs text-muted-foreground">
          {keepCitations(caption)}
        </figcaption>
      ) : null}
    </figure>
  );
}

function SurfaceRow({
  surface,
  flipped,
}: {
  surface: Surface;
  flipped: boolean;
}) {
  if (surface.wide) {
    // The hero-grade piece: text across the top, the illustration the full
    // width of the column under it.
    return (
      <article id={surface.id} aria-labelledby={`${surface.id}-title`}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-14">
          <div className="max-w-[44rem]">
            <SurfaceCopy surface={surface} />
          </div>
          <SurfacePoints surface={surface} />
        </div>
        <div className="mt-8 sm:mt-10">
          <SurfaceMock surface={surface} />
        </div>
      </article>
    );
  }

  return (
    <article
      id={surface.id}
      aria-labelledby={`${surface.id}-title`}
      className={cn(
        "grid items-center gap-8 lg:gap-14",
        flipped
          ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
          : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
      )}
    >
      <div className={cn(flipped && "lg:order-2")}>
        <SurfaceCopy surface={surface} />
        <SurfacePoints surface={surface} className="mt-6" />
      </div>
      <div className={cn("min-w-0", flipped && "lg:order-1")}>
        <SurfaceMock surface={surface} />
      </div>
    </article>
  );
}
