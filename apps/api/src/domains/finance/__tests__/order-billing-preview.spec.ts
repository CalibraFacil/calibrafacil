import { describe, expect, it } from "vitest";
import {
  findQuoteCalibrationOverlaps,
  quoteReviewWarnings,
  serviceOrderOwnLines,
} from "../order-billing-preview";
import { automaticSendOutcomeOf } from "../certificate-issued-send";
import { isNonFinalAutomaticSendOutcome } from "../automatic-send-open-order";

const ORDER = {
  serviceOrderNumber: "OS-1",
  totalApprovedCents: 30_000,
  evaluationFeeApplied: false,
  evaluationFeeCents: 0,
};

describe("serviceOrderOwnLines (what the plan writes and readiness shows)", () => {
  it("charges the quote's items, each with its own total, the quote's total as the own amount", () => {
    expect(
      serviceOrderOwnLines(ORDER, { totalCents: 35_000 }, [
        {
          type: "service",
          description: "Reparo",
          materialId: null,
          quantity: 1,
          unitPriceCents: 30_000,
          totalPriceCents: 30_000,
        },
        {
          type: "part",
          description: "Peça",
          materialId: 9,
          quantity: 2.4,
          unitPriceCents: 2_500,
          totalPriceCents: 5_000,
        },
      ]),
    ).toEqual({
      ownCents: 35_000,
      lines: [
        {
          description: "Reparo",
          materialId: null,
          quantity: 1,
          unitPriceCents: 30_000,
          totalCents: 30_000,
        },
        {
          description: "Peça",
          materialId: 9,
          quantity: 2,
          unitPriceCents: 2_500,
          totalCents: 5_000,
        },
      ],
    });
  });

  it("charges the approved total as one line without items, else the evaluation fee, else nothing", () => {
    expect(serviceOrderOwnLines(ORDER, null, []).lines).toEqual([
      {
        description: "OS OS-1",
        materialId: null,
        quantity: 1,
        unitPriceCents: 30_000,
        totalCents: 30_000,
      },
    ]);
    expect(
      serviceOrderOwnLines(
        {
          ...ORDER,
          totalApprovedCents: 0,
          evaluationFeeApplied: true,
          evaluationFeeCents: 8_000,
        },
        null,
        [],
      ),
    ).toEqual({
      ownCents: 8_000,
      lines: [
        {
          description: "Taxa de avaliacao - OS-1",
          materialId: null,
          quantity: 1,
          unitPriceCents: 8_000,
          totalCents: 8_000,
        },
      ],
    });
    expect(
      serviceOrderOwnLines({ ...ORDER, totalApprovedCents: 0 }, null, []),
    ).toEqual({ ownCents: 0, lines: [] });
  });
});

describe("findQuoteCalibrationOverlaps (a quote item may repeat a calibration)", () => {
  const calibration = {
    jobNumber: "CAL-1",
    serviceName: "Calibração de manômetro",
  };

  it("flags a service item that mentions a calibration, accents and case ignored", () => {
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "service", description: "CALIBRACAO do instrumento" }],
        [calibration],
      ),
    ).toEqual([
      { jobNumber: "CAL-1", quoteDescription: "CALIBRACAO do instrumento" },
    ]);
  });

  it("flags an item containing the calibration's service name, or contained in it", () => {
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "other", description: "Manômetro" }],
        [calibration],
      ),
    ).toHaveLength(1);
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "service", description: "Ensaio de pressão" }],
        [{ jobNumber: "CAL-2", serviceName: "Ensaio de pressão" }],
      ),
    ).toEqual([{ jobNumber: "CAL-2", quoteDescription: "Ensaio de pressão" }]);
  });

  it("flags an item that says aferição, or names the calibrated instrument (its asset's name or model)", () => {
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "service", description: "Aferição do manômetro" }],
        [{ jobNumber: "CAL-4", serviceName: "Ensaio" }],
      ),
    ).toEqual([
      { jobNumber: "CAL-4", quoteDescription: "Aferição do manômetro" },
    ]);
    const paquimetro = {
      jobNumber: "CAL-5",
      serviceName: "Calibração dimensional",
      instrumentNames: ["Paquímetro digital", "MIT-500"],
    };
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "service", description: "Paquímetro digital 0–150 mm" }],
        [paquimetro],
      ),
    ).toEqual([
      { jobNumber: "CAL-5", quoteDescription: "Paquímetro digital 0–150 mm" },
    ]);
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "other", description: "Serviço no mit-500" }],
        [paquimetro],
      ),
    ).toHaveLength(1);
    // Another instrument's line is not this calibration's.
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "service", description: "Reparo da balança" }],
        [paquimetro],
      ),
    ).toEqual([]);
  });

  it("never flags a repair, maintenance or part line for naming the instrument: only a line that may be its calibration", () => {
    const paquimetro = {
      jobNumber: "CAL-6",
      serviceName: "Calibração dimensional",
      instrumentNames: ["Paquímetro digital", "MIT-500"],
    };
    expect(
      findQuoteCalibrationOverlaps(
        [
          { type: "service", description: "Reparo do paquímetro digital" },
          { type: "service", description: "Conserto do MIT-500" },
          {
            type: "other",
            description: "Manutenção preventiva paquímetro digital",
          },
          { type: "service", description: "Ajuste do paquímetro digital" },
          { type: "service", description: "Substituição da bateria MIT-500" },
          {
            type: "part",
            description: "Paquímetro digital (bico de reposição)",
          },
        ],
        [paquimetro],
      ),
    ).toEqual([]);
    // A repair line that says calibration is still flagged by the word.
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "service", description: "Reparo e calibração do paquímetro" }],
        [paquimetro],
      ),
    ).toEqual([
      {
        jobNumber: "CAL-6",
        quoteDescription: "Reparo e calibração do paquímetro",
      },
    ]);
  });

  it("never flags parts, freight, discounts or fees, an unrelated service, or a too-short text", () => {
    expect(
      findQuoteCalibrationOverlaps(
        [
          { type: "part", description: "Kit de calibração" },
          { type: "freight", description: "Frete da calibração" },
          { type: "discount", description: "Desconto calibração" },
          { type: "evaluation_fee", description: "Calibração: taxa" },
          { type: "service", description: "Reparo da célula" },
          { type: "service", description: "de" },
        ],
        [calibration],
      ),
    ).toEqual([]);
    expect(
      findQuoteCalibrationOverlaps(
        [{ type: "service", description: "Reparo" }],
        [{ jobNumber: "CAL-3", serviceName: null }],
      ),
    ).toEqual([]);
  });

  it("names every calibration it may repeat in one pt-BR warning", () => {
    expect(
      quoteReviewWarnings([
        { jobNumber: "CAL-1", quoteDescription: "Calibração" },
      ]),
    ).toEqual([
      {
        code: "QUOTE_MAY_INCLUDE_CALIBRATION",
        label:
          'Confira: o orçamento pode já incluir a calibração CAL-1 (item "Calibração"), que a OS também cobra.',
      },
    ]);
    expect(
      quoteReviewWarnings([
        { jobNumber: "CAL-1", quoteDescription: "Calibração" },
        { jobNumber: "CAL-2", quoteDescription: "Calibração" },
      ])[0]?.label,
    ).toBe(
      "Confira: o orçamento pode já incluir as calibrações CAL-1, CAL-2, que a OS também cobra.",
    );
    // A large order: the first ones and how many more, not every number.
    expect(
      quoteReviewWarnings(
        Array.from({ length: 200 }, (_, index) => ({
          jobNumber: `CAL-${index + 1}`,
          quoteDescription: "Calibração conforme lista",
        })),
      )[0]?.label,
    ).toBe(
      "Confira: o orçamento pode já incluir as calibrações CAL-1, CAL-2, CAL-3 e mais 197, que a OS também cobra.",
    );
    expect(quoteReviewWarnings([])).toEqual([]);
  });
});

describe("automaticSendOutcomeOf (the audit row of one automatic send)", () => {
  const base = {
    serviceOrderId: 1,
    billingDocumentId: 7,
    error: null,
  };

  it("reads a written document as sent, telling no ERP and a failed export apart from a failure", () => {
    expect(
      automaticSendOutcomeOf({
        ...base,
        ok: true,
        exportStatus: "exported",
        exportError: null,
      }),
    ).toBe("sent");
    expect(
      automaticSendOutcomeOf({
        ...base,
        ok: true,
        exportStatus: "not_configured",
        exportError: "Nenhuma integração ERP ativa encontrada",
      }),
    ).toBe("sent_without_integration");
    expect(
      automaticSendOutcomeOf({
        ...base,
        ok: true,
        exportStatus: "failed",
        exportError: "ERP fora do ar",
      }),
    ).toBe("sent_export_failed");
  });

  it("reads a deferral as non-final and anything else as failed", () => {
    const refused = { ...base, ok: false, billingDocumentId: null };
    expect(
      automaticSendOutcomeOf({ ...refused, deferred: "order_not_ready" }),
    ).toBe("deferred_order_not_ready");
    expect(
      automaticSendOutcomeOf({ ...refused, deferred: "calibrations_pending" }),
    ).toBe("deferred_calibrations_pending");
    expect(
      automaticSendOutcomeOf({ ...refused, deferred: "review_needed" }),
    ).toBe("skipped_review_needed");
    expect(automaticSendOutcomeOf({ ...refused, deferred: "blocked" })).toBe(
      "deferred_blocked",
    );
    // A transient database error is retried, not final.
    expect(automaticSendOutcomeOf({ ...refused, deferred: "retry" })).toBe(
      "deferred_retry",
    );
    expect(automaticSendOutcomeOf({ ...refused, alreadyBilled: true })).toBe(
      "skipped_already_sent",
    );
    expect(
      automaticSendOutcomeOf({ ...refused, error: "Falha inesperada" }),
    ).toBe("failed");
    // Every deferral is non-final: the order stays open for the cron.
    for (const outcome of [
      "deferred_order_not_ready",
      "deferred_calibrations_pending",
      "skipped_review_needed",
      "deferred_blocked",
      "deferred_retry",
    ] as const) {
      expect(isNonFinalAutomaticSendOutcome(outcome), outcome).toBe(true);
    }
    expect(isNonFinalAutomaticSendOutcome("failed")).toBe(false);
    expect(isNonFinalAutomaticSendOutcome("sent")).toBe(false);
  });
});
