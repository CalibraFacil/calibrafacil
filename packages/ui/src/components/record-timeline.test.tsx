// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";

import {
  Timeline,
  type TimelineEvent,
  timelineNeedsDensitySwitch,
} from "./record-timeline";

const STATUS_EVENT: TimelineEvent = {
  id: "e1",
  type: "status",
  title: "Calibração CAL-2026-0125 em execução",
  actor: "Tina Técnica",
  meta: "ponto 3/11",
  at: "2026-12-10T17:02:00Z",
  tone: "info",
};

const EVENTS: TimelineEvent[] = [
  STATUS_EVENT,
  {
    id: "e2",
    type: "edited",
    title: "Dados alterados",
    actor: "Ana Administradora",
    at: "2026-12-10T12:00:00Z",
    changes: [{ field: "Local", from: "Prensas 1", to: "Prensas 2" }],
  },
  {
    id: "e3",
    type: "signed",
    title: "Certificado nº 0412/2025 emitido",
    actor: "Rui Revisor",
    at: "2025-12-11T15:00:00Z",
    tone: "ok",
  },
];

describe("Timeline", () => {
  it("is a named ordered list; each event reads its type, actor and a machine-readable time", () => {
    render(<Timeline events={EVENTS} label="Linha do tempo" />);

    const list = screen.getByRole("list", { name: "Linha do tempo" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain("Mudança de status: ");
    expect(items[0]?.textContent).toContain("Tina Técnica");
    expect(items[0]?.querySelector("time")?.getAttribute("dateTime")).toBe(
      "2026-12-10T17:02:00.000Z",
    );
    // Lab time zone (America/Sao_Paulo), whatever the process zone.
    expect(items[0]?.querySelector("time")?.textContent).toBe(
      "10/12/2026, 14:02",
    );
  });

  it("detailed: shows a single change inline as a del/ins pair read as 'de … para …'", () => {
    render(
      <Timeline density="default" events={EVENTS} label="Linha do tempo" />,
    );

    const removed = screen.getByText("Prensas 1").closest("del");
    const added = screen.getByText("Prensas 2").closest("ins");
    expect(removed?.textContent).toBe("de Prensas 1");
    expect(added?.textContent).toBe("para Prensas 2");
  });

  it("detailed: collapses several changes behind 'ver alterações' with aria-expanded", () => {
    render(
      <Timeline
        density="default"
        events={[
          {
            id: "x",
            type: "edited",
            title: "Dados alterados",
            at: "2026-12-10T12:00:00Z",
            changes: [
              { field: "Local", from: "A", to: "B" },
              { field: "Faixa", from: "0–10 bar", to: "0–16 bar" },
            ],
          },
        ]}
        label="Linha do tempo"
      />,
    );

    const toggle = screen.getByRole("button", { name: "ver alterações (2)" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(
      toggle.getAttribute("aria-controls") ?? "",
    );
    expect(panel?.hidden).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel?.hidden).toBe(false);
    expect(panel?.textContent).toContain("Faixa");
  });

  it("groups consecutive events by the laboratory's calendar day under headings", () => {
    render(
      <Timeline
        events={[
          // Newest first. 01:30 UTC on the 11th is still the 10th in São Paulo.
          {
            id: "late",
            type: "comment",
            title: "Comentário",
            at: "2026-12-11T01:30:00Z",
          },
          ...EVENTS,
        ]}
        groupByDay
        label="Linha do tempo"
      />,
    );

    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "10 de dezembro de 2026",
      "11 de dezembro de 2025",
    ]);
    const firstDay = screen.getByRole("list", {
      name: "10 de dezembro de 2026",
    });
    const items = within(firstDay).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    // Grouped events show the time of day only, in the lab's zone.
    expect(items[0]?.querySelector("time")?.textContent).toBe("22:30");
    expect(items[1]?.querySelector("time")?.textContent).toBe("14:02");
  });

  it("writes a single-digit day without a leading zero", () => {
    render(
      <Timeline
        events={[
          {
            id: "d2",
            type: "created",
            title: "Criado",
            at: "2026-12-02T15:00:00Z",
          },
        ]}
        groupByDay
        label="Linha do tempo"
      />,
    );

    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe(
      "2 de dezembro de 2026",
    );
  });

  it("uses the event's own time label and custom formatters", () => {
    render(
      <Timeline
        events={[{ ...STATUS_EVENT, timeLabel: "hoje 14:02" }]}
        formatDay={() => "Hoje"}
        groupByDay
        headingLevel={4}
        label="Linha do tempo"
      />,
    );
    expect(screen.getByRole("heading", { level: 4 }).textContent).toBe("Hoje");
    expect(screen.getByText("hoje 14:02").tagName).toBe("TIME");
  });

  it("compact density: one line per event, time first", () => {
    render(
      <Timeline density="compact" events={EVENTS} label="Últimos eventos" />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.firstElementChild?.querySelector("time")).toBeTruthy();
    expect(items[0]?.textContent).toContain("por Tina Técnica");
  });

  it("renders the empty state without a list", () => {
    render(<Timeline events={[]} label="Linha do tempo" />);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("Nenhum evento registrado.")).toBeTruthy();
  });

  it("rows (the default): one line per event, a tone dot, and the detail expands inline", () => {
    render(<Timeline events={EVENTS} groupByDay label="Linha do tempo" />);

    const rows = document.querySelectorAll<HTMLElement>(
      "[data-slot=timeline-row]",
    );
    expect(rows).toHaveLength(3);
    const first = rows[0];
    if (!first) throw new Error("no first row");
    // A status change hands over: the actor leads, in medium weight.
    const handoff = first?.querySelector("[data-slot=timeline-handoff]");
    expect(handoff?.textContent).toBe("Tina Técnica");
    expect(handoff?.className).toContain("font-medium");
    expect(first?.querySelector("time")?.textContent).toBe("14:02");
    expect(
      first?.querySelector("[data-slot=timeline-dot]")?.className,
    ).toContain("size-1.5");
    // The meta waits behind the row's toggle.
    const toggle = within(first).getByRole("button", {
      name: "Mostrar detalhes",
    });
    const detail = document.getElementById(
      toggle.getAttribute("aria-controls") ?? "",
    );
    expect(detail?.hidden).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(detail?.hidden).toBe(false);
    expect(detail?.textContent).toContain("ponto 3/11");
    // A click on the line itself closes it again.
    fireEvent.click(
      first?.querySelector("[data-slot=timeline-line]") ?? document.body,
    );
    expect(detail?.hidden).toBe(true);
  });

  it("rows: a routine edit keeps a muted title with the actor after it", () => {
    render(<Timeline events={EVENTS} label="Linha do tempo" />);
    const edit = document.querySelectorAll("[data-slot=timeline-row]")[1];
    expect(edit?.querySelector("[data-slot=timeline-handoff]")).toBeNull();
    expect(edit?.textContent).toContain("Dados alterados");
    expect(edit?.textContent).toContain("Ana Administradora");
    expect(screen.getByText("Dados alterados").className).toContain(
      "text-muted-foreground",
    );
  });

  it("names both ends of a handoff: 'Rui → Tina'", () => {
    render(
      <Timeline
        events={[
          {
            id: "r",
            type: "status",
            title: "devolvida para correção",
            actor: "Rui Revisor",
            handoffTo: "Tina Técnica",
            at: "2026-12-10T12:00:00Z",
          },
        ]}
        label="Linha do tempo"
      />,
    );
    const handoff = document.querySelector("[data-slot=timeline-handoff]");
    expect(handoff?.textContent).toBe("Rui Revisor →  para Tina Técnica");
  });

  it("offers Compacto / Detalhado when the caller leaves the density open, and remembers it", () => {
    render(<Timeline events={EVENTS} groupByDay label="Linha do tempo" />);
    const detailed = screen.getByRole("radio", { name: "Detalhado" });
    expect(
      screen.getByRole("radio", { name: "Compacto" }).getAttribute("checked"),
    ).not.toBeNull();
    fireEvent.click(detailed);
    expect(
      document
        .querySelector("[data-slot=timeline]")
        ?.getAttribute("data-density"),
    ).toBe("default");
    expect(localStorage.getItem("calibra.timeline.density")).toBe("default");
    localStorage.removeItem("calibra.timeline.density");
  });

  it("has no switch when at most one event has detail (nothing to switch)", () => {
    // EVENTS[0] has meta and EVENTS[1] changes; EVENTS[2] has neither.
    render(
      <Timeline
        events={[STATUS_EVENT, EVENTS[2] ?? STATUS_EVENT]}
        groupByDay
        label="Uma com detalhe"
      />,
    );
    expect(screen.queryByRole("radio")).toBeNull();
    expect(timelineNeedsDensitySwitch([STATUS_EVENT])).toBe(false);
    expect(timelineNeedsDensitySwitch(EVENTS)).toBe(true);
  });

  it("has no switch when the caller fixes the density", () => {
    render(<Timeline density="compact" events={EVENTS} label="Últimos" />);
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("passes axe grouped and flat", async () => {
    const { container } = render(
      <>
        <Timeline events={EVENTS} label="Plana" />
        <Timeline events={EVENTS} groupByDay label="Agrupada" />
        <Timeline density="default" events={EVENTS} label="Detalhada" />
      </>,
    );
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
