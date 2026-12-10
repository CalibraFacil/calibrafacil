import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  ApiIcon,
  Building03Icon,
  Invoice01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";

import {
  AccreditationSealIcon,
  CalibrationIntervalIcon,
  CalibrationLabelIcon,
  CalibrationMethodIcon,
  ControlChartIcon,
  CorrectiveActionIcon,
  LoadCellIcon,
  MultimeterIcon,
  ProficiencyTestIcon,
  ReferenceStandardIcon,
  ServiceOrderIcon,
  TachometerIcon,
  ThermoHygrometerIcon,
  VolumetricFlaskIcon,
  WeighingScaleIcon,
} from "@calibra-facil/ui/metrology-icons";

import { keepCitations } from "./citation";
import { Container, SectionHeading } from "./section";

/**
 * The platform catalog in packages/method-templates, one entry per template in
 * TEMPLATE_REGISTRY (app.test.tsx keeps the two in step). Every template there
 * is a draft pending metrologist review (`reviewStatus:
 * "draft_pending_revalidation"`): adopting one creates a draft method in the
 * lab, which its metrologist reviews and publishes.
 */
export const FAMILIES: {
  template: string;
  icon: IconSvgElement;
  name: string;
  guide: string;
}[] = [
  {
    template: "weighing-instrument",
    icon: WeighingScaleIcon,
    name: "Instrumentos de pesagem",
    guide: "Balança · EURAMET cg-18",
  },
  {
    template: "force-indication",
    icon: LoadCellIcon,
    name: "Força",
    guide: "Erro de indicação · EURAMET cg-04",
  },
  {
    template: "electrical-indication",
    icon: MultimeterIcon,
    name: "Elétrica",
    guide: "Multímetro, tensão DC · EURAMET cg-15",
  },
  {
    template: "volume-glassware",
    icon: VolumetricFlaskIcon,
    name: "Volume",
    guide: "Vidraria, gravimétrico · EURAMET cg-19",
  },
  {
    template: "humidity-magnus",
    icon: ThermoHygrometerIcon,
    name: "Umidade",
    guide: "Termo-higrômetro, UR · Magnus (WMO\u00a0nº\u00a08)",
  },
  {
    template: "frequency-indication",
    icon: TachometerIcon,
    name: "Frequência",
    guide: "Tacômetro · EA-4/02",
  },
];

// Everything the lab carries besides the calibration. Each item is a module
// that exists in the codebase today.
const MODULES: { icon: IconSvgElement; title: string; body: string }[] = [
  {
    icon: ReferenceStandardIcon,
    title: "Padrões de referência",
    body: "Certificado, validade, status e recall com os certificados impactados.",
  },
  {
    icon: CalibrationIntervalIcon,
    title: "Vencimentos e intervalos",
    body: "Fila do que vence e análise do intervalo de calibração.",
  },
  {
    icon: ServiceOrderIcon,
    title: "Ordens de serviço",
    body: "Avaliação técnica, orçamento com peças, execução, entrega e garantia.",
  },
  {
    icon: CorrectiveActionIcon,
    title: "Não conformidades e CAPA",
    body: "Registro, análise de impacto, ações corretivas e fechamento.",
  },
  {
    icon: ProficiencyTestIcon,
    title: "Ensaios de proficiência",
    body: "Rodadas interlaboratoriais planejadas e registradas.",
  },
  {
    icon: ControlChartIcon,
    title: "Controle estatístico",
    body: "Cartas de controle com padrões de verificação.",
  },
  {
    icon: UserGroupIcon,
    title: "Pessoal e competências",
    body: "Competências por tipo de instrumento, com validade. Com o registro em uso, só recebe a calibração quem tem competência válida.",
  },
  {
    icon: AccreditationSealIcon,
    title: "Metrologia legal",
    body: "Regulamentos do Inmetro, selos de reparo e comprovante de entrega.",
  },
  {
    icon: CalibrationLabelIcon,
    title: "Etiquetas",
    body: "Impressora térmica por USB ou serial, em ZPL ou TSPL.",
  },
  {
    icon: Invoice01Icon,
    title: "Financeiro",
    body: "Contratos, previsão de caixa e integração opcional com Conta Azul.",
  },
  {
    icon: Building03Icon,
    title: "Unidades e grupos",
    body: "Várias unidades do laboratório e grupos de clientes.",
  },
  {
    icon: ApiIcon,
    title: "API e webhooks",
    body: "API pública com chaves por escopo e webhooks assinados.",
  },
];

export function MethodsSection() {
  return (
    <section
      id="metodos"
      aria-labelledby="metodos-title"
      className="border-t py-20 sm:py-28"
    >
      <Container>
        <SectionHeading
          id="metodos-title"
          eyebrow="Métodos e módulos"
          title="Modelos de método por grandeza, e o sistema de gestão em volta."
          lede="O catálogo traz um modelo por grandeza, com o modelo de medição e o orçamento de incerteza tirados de guias citados e compilados com verificação dimensional. Todos são rascunhos: o modelo entra no laboratório como método em rascunho, e o metrologista do laboratório revisa, ajusta e publica. O editor de métodos cria os seus, com versão e publicação."
        />

        <ul className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-4">
          {FAMILIES.map((family) => (
            <li
              key={family.template}
              data-template={family.template}
              className="bg-card p-4 sm:p-5"
            >
              <span className="flex items-start justify-between gap-2">
                <HugeiconsIcon
                  icon={family.icon}
                  className="size-7 text-primary"
                  strokeWidth={1.5}
                />
                <span className="rounded border border-dashed border-foreground/20 px-1.5 py-px font-mono text-[0.6875rem] text-muted-foreground">
                  rascunho
                </span>
              </span>
              <p className="mt-4 text-sm font-semibold text-foreground">
                {family.name}
              </p>
              <p className="mt-0.5 font-mono text-[0.6875rem] text-muted-foreground">
                {keepCitations(family.guide)}
              </p>
            </li>
          ))}
          <li className="col-span-2 bg-card p-4 sm:p-5">
            <HugeiconsIcon
              icon={CalibrationMethodIcon}
              className="size-7 text-primary"
              strokeWidth={1.5}
            />
            <p className="mt-4 text-sm font-semibold text-foreground">
              Seu método
            </p>
            <p className="mt-0.5 font-mono text-[0.6875rem] text-muted-foreground">
              Editor de métodos, com versão e publicação
            </p>
          </li>
        </ul>

        <h3 className="mt-16 text-lg font-semibold tracking-[-0.01em] text-foreground">
          Além da calibração
        </h3>
        <ul className="mt-6 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((module) => (
            <li key={module.title} className="flex gap-3.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-foreground shadow-xs">
                <HugeiconsIcon
                  icon={module.icon}
                  className="size-[1.125rem]"
                  strokeWidth={1.5}
                />
              </span>
              <span>
                <span className="block text-[0.9375rem] font-semibold text-foreground">
                  {module.title}
                </span>
                <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">
                  {module.body}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
