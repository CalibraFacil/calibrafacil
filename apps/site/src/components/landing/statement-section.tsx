import { Trans } from "@lingui/react/macro";
import { CheckIcon } from "lucide-react";

import { WeighingScaleIcon } from "@calibra-facil/ui/metrology-icons";
import { cn } from "@calibra-facil/ui/utils";

import { BUDGET_POINT } from "./calibration-example";
import { formatUncertaintyMg } from "./report-format";
import { Container } from "./section";

const OBJECT = "ml-[0.02em] inline-block h-[0.86em] align-[-0.1em]";

function InlineWeight() {
  return (
    <span aria-hidden className={cn(OBJECT, "w-[0.86em]")}>
      <WeighingScaleIcon strokeWidth={1.75} className="size-full" />
    </span>
  );
}

function InlineApproval() {
  return (
    <span
      aria-hidden
      className={cn(
        OBJECT,
        "w-[0.86em] rounded-full bg-ok text-bg [&_svg]:size-full [&_svg]:p-[22%]",
      )}
    >
      <CheckIcon strokeWidth={3} />
    </span>
  );
}

function InlineCode() {
  return (
    <span
      aria-hidden
      className={cn(OBJECT, "w-[0.86em] rounded-[0.08em] bg-white p-[0.07em]")}
    >
      <img
        src="/objects/qr.webp"
        alt=""
        aria-hidden="true"
        width={330}
        height={330}
        loading="lazy"
        className="size-full [image-rendering:pixelated]"
      />
    </span>
  );
}

export function StatementSection() {
  const expanded = formatUncertaintyMg(BUDGET_POINT.expanded);
  return (
    <section id="como-funciona" aria-labelledby="como-funciona-texto">
      <Container className="py-24 sm:py-36 lg:py-48">
        <p
          id="como-funciona-texto"
          className="max-w-[22ch] text-[clamp(2.125rem,1.2rem+4vw,4.75rem)] leading-[1.06] font-medium tracking-[-0.045em] text-tx [text-wrap:pretty]"
        >
          <Trans>
            O pedido entra. A balança é lida cinco vezes com cada{" "}
            <span className="whitespace-nowrap">
              peso <InlineWeight />,
            </span>{" "}
            o motor chega a{" "}
            <span className="whitespace-nowrap text-signal tabular-nums">
              ±{expanded} mg
            </span>
            , a revisão{" "}
            <span className="whitespace-nowrap">
              aprova <InlineApproval />
            </span>{" "}
            e o cliente confere o{" "}
            <span className="whitespace-nowrap">
              certificado <InlineCode />
            </span>{" "}
            pelo celular.
          </Trans>
        </p>
      </Container>
    </section>
  );
}
