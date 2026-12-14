import { customType } from "drizzle-orm/pg-core";
import {
  calendarDateFromKey,
  calendarDateKey,
} from "@calibra-facil/shared/calendar-date";

export const calendarDateColumnType = {
  dataType: () => "date",
  toDriver(value: Date): string {
    return calendarDateKey(value);
  },
  fromDriver(value: string | Date): Date {
    const day = driverValueToDay(value);
    if (!day) throw new RangeError(`Invalid calendar date from driver`);
    return day;
  },
};

function driverValueToDay(value: string | Date): Date | null {
  if (typeof value === "string") return calendarDateFromKey(value);
  if (Number.isNaN(value.getTime())) return null;
  if (
    value.getUTCHours() !== 0 &&
    value.getHours() === 0 &&
    value.getMinutes() === 0 &&
    value.getSeconds() === 0 &&
    value.getMilliseconds() === 0
  ) {
    return new Date(
      Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()),
    );
  }
  return calendarDateFromKey(calendarDateKey(value));
}

export const calendarDate = customType<{
  data: Date;
  driverData: string | Date;
}>(calendarDateColumnType);
