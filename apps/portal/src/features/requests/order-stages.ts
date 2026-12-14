import { plural, t } from "@lingui/core/macro";
import type { Stage, StageState } from "@calibra-facil/ui/stage-tracker";
import type { CalibrationRequestStatus } from "@calibra-facil/schemas/machines/calibration-request";
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

type OrderStageId =
  | "received"
  | "evaluation"
  | "quote"
  | "work"
  | "issued"
  | "delivered";

export type OrderStatusSummary = {
  title: string;
  explanation: string;
  tone: SignalTone;
  owner: "you" | "lab" | "none";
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

function track(
  defs: ReadonlyArray<StageDef>,
  currentId: OrderStageId | null,
  current: { state?: StageState; detail?: string; reason?: string } = {},
): Array<Stage> {
  const index =
    currentId === null
      ? defs.length
      : defs.findIndex((def) => def.id === currentId);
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

export type ConvertedJob = { status: string | null };

const CERTIFICATE_ISSUED = new Set(["APPROVED", "SUPERSEDED"]);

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

export function serviceOrderStages(
  status: string,
  { withQuote = true }: { withQuote?: boolean } = {},
): Array<Stage> {
  const place = placement(status);
  const defs = serviceOrderStageDefs(withQuote);
  if (place.stage === "quote" && !withQuote) {
    return track(defs, "work", { detail: place.detail });
  }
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

export function midJobQuoteSummary(): OrderStatusSummary {
  return {
    title: t`Orçamento adicional aguardando sua aprovação`,
    explanation: t`O serviço continua; o que este orçamento cobre só é feito depois que você aprovar.`,
    tone: "warning",
    owner: "you",
    finished: false,
  };
}

export function currentStage(stages: ReadonlyArray<Stage>): Stage | undefined {
  return stages.find(
    (stage) => stage.state === "current" || stage.state === "blocked",
  );
}
