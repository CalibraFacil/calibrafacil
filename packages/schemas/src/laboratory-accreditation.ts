import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  ACCREDITATION_BODY_NAME_MAX_LENGTH,
  ACCREDITATION_NUMBER_MAX_LENGTH,
  accreditationNumberProblem,
  isAccreditationBodyCode,
  type AccreditationBodyCode,
} from "@calibra-facil/shared/accreditation";
import { bodyAllowsMarkOnLabels } from "@calibra-facil/shared/accreditation-marks";

export const ACCREDITATION_SCOPE_LABEL_MAX_LENGTH = 120;

export const ACCREDITATION_MARK_SLOTS = ["mark", "combined"] as const;

export type AccreditationMarkSlot = (typeof ACCREDITATION_MARK_SLOTS)[number];

export function isAccreditationMarkSlot(
  value: unknown,
): value is AccreditationMarkSlot {
  return ACCREDITATION_MARK_SLOTS.some((slot) => slot === value);
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

const calendarDay = z
  .string()
  .trim()
  .nullish()
  .refine(
    (value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value),
    uiText("Data inválida"),
  )
  .transform((value) => value || null);

const bodyCode = z
  .string()
  .trim()
  .refine(
    (value) => isAccreditationBodyCode(value),
    uiText("Organismo de acreditação desconhecido"),
  )
  .transform(
    (value): AccreditationBodyCode =>
      isAccreditationBodyCode(value) ? value : "other",
  );

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export const LaboratoryAccreditationInputSchema = z
  .object({
    bodyCode,
    bodyName: optionalText(ACCREDITATION_BODY_NAME_MAX_LENGTH),
    number: z
      .string()
      .trim()
      .min(1, uiText("Informe o número da acreditação"))
      .max(ACCREDITATION_NUMBER_MAX_LENGTH)
      .refine(
        (value) => accreditationNumberProblem(value) === null,
        uiText(
          "O número de acreditação aceita letras, números, espaços e os separadores . , - / ( ) # :",
        ),
      ),
    scopeLabel: optionalText(ACCREDITATION_SCOPE_LABEL_MAX_LENGTH),
    unitId: z
      .number()
      .int()
      .positive()
      .nullish()
      .transform((v) => v ?? null),
    grantedAt: calendarDay,
    validFrom: calendarDay,
    validUntil: calendarDay,
    active: z.boolean().default(true),
    scopeUrl: optionalText(500).refine(
      (value) => !value || isWebUrl(value),
      uiText("Endereço inválido"),
    ),
    combinedMarkAuthorized: z.boolean().default(false),
    markOnLabels: z.boolean().default(false),
  })
  .refine((value) => value.bodyCode !== "other" || Boolean(value.bodyName), {
    message: uiText("Informe o nome do organismo"),
    path: ["bodyName"],
  })
  .refine(
    (value) =>
      !value.validFrom ||
      !value.validUntil ||
      value.validFrom <= value.validUntil,
    {
      message: uiText("O início da vigência não pode ser posterior ao fim"),
      path: ["validUntil"],
    },
  )
  .refine(
    (value) => !value.markOnLabels || bodyAllowsMarkOnLabels(value.bodyCode),
    {
      message: uiText(
        "Este organismo não permite o símbolo de acreditação nas etiquetas de calibração.",
      ),
      path: ["markOnLabels"],
    },
  );

export type LaboratoryAccreditationInput = z.input<
  typeof LaboratoryAccreditationInputSchema
>;
export type LaboratoryAccreditationValues = z.output<
  typeof LaboratoryAccreditationInputSchema
>;

export const LaboratoryAccreditationOrderSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(50),
});
