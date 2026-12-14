import { z } from "zod";
import { uiText } from "@calibra-facil/shared/ui-text";
import { isCalendarDayKey } from "@calibra-facil/shared/calendar-date";

/**
 * A date-only field on the wire (a due date, a validity, a calibration day):
 * the day itself, "2026-10-15". An ISO instant from an older client is still
 * accepted; the API reads it as the laboratory's day
 * (`calendarDateFromInput`), never as an instant in the server's zone.
 */
export const calendarDayInputSchema = z
  .string()
  .trim()
  .refine(
    (value) => isCalendarDayKey(value) || !Number.isNaN(Date.parse(value)),
    uiText("Data inválida"),
  );
