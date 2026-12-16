// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { Bar, BarChart } from "recharts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChartContainer } from "./chart";

describe("ChartContainer", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders before it is measured without a zero-size warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <ChartContainer config={{ value: { label: "Valor" } }}>
        <BarChart data={[{ value: 1 }]}>
          <Bar dataKey="value" />
        </BarChart>
      </ChartContainer>,
    );
    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((message) => message.includes("width("))).toEqual(
      [],
    );
  });
});
