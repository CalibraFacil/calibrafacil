// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
  }: {
    children?: ReactNode;
    className?: string;
  }) => <a className={className}>{children}</a>,
}));
vi.mock("@/features/fleet/queries", () => ({
  usePortalUnits: () => ({ data: undefined }),
}));
vi.mock("@/features/visits/visits-panel", () => ({
  PortalVisitsPanel: () => null,
}));

type CalendarState = {
  data: { data: Array<unknown> } | undefined;
  error: Error | null;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
};

const calendar = vi.hoisted((): { state: CalendarState } => ({
  state: {
    data: undefined,
    error: null,
    isFetching: false,
    refetch: () => Promise.resolve(),
  },
}));
vi.mock("./queries", () => ({
  useCalendarDues: () => calendar.state,
}));

import { CalendarView } from "./calendar-page";

function renderPage() {
  return render(<CalendarView month="2026-12" onMonthChange={() => {}} />);
}

afterEach(() => {
  cleanup();
  calendar.state = {
    data: undefined,
    error: null,
    isFetching: false,
    refetch: () => Promise.resolve(),
  };
});

describe("CalendarView — never claims an empty month it has not loaded", () => {
  it("says 'Nenhum vencimento' only when the month loaded empty", () => {
    calendar.state = { ...calendar.state, data: { data: [] } };
    renderPage();

    expect(screen.getByText(/Nenhum vencimento no mês/)).toBeDefined();
  });

  it("claims nothing in the month line or the day rail while the request is pending", () => {
    renderPage();

    expect(screen.queryByText(/Nenhum vencimento/)).toBeNull();
  });

  it("claims nothing after a failed load, and shows the error with a retry", () => {
    calendar.state = { ...calendar.state, error: new Error("boom") };
    renderPage();

    expect(screen.queryByText(/Nenhum vencimento/)).toBeNull();
    expect(
      screen.getByText("Não foi possível carregar o calendário"),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Tentar novamente" }),
    ).toBeDefined();
  });
});
