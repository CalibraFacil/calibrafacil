import {
  accreditationBodyName,
  accreditationNumberText,
} from "@calibra-facil/shared/accreditation";
import { bodyAllowsMarkOnLabels } from "@calibra-facil/shared/accreditation-marks";
import { isRecord } from "@calibra-facil/shared/record";

export type LabelAccreditationMark = {
  text: string;
  imageDataUrl: string | null;
};

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function labelAccreditationMark(
  frozenInput: unknown,
): LabelAccreditationMark | null {
  if (!isRecord(frozenInput)) return null;
  const { seal, job } = frozenInput;
  if (!isRecord(seal) || seal.accredited !== true) return null;
  if (!isRecord(job) || !isRecord(job.lab)) return null;
  const accreditations = job.lab.accreditations;
  if (!Array.isArray(accreditations)) return null;
  for (const entry of accreditations) {
    if (!isRecord(entry) || entry.markOnLabels !== true) continue;
    const bodyCode = textOrNull(entry.bodyCode);
    if (!bodyAllowsMarkOnLabels(bodyCode)) continue;
    const fields = {
      accreditationBodyCode: bodyCode,
      accreditationBody: textOrNull(entry.bodyName),
      accreditationNumber: textOrNull(entry.number),
    };
    const number = accreditationNumberText(fields);
    if (!number) continue;
    const body = accreditationBodyName(fields);
    return {
      text: [body, number].filter(Boolean).join(" "),
      imageDataUrl: textOrNull(entry.markImage),
    };
  }
  return null;
}
