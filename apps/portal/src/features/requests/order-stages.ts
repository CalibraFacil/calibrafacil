import type { Stage, StageState } from "@calibra-facil/ui/stage-tracker";
import type { CalibrationRequestStatus } from "@calibra-facil/schemas/machines";
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

/**
 * Pedidos: a calibration request and a service order read as one kind of
 * thing to the customer, a "pedido" that moves through the same stages:
 *
 *   Recebido → Em avaliação → Orçamento → Em calibração → Certificado emitido → Entregue
 *
 * Each machine maps onto the stages it really has, and only those. A
 * calibration request has no quote and the portal is never told when its
 * instruments go back (delivery belongs to the lab's service order, and the
 * API has no request ↔ order link), so its track is four stages. A service
 * order is a repair that may end without a certificate, so its fifth stage is
 * "Pronto" (ready for pickup), its real state. Nothing here invents a stage
 * the machine did not reach: a past stage is "done" only because the machine
 * cannot get past it otherwise.
 *
 * Pure and unit-tested (`order-stages.test.ts`).
 */

type OrderStageId =
  | "received"
  | "evaluation"
  | "quote"
  | "work"
  | "issued"
  | "delivered";

/** Where a pedido stands, in the customer's words (the C1 status card). */
export type OrderStatusSummary = {
  /** The state as the customer would say it ("Aguardando sua aprovação"). */
  title: string;
  /** One sentence: what is happening and who acts next. */
  explanation: string;
  tone: SignalTone;
  /** Who has to act now. */
  owner: "you" | "lab" | "none";
  /** The pedido reached its end (delivered, certificates issued, refused…). */
  finished: boolean;
};

type StageDef = { id: OrderStageId; label: string };

const REQUEST_STAGES: ReadonlyArray<StageDef> = [
  { id: "received", label: "Recebido" },
  { id: "evaluation", label: "Em avaliação" },
  { id: "work", label: "Em calibração" },
  { id: "issued", label: "Certificado emitido" },
];

function serviceOrderStageDefs(withQuote: boolean): ReadonlyArray<StageDef> {
  return [
    { id: "received", label: "Recebido" },
    { id: "evaluation", label: "Em avaliação" },
    ...(withQuote ? [{ id: "quote" as const, label: "Orçamento" }] : []),
    { id: "work", label: "Em serviço" },
    { id: "issued", label: "Pronto" },
    { id: "delivered", label: "Entregue" },
  ];
}

/**
 * The stages with the one at `currentId` marked: earlier ones done, later
 * ones to do. `currentId: null` marks every stage done (the pedido ended).
 */
function track(
  defs: ReadonlyArray<StageDef>,
  currentId: OrderStageId | null,
  current: { state?: StageState; detail?: string; reason?: string } = {},
): Array<Stage> {
  const index =
    currentId === null
      ? defs.length
      : defs.findIndex((def) => def.id === currentId);
  // A stage this track does not have (a service order without a quote)
  // falls to the next one it has.
  const at = index === -1 ? 0 : index;
  return defs.map((def, position) => {
    if (position < at) return { ...def, state: "done" };
    if (position > at) return { ...def, state: "todo" };
    return {
      ...def,
      state: current.state ?? "current",
      ...(current.detail ? { detail: current.detail } : {}),
      ...(current.reason ? { reason: current.reason } : {}),
    };
  });
}

// ---------------------------------------------------------------------------
// Calibration requests
// ---------------------------------------------------------------------------

/** A converted item's calibration, as the request detail returns it. */
export type ConvertedJob = { status: string | null };

/** Statuses of a calibration whose certificate is issued (the current one or one later rectified). */
const CERTIFICATE_ISSUED = new Set(["APPROVED", "SUPERSEDED"]);

/**
 * What the request's calibrations say, once it became calibrations. Only the
 * detail carries them (`items[].convertedJobStatus`); the list does not.
 * A canceled calibration counts for neither side.
 */
export function convertedProgress(jobs: ReadonlyArray<ConvertedJob>): {
  issued: number;
  total: number;
} {
  const live = jobs.filter(
    (job) => job.status !== null && job.status !== "CANCELED",
  );
  return {
    issued: live.filter((job) => CERTIFICATE_ISSUED.has(job.status ?? ""))
      .length,
    total: live.length,
  };
}

function requestWorkDetail(jobs: ReadonlyArray<ConvertedJob>) {
  const { issued, total } = convertedProgress(jobs);
  if (total === 0) return "Calibrações abertas no laboratório";
  return issued === 0
    ? `${total === 1 ? "1 calibração" : `${total} calibrações`} em andamento`
    : `${issued} de ${total} certificados emitidos`;
}

/**
 * A converted request read without its calibrations (Pedidos, Início): the
 * conversion is the request's final state, and the lists carry no job
 * progress, so it reads as handed over, not as "Em calibração" forever. Its
 * last stage names the hand-over instead of claiming certificates.
 */
const REQUEST_HANDED_OVER_STAGES: ReadonlyArray<StageDef> = [
  { id: "received", label: "Recebido" },
  { id: "evaluation", label: "Em avaliação" },
  { id: "work", label: "Convertida em calibração" },
];

const REQUEST_HANDED_OVER_SUMMARY: OrderStatusSummary = {
  title: "Convertida em calibração",
  explanation:
    "O laboratório abriu as calibrações deste pedido. Abra o pedido para ver o andamento de cada instrumento.",
  tone: "neutral",
  owner: "none",
  finished: true,
};

/**
 * The stages of a calibration request. `jobs` are the converted items'
 * calibrations (detail page), the only place a converted request shows live
 * progress; without them (list, Início) it reads as handed over
 * ({@link REQUEST_HANDED_OVER_STAGES}).
 */
export function requestStages(
  status: CalibrationRequestStatus,
  jobs?: ReadonlyArray<ConvertedJob>,
): Array<Stage> {
  switch (status) {
    case "PENDING":
      return track(REQUEST_STAGES, "received", {
        detail: "Aguardando análise do laboratório",
      });
    case "UNDER_REVIEW":
      return track(REQUEST_STAGES, "evaluation", {
        detail: "O laboratório está analisando",
      });
    case "APPROVED":
      return track(REQUEST_STAGES, "work", {
        detail: "Aprovada; as calibrações vão ser abertas",
      });
    case "REJECTED":
      return track(REQUEST_STAGES, "evaluation", {
        state: "blocked",
        reason: "Recusada pelo laboratório",
      });
    case "CONVERTED": {
      if (!jobs) return track(REQUEST_HANDED_OVER_STAGES, null);
      const { issued, total } = convertedProgress(jobs);
      if (total > 0 && issued === total) return track(REQUEST_STAGES, null);
      return track(REQUEST_STAGES, "work", {
        detail: requestWorkDetail(jobs),
      });
    }
  }
}

export function requestSummary(
  status: CalibrationRequestStatus,
  jobs?: ReadonlyArray<ConvertedJob>,
): OrderStatusSummary {
  switch (status) {
    case "PENDING":
      return {
        title: "Recebido pelo laboratório",
        explanation:
          "O laboratório ainda vai analisar o pedido. Você recebe um e-mail quando ele for aprovado.",
        tone: "info",
        owner: "lab",
        finished: false,
      };
    case "UNDER_REVIEW":
      return {
        title: "Em avaliação",
        explanation:
          "O laboratório está conferindo os instrumentos e o serviço pedido.",
        tone: "info",
        owner: "lab",
        finished: false,
      };
    case "APPROVED":
      return {
        title: "Aprovado",
        explanation:
          "O laboratório aprovou o pedido e vai abrir as calibrações dos instrumentos.",
        tone: "info",
        owner: "lab",
        finished: false,
      };
    case "REJECTED":
      return {
        title: "Recusado pelo laboratório",
        explanation:
          "Veja o motivo abaixo e envie um novo pedido com os mesmos instrumentos.",
        tone: "critical",
        owner: "you",
        finished: true,
      };
    case "CONVERTED": {
      if (!jobs) return REQUEST_HANDED_OVER_SUMMARY;
      const progress = convertedProgress(jobs);
      if (progress.total > 0 && progress.issued === progress.total)
        return {
          title:
            progress.total === 1
              ? "Certificado emitido"
              : "Certificados emitidos",
          explanation:
            progress.total === 1
              ? "A calibração terminou e o certificado está disponível."
              : `As ${progress.total} calibrações terminaram e os certificados estão disponíveis.`,
          tone: "ok",
          owner: "none",
          finished: true,
        };
      return {
        title: "Em calibração",
        explanation:
          progress.issued > 0
            ? `${progress.issued} de ${progress.total} certificados já foram emitidos; os demais instrumentos seguem em calibração.`
            : "Os instrumentos estão na fila de calibração do laboratório.",
        tone: "info",
        owner: "lab",
        finished: false,
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Service orders
// ---------------------------------------------------------------------------

type ServiceOrderPlacement = {
  stage: OrderStageId | null;
  detail?: string;
  blocked?: string;
  summary: OrderStatusSummary;
};

const SO_PLACEMENT: Record<ServiceOrderStatus, ServiceOrderPlacement> = {
  opened: {
    stage: "received",
    detail: "Ordem de serviço aberta",
    summary: {
      title: "Recebido pelo laboratório",
      explanation: "O instrumento deu entrada e aguarda a avaliação técnica.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  warranty_return: {
    stage: "received",
    detail: "Retorno em garantia",
    summary: {
      title: "Recebido em garantia",
      explanation:
        "O instrumento voltou dentro da garantia e aguarda a avaliação técnica.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  awaiting_tech_evaluation: {
    stage: "evaluation",
    detail: "Na fila de avaliação",
    summary: {
      title: "Aguardando avaliação",
      explanation: "O instrumento está na fila para a avaliação técnica.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  under_evaluation: {
    stage: "evaluation",
    detail: "Em avaliação técnica",
    summary: {
      title: "Em avaliação",
      explanation:
        "O técnico está avaliando o instrumento para propor o serviço.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  awaiting_quote_approval: {
    stage: "quote",
    detail: "Aguardando sua aprovação",
    summary: {
      title: "Aguardando sua aprovação",
      explanation:
        "O orçamento está pronto. O serviço começa depois que você aprovar.",
      tone: "warning",
      owner: "you",
      finished: false,
    },
  },
  quote_rejected: {
    stage: "quote",
    blocked: "Orçamento recusado",
    summary: {
      title: "Orçamento recusado",
      explanation:
        "O serviço orçado não vai ser feito. O laboratório combina com você a devolução do instrumento.",
      tone: "critical",
      owner: "lab",
      finished: false,
    },
  },
  quote_approved: {
    stage: "work",
    detail: "Orçamento aprovado; aguardando o início",
    summary: {
      title: "Orçamento aprovado",
      explanation: "O laboratório vai iniciar o serviço aprovado.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  repair_in_progress: {
    stage: "work",
    detail: "Em reparo",
    summary: {
      title: "Em reparo",
      explanation: "O técnico está executando o reparo aprovado.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  awaiting_calibration: {
    stage: "work",
    detail: "Aguardando calibração",
    summary: {
      title: "Aguardando calibração",
      explanation: "O instrumento está na fila de calibração do laboratório.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  calibration_in_progress: {
    stage: "work",
    detail: "Em calibração",
    summary: {
      title: "Em calibração",
      explanation: "O instrumento está sendo calibrado.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  awaiting_final_review: {
    stage: "work",
    detail: "Em revisão final",
    summary: {
      title: "Em revisão final",
      explanation:
        "O serviço terminou e o laboratório faz a conferência final antes de liberar.",
      tone: "info",
      owner: "lab",
      finished: false,
    },
  },
  ready_for_pickup: {
    stage: "issued",
    detail: "Pronto para retirada",
    summary: {
      title: "Pronto para retirada",
      explanation: "O instrumento está liberado e pode ser retirado.",
      tone: "ok",
      owner: "you",
      finished: false,
    },
  },
  delivered: {
    stage: null,
    summary: {
      title: "Entregue",
      explanation: "O instrumento foi devolvido.",
      tone: "ok",
      owner: "none",
      finished: true,
    },
  },
  closed: {
    stage: null,
    summary: {
      title: "Concluído",
      explanation:
        "O instrumento foi devolvido e a ordem de serviço encerrada.",
      tone: "neutral",
      owner: "none",
      finished: true,
    },
  },
  canceled: {
    stage: "received",
    blocked: "Ordem de serviço cancelada",
    summary: {
      title: "Cancelado",
      explanation: "A ordem de serviço foi cancelada pelo laboratório.",
      tone: "neutral",
      owner: "none",
      finished: true,
    },
  },
};

/** A status this build does not know reads as such, never as a plausible stage. */
const UNKNOWN_SO: ServiceOrderPlacement = {
  stage: "received",
  summary: {
    title: "Situação desconhecida",
    explanation: "Atualize a página ou fale com o laboratório.",
    tone: "warning",
    owner: "none",
    finished: false,
  },
};

function placement(status: string): ServiceOrderPlacement {
  const known = SERVICE_ORDER_STATUS.parse(status);
  return known ? SO_PLACEMENT[known] : UNKNOWN_SO;
}

/**
 * The stages of a service order. `withQuote: false` (the detail knows the
 * order never had a quote) drops the Orçamento stage instead of showing it
 * done; the list cannot know, so it keeps the stage.
 */
export function serviceOrderStages(
  status: string,
  { withQuote = true }: { withQuote?: boolean } = {},
): Array<Stage> {
  const place = placement(status);
  const defs = serviceOrderStageDefs(withQuote);
  if (place.stage === "quote" && !withQuote) {
    return track(defs, "work", { detail: place.detail });
  }
  // Canceled: the received stage is done, and the stop shows on the next one.
  if (place.blocked && place.stage === "received") {
    return track(defs, "evaluation", {
      state: "blocked",
      reason: place.blocked,
    });
  }
  return track(
    defs,
    place.stage,
    place.blocked
      ? { state: "blocked", reason: place.blocked }
      : { detail: place.detail },
  );
}

export function serviceOrderSummary(status: string): OrderStatusSummary {
  return placement(status).summary;
}

/**
 * A quote sent while the order is already under way (a repair that found
 * more to do): the service goes on, only what the quote covers waits.
 */
export const MID_JOB_QUOTE_SUMMARY: OrderStatusSummary = {
  title: "Orçamento adicional aguardando sua aprovação",
  explanation:
    "O serviço continua; o que este orçamento cobre só é feito depois que você aprovar.",
  tone: "warning",
  owner: "you",
  finished: false,
};

/** The stage the pedido is on (its current or blocked one), for a list row. */
export function currentStage(stages: ReadonlyArray<Stage>): Stage | undefined {
  return stages.find(
    (stage) => stage.state === "current" || stage.state === "blocked",
  );
}
