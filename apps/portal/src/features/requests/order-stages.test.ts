import { describe, expect, it } from "vitest";
import { SERVICE_ORDER_STATUSES } from "@calibra-facil/shared/service-orders";
import { CALIBRATION_REQUEST_STATUSES } from "@calibra-facil/schemas/machines";

import {
  convertedProgress,
  currentStage,
  requestStages,
  requestSummary,
  serviceOrderStages,
  serviceOrderSummary,
} from "./order-stages";

function states(stages: ReturnType<typeof requestStages>) {
  return stages.map((stage) => `${stage.label}:${stage.state}`);
}

describe("request stages", () => {
  it("has no quote and no delivery stage: the request machine has neither", () => {
    expect(requestStages("PENDING").map((stage) => stage.label)).toEqual([
      "Recebido",
      "Em avaliação",
      "Em calibração",
      "Certificado emitido",
    ]);
  });

  it("marks one stage current for every status but the final conversion", () => {
    for (const status of CALIBRATION_REQUEST_STATUSES) {
      const stages = requestStages(status);
      const active = stages.filter(
        (stage) => stage.state === "current" || stage.state === "blocked",
      );
      expect(active).toHaveLength(status === "CONVERTED" ? 0 : 1);
    }
  });

  it("stops a refused request at the evaluation, with the reason", () => {
    const stage = currentStage(requestStages("REJECTED"));
    expect(stage).toMatchObject({
      label: "Em avaliação",
      state: "blocked",
      reason: "Recusada pelo laboratório",
    });
  });

  it("reads a converted request from its calibrations' states", () => {
    const jobs = [
      { status: "APPROVED" },
      { status: "IN_PROGRESS" },
      { status: "CANCELED" },
    ];
    expect(convertedProgress(jobs)).toEqual({ issued: 1, total: 2 });
    expect(currentStage(requestStages("CONVERTED", jobs))).toMatchObject({
      label: "Em calibração",
      detail: "1 de 2 certificados emitidos",
    });
    expect(requestSummary("CONVERTED", jobs).finished).toBe(false);
  });

  it("finishes a converted request once every certificate is issued", () => {
    const jobs = [{ status: "APPROVED" }, { status: "SUPERSEDED" }];
    expect(states(requestStages("CONVERTED", jobs))).toEqual([
      "Recebido:done",
      "Em avaliação:done",
      "Em calibração:done",
      "Certificado emitido:done",
    ]);
    expect(requestSummary("CONVERTED", jobs)).toMatchObject({
      title: "Certificados emitidos",
      finished: true,
    });
  });

  it("reads a converted request without its calibrations (list, Início) as handed over", () => {
    // The conversion is the request's final state and the list carries no
    // job progress: neither "Em calibração" forever nor invented certificates.
    expect(states(requestStages("CONVERTED"))).toEqual([
      "Recebido:done",
      "Em avaliação:done",
      "Convertida em calibração:done",
    ]);
    expect(currentStage(requestStages("CONVERTED"))).toBeUndefined();
    expect(requestSummary("CONVERTED")).toMatchObject({
      title: "Convertida em calibração",
      owner: "none",
      finished: true,
    });
  });

  it("keeps live progress on the detail, which loads the calibrations", () => {
    expect(
      requestSummary("CONVERTED", [{ status: "IN_PROGRESS" }]),
    ).toMatchObject({ title: "Em calibração", owner: "lab", finished: false });
  });
});

describe("service order stages", () => {
  it("places every status on exactly one stage", () => {
    for (const status of SERVICE_ORDER_STATUSES) {
      const stages = serviceOrderStages(status);
      const active = stages.filter(
        (stage) => stage.state === "current" || stage.state === "blocked",
      );
      const finished = stages.every((stage) => stage.state === "done");
      expect(active.length === 1 || finished).toBe(true);
    }
  });

  it("puts a quote waiting on the customer on the Orçamento stage, owned by them", () => {
    expect(
      currentStage(serviceOrderStages("awaiting_quote_approval")),
    ).toMatchObject({ label: "Orçamento", detail: "Aguardando sua aprovação" });
    expect(serviceOrderSummary("awaiting_quote_approval")).toMatchObject({
      title: "Aguardando sua aprovação",
      owner: "you",
    });
  });

  it("drops the quote stage of an order that never had a quote", () => {
    const stages = serviceOrderStages("repair_in_progress", {
      withQuote: false,
    });
    expect(stages.map((stage) => stage.label)).not.toContain("Orçamento");
    expect(currentStage(stages)?.label).toBe("Em serviço");
  });

  it("marks every stage done once delivered", () => {
    expect(
      serviceOrderStages("delivered").every((stage) => stage.state === "done"),
    ).toBe(true);
  });

  it("calls ready for pickup Pronto, a step the customer acts on", () => {
    expect(currentStage(serviceOrderStages("ready_for_pickup"))?.label).toBe(
      "Pronto",
    );
    expect(serviceOrderSummary("ready_for_pickup").owner).toBe("you");
  });

  it("shows an unknown status as unknown, not as a plausible stage", () => {
    expect(serviceOrderSummary("teleported").title).toBe(
      "Situação desconhecida",
    );
  });
});
