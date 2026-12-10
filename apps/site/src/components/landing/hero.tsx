import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, GithubIcon } from "@hugeicons/core-free-icons";

import { Button } from "@calibra-facil/ui/button";

import { REPOSITORY_URL, RUN_LOCALLY_LABEL, RUN_LOCALLY_URL } from "@/lib/site";

import { Nowrap } from "./citation";
import { Container, EXTERNAL } from "./section";

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate">
      {/* Squared paper behind the headline, faded out before the product. */}
      <div
        aria-hidden
        className="site-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] [mask-image:radial-gradient(ellipse_70%_75%_at_50%_0%,#000_20%,transparent_100%)]"
      />

      <Container className="pt-14 pb-4 sm:pt-20 md:pt-24">
        <div className="mx-auto max-w-[50rem] text-center">
          <p className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border bg-card px-3 py-1 font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-muted-foreground uppercase shadow-xs">
            <span className="whitespace-nowrap text-primary">
              ISO/IEC 17025
            </span>
            <span aria-hidden className="text-foreground/25">
              /
            </span>
            <span>Código aberto</span>
            <span aria-hidden className="text-foreground/25">
              /
            </span>
            <span>Licença MIT</span>
          </p>

          <h1
            id="hero-title"
            className="mt-6 text-[clamp(2.25rem,1.6rem+2.9vw,3.625rem)] max-[379px]:text-[2.125rem] leading-[1.03] font-semibold tracking-[-0.032em] text-foreground"
          >
            {/* "do laboratório" stays together, so a narrow screen does not
                leave "laboratório" alone on its line. */}
            O sistema do{"\u00a0"}laboratório de calibração, do pedido ao
            certificado assinado.
          </h1>

          <p className="mx-auto mt-6 max-w-[36rem] text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-lg">
            Para laboratórios no Brasil acreditados pela Cgcre ou a caminho da{" "}
            <Nowrap>ISO/IEC 17025</Nowrap>. Incerteza conforme o GUM,
            certificados assinados em <Nowrap>ICP-Brasil</Nowrap>, portal do
            cliente e trabalho em campo sem internet.
          </p>

          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button size="xl" render={<a href={RUN_LOCALLY_URL} />}>
              {RUN_LOCALLY_LABEL}
              <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
            </Button>
            <Button
              size="xl"
              variant="outline"
              render={<a href={REPOSITORY_URL} {...EXTERNAL} />}
            >
              <HugeiconsIcon icon={GithubIcon} strokeWidth={1.75} />
              Ver o código no GitHub
            </Button>
          </div>
          <p className="mt-4 font-mono text-xs text-muted-foreground">
            Instalação local com Docker, para a TI avaliar. Não há demonstração
            hospedada nem conta na nuvem.
          </p>
        </div>

        <HeroShot />
      </Container>
    </section>
  );
}

const DESKTOP_WIDTHS = [800, 1200, 1600, 2400];
const MOBILE_WIDTHS = [390, 780];

/** "/hero/dashboard-desktop-dark-800.avif 800w, …" */
function srcSet(
  kind: "desktop" | "mobile",
  scheme: "light" | "dark",
  format: "avif" | "webp",
): string {
  const widths = kind === "desktop" ? DESKTOP_WIDTHS : MOBILE_WIDTHS;
  return widths
    .map(
      (width) =>
        `/hero/dashboard-${kind}-${scheme}-${width}.${format} ${width}w`,
    )
    .join(", ");
}

// The frame is the 1200px column less its gutters and the bench padding on a
// desktop, and 400px at most on a phone.
const DESKTOP_SIZES = "(min-width: 1200px) 1100px, calc(100vw - 4rem)";
const MOBILE_SIZES = "min(calc(100vw - 3rem), 380px)";

// The order of the sources is the order the browser tries them: the form
// factor and the theme first, AVIF before WebP within each.
const SOURCES: {
  media: string;
  kind: "desktop" | "mobile";
  scheme: "light" | "dark";
}[] = [
  {
    media: "(max-width: 767px) and (prefers-color-scheme: dark)",
    kind: "mobile",
    scheme: "dark",
  },
  { media: "(max-width: 767px)", kind: "mobile", scheme: "light" },
  { media: "(prefers-color-scheme: dark)", kind: "desktop", scheme: "dark" },
  { media: "all", kind: "desktop", scheme: "light" },
];

// The captures end at a card edge: the desktop one under the "Em andamento"
// card, the phone one under the third row of the work queue.
const SIZE = {
  desktop: { width: 1600, height: 994 },
  mobile: { width: 390, height: 751 },
} as const;

/**
 * The real product: the lab app's dashboard, captured from the demo
 * laboratory the setup seeds. The picture element picks the form factor, the
 * theme and the width, so the browser downloads exactly one image.
 */
function HeroShot() {
  return (
    <figure className="mx-auto mt-14 max-w-[1120px] sm:mt-16">
      <div className="site-bench mx-auto max-w-[400px] p-2 sm:p-2.5 md:max-w-none">
        <div className="site-window rounded-[calc(var(--radius)+4px)]">
          <picture>
            {SOURCES.flatMap((source) =>
              (["avif", "webp"] as const).map((format) => (
                <source
                  key={`${source.kind}-${source.scheme}-${format}`}
                  type={`image/${format}`}
                  media={source.media}
                  srcSet={srcSet(source.kind, source.scheme, format)}
                  sizes={
                    source.kind === "desktop" ? DESKTOP_SIZES : MOBILE_SIZES
                  }
                  width={SIZE[source.kind].width}
                  height={SIZE[source.kind].height}
                />
              )),
            )}
            <img
              src="/hero/dashboard-desktop-light-1600.webp"
              alt="Painel do sistema do laboratório: calibrações atrasadas, que vencem hoje, em revisão e padrões a vencer; fila de trabalho com prazos; sistema da qualidade (não conformidades, CAPA, competências, proficiência) e decisões de revisão por dia."
              width={SIZE.desktop.width}
              height={SIZE.desktop.height}
              fetchPriority="high"
              draggable={false}
              className="block h-auto w-full"
            />
          </picture>
        </div>
      </div>
      <figcaption className="mt-3 text-center font-mono text-xs text-muted-foreground">
        O painel do laboratório de demonstração que o setup cria. Nomes e dados
        fictícios.
      </figcaption>
    </figure>
  );
}
