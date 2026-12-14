import { z } from "zod";
import { uiText } from "@calibra-facil/shared/ui-text";
import { isCalendarDayKey } from "@calibra-facil/shared/calendar-date";

export const calendarDayInputSchema = z
  .string()
  .trim()
  .refine(
    (value) => isCalendarDayKey(value) || !Number.isNaN(Date.parse(value)),
    uiText("Data inválida"),
  );
