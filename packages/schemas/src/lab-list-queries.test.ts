import { describe, expect, it } from "vitest";
import {
  ListCalibrationRequestsQuerySchema,
  ListJobsQuerySchema,
  ListNonConformancesQuerySchema,
  ListVisitsQuerySchema,
} from "./index";
import { ListServiceOrdersQuerySchema } from "./service-orders";

describe("lab list queries carry no date range", () => {
  const withDates = { dateFrom: "2026-11-01", dateTo: "2026-11-08" };

  it.each([
    ["jobs", ListJobsQuerySchema],
    ["non-conformances", ListNonConformancesQuerySchema],
    ["visits", ListVisitsQuerySchema],
    ["calibration requests", ListCalibrationRequestsQuerySchema],
    ["service orders", ListServiceOrdersQuerySchema],
  ])("%s ignores dateFrom and dateTo", (_name, schema) => {
    const parsed = schema.parse(withDates);
    expect(parsed).not.toHaveProperty("dateFrom");
    expect(parsed).not.toHaveProperty("dateTo");
  });
});
