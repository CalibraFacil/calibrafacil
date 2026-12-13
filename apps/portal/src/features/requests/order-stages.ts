import { plural, t } from "@lingui/core/macro";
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

function requestStageDefs(): ReadonlyArray<StageDef> {
  return [
    { id: "received", label: t`Recebido` },
    { id: "evaluation", label: t`Em avaliação` },
    { id: "work", label: t`Em calibração` },
    { id: "issued", label: t`Certificado emitido` },
  ];
}

function serviceOrderStageDefs(withQuote: boolean): ReadonlyArray<StageDef> {
  return [
    { id: "received", label: t`Recebido` },
    { id: "evaluation", label: t`Em avaliação` },
    ...(withQuote ? [{ id: "quote" as const, label: t`Orçamento` }] : []),
    { id: "work", label: t`Em serviço` },
    { id: "issued", label: t`Pronto` },
    { id: "delivered", label: t`Entregue` },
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
  if (total === 0) return t`Calibrações abertas no laboratório`;
  return issued === 0
    ? plural(total, {
        0: "0 calibrações em andamento",
        one: "# calibração em andamento",
        other: "# calibrações em andamento",
      })
    : t`${issued} de ${total} certificados emitidos`;
}

/**
 * A converted request read without its calibrations (Pedidos, Início): the
 * conversion is the request's final state, and the lists carry no job
 * progress, so it reads as handed over, not as "Em calibração" forever. Its
 * last stage names the hand-over instead of claiming certificates.
 */
function requestHandedOverStageDefs(): ReadonlyArray<StageDef> {
  return [
    { id: "received", label: t`Recebido` },
    { id: "evaluation", label: t`Em avaliação` },
    { id: "work", label: t`Convertida em calibração` },
  ];
}

function requestHandedOverSummary(): OrderStatusSummary {
  return {
    title: t`Convertida em calibração`,
    explanation: t`O laboratório abriu as calibrações deste pedido. Abra o pedido para ver o andamento de cada instrumento.`,
    tone: "neutral",
    owner: "none",
    finished: true,
  };
}

/**
 * The stages of a calibration request. `jobs` are the converted items'
 * calibrations (detail page), the only place a converted request shows live
 * progress; without them (list, Início) it reads as handed over
 * ({@link requestHandedOverStageDefs}).
 */
export function requestStages(
  status: CalibrationRequestStatus,
  jobs?: ReadonlyArray<ConvertedJob>,
): Array<Stage> {
  switch (status) {
    case "PENDING":
      return track(requestStageDefs(), "received", {
        detail: t`Aguardando análise do laboratório`,
      });
    case "UNDER_REVIEW":
      return track(requestStageDefs(), "evaluation", {
        detail: t`O laboratório está analisando`,
      });
    case "APPROVED":
      return track(requestStageDefs(), "work", {
        detail: t`Aprovada; as calibrações vão ser abertas`,
      });
    case "REJECTED":
      return track(requestStageDefs(), "evaluation", {
        state: "blocked",
        reason: t`Recusada pelo laboratório`,
      });
    case "CONVERTED": {
      if (!jobs) return track(requestHandedOverStageDefs(), null);
      const { issued, total } = convertedProgress(jobs);
      if (total > 0 && issued === total) return track(requestStageDefs(), null);
      return track(requestStageDefs(), "work", {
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
        title: t`Recebido pelo laboratório`,
        explanation: t`O laboratório ainda vai analisar o pedido. Você recebe um e-mail quando ele for aprovado.`,
        tone: "info",
        owner: "lab",
        finished: false,
      };
    case "UNDER_REVIEW":
      return {
        title: t`Em avaliação`,
        explanation: t`O laboratório está conferindo os instrumentos e o serviço pedido.`,
        tone: "info",
        owner: "lab",
        finished: false,
      };
    case "APPROVED":
      return {
        title: t`Aprovado`,
        explanation: t`O laboratório aprovou o pedido e vai abrir as calibrações dos instrumentos.`,
        tone: "info",
        owner: "lab",
        finished: false,
      };
    case "REJECTED":
      return {
        title: t`Recusado pelo laboratório`,
        explanation: t`Veja o motivo abaixo e envie um novo pedido com os mesmos instrumentos.`,
        tone: "critical",
        owner: "you",
        finished: true,
      };
    case "CONVERTED": {
      if (!jobs) return requestHandedOverSummary();
      const progress = convertedProgress(jobs);
      const { issued, total } = progress;
      if (total > 0 && issued === total)
        return {
          title:
            total === 1 ? t`Certificado emitido` : t`Certificados emitidos`,
          explanation:
            total === 1
              ? t`A calibração terminou e o certificado está disponível.`
              : t`As ${total} calibrações terminaram e os certificados estão disponíveis.`,
          tone: "ok",
          owner: "none",
          finished: true,
        };
      return {
        title: t`Em calibração`,
        explanation:
          issued > 0
            ? t`${issued} de ${total} certificados já foram emitidos; os demais instrumentos seguem em calibração.`
            : t`Os instrumentos estão na fila de calibração do laboratório.`,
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

function soPlacements(): Record<ServiceOrderStatus, ServiceOrderPlacement> {
  return {
    opened: {
      stage: "received",
      detail: t`Ordem de serviço aberta`,
      summary: {
        title: t`Recebido pelo laboratório`,
        explanation: t`O instrumento deu entrada e aguarda a avaliação técnica.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    warranty_return: {
      stage: "received",
      detail: t`Retorno em garantia`,
      summary: {
        title: t`Recebido em garantia`,
        explanation: t`O instrumento voltou dentro da garantia e aguarda a avaliação técnica.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    awaiting_tech_evaluation: {
      stage: "evaluation",
      detail: t`Na fila de avaliação`,
      summary: {
        title: t`Aguardando avaliação`,
        explanation: t`O instrumento está na fila para a avaliação técnica.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    under_evaluation: {
      stage: "evaluation",
      detail: t`Em avaliação técnica`,
      summary: {
        title: t`Em avaliação`,
        explanation: t`O técnico está avaliando o instrumento para propor o serviço.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    awaiting_quote_approval: {
      stage: "quote",
      detail: t`Aguardando sua aprovação`,
      summary: {
        title: t`Aguardando sua aprovação`,
        explanation: t`O orçamento está pronto. O serviço começa depois que você aprovar.`,
        tone: "warning",
        owner: "you",
        finished: false,
      },
    },
    quote_rejected: {
      stage: "quote",
      blocked: t`Orçamento recusado`,
      summary: {
        title: t`Orçamento recusado`,
        explanation: t`O serviço orçado não vai ser feito. O laboratório combina com você a devolução do instrumento.`,
        tone: "critical",
        owner: "lab",
        finished: false,
      },
    },
    quote_approved: {
      stage: "work",
      detail: t`Orçamento aprovado; aguardando o início`,
      summary: {
        title: t`Orçamento aprovado`,
        explanation: t`O laboratório vai iniciar o serviço aprovado.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    repair_in_progress: {
      stage: "work",
      detail: t`Em reparo`,
      summary: {
        title: t`Em reparo`,
        explanation: t`O técnico está executando o reparo aprovado.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    awaiting_calibration: {
      stage: "work",
      detail: t`Aguardando calibração`,
      summary: {
        title: t`Aguardando calibração`,
        explanation: t`O instrumento está na fila de calibração do laboratório.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    calibration_in_progress: {
      stage: "work",
      detail: t`Em calibração`,
      summary: {
        title: t`Em calibração`,
        explanation: t`O instrumento está sendo calibrado.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    awaiting_final_review: {
      stage: "work",
      detail: t`Em revisão final`,
      summary: {
        title: t`Em revisão final`,
        explanation: t`O serviço terminou e o laboratório faz a conferência final antes de liberar.`,
        tone: "info",
        owner: "lab",
        finished: false,
      },
    },
    ready_for_pickup: {
      stage: "issued",
      detail: t`Pronto para retirada`,
      summary: {
        title: t`Pronto para retirada`,
        explanation: t`O instrumento está liberado e pode ser retirado.`,
        tone: "ok",
        owner: "you",
        finished: false,
      },
    },
    delivered: {
      stage: null,
      summary: {
        title: t`Entregue`,
        explanation: t`O instrumento foi devolvido.`,
        tone: "ok",
        owner: "none",
        finished: true,
      },
    },
    closed: {
      stage: null,
      summary: {
        title: t`Concluído`,
        explanation: t`O instrumento foi devolvido e a ordem de serviço encerrada.`,
        tone: "neutral",
        owner: "none",
        finished: true,
      },
    },
    canceled: {
      stage: "received",
      blocked: t`Ordem de serviço cancelada`,
      summary: {
        title: t`Cancelado`,
        explanation: t`A ordem de serviço foi cancelada pelo laboratório.`,
        tone: "neutral",
        owner: "none",
        finished: true,
      },
    },
  };
}

/** A status this build does not know reads as such, never as a plausible stage. */
function unknownPlacement(): ServiceOrderPlacement {
  return {
    stage: "received",
    summary: {
      title: t`Situação desconhecida`,
      explanation: t`Atualize a página ou fale com o laboratório.`,
      tone: "warning",
      owner: "none",
      finished: false,
    },
  };
}

function placement(status: string): ServiceOrderPlacement {
  const known = SERVICE_ORDER_STATUS.parse(status);
  return known ? soPlacements()[known] : unknownPlacement();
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
export function midJobQuoteSummary(): OrderStatusSummary {
  return {
    title: t`Orçamento adicional aguardando sua aprovação`,
    explanation: t`O serviço continua; o que este orçamento cobre só é feito depois que você aprovar.`,
    tone: "warning",
    owner: "you",
    finished: false,
  };
}

/** The stage the pedido is on (its current or blocked one), for a list row. */
export function currentStage(stages: ReadonlyArray<Stage>): Stage | undefined {
  return stages.find(
    (stage) => stage.state === "current" || stage.state === "blocked",
  );
}
