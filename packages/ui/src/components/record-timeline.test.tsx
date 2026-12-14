// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";

import { RecordCommentComposer } from "./record-comment-composer";
import {
  RecordTimeline,
  type TimelineEntry,
  type TimelineEvent,
} from "./record-timeline";

const EVENTS: TimelineEvent[] = [
  {
    id: "e1",
    type: "status",
    title: "enviou para revisão",
    actor: "Tina Técnica",
    meta: "Registrado no aplicativo desktop",
    at: "2026-12-10T17:02:00Z",
    tone: "info",
    position: "#517",
  },
  {
    id: "e2",
    type: "edited",
    title: "alterou o cadastro",
    actor: "Ana Administradora",
    at: "2026-12-10T12:00:00Z",
    changes: [{ field: "Local", from: "Prensas 1", to: "Prensas 2" }],
  },
  {
    id: "e3",
    type: "signed",
    title: "aprovou a calibração",
    actor: "Rui Revisor",
    quote: "Resultados conferidos.",
    at: "2026-12-11T15:00:00Z",
    tone: "ok",
  },
];

const COMMENT: TimelineEntry = {
  kind: "comment",
  id: "c1",
  author: "Tina Técnica",
  body: "O ponto de 100 g foi repetido.",
  at: "2026-12-10T17:14:00Z",
  position: "#518",
};

function rows(list: HTMLElement) {
  return within(list).getAllByRole("listitem");
}

describe("RecordTimeline", () => {
  it("is a named ordered list, oldest first whatever the order it is given", () => {
    render(<RecordTimeline label="Atividade do registro" entries={EVENTS} />);
    const list = screen.getByRole("list", { name: "Atividade do registro" });
    expect(rows(list).map((row) => row.textContent)).toEqual([
      expect.stringContaining("alterou o cadastro"),
      expect.stringContaining("enviou para revisão"),
      expect.stringContaining("aprovou a calibração"),
    ]);
  });

  it("writes every event as actor · what · when, with a machine-readable time and its chain position", () => {
    render(<RecordTimeline label="Atividade" entries={[EVENTS[0]!]} />);
    const row = screen.getByRole("listitem");
    expect(row.querySelector('[data-slot="timeline-actor"]')?.textContent).toBe(
      "Tina Técnica",
    );
    expect(row.querySelector('[data-slot="timeline-title"]')?.textContent).toBe(
      "enviou para revisão",
    );
    expect(row.querySelector("time")?.getAttribute("datetime")).toBe(
      "2026-12-10T17:02:00.000Z",
    );
    expect(within(row).getByText("#517")).toBeTruthy();
    expect(
      within(row).getByText("Registrado no aplicativo desktop"),
    ).toBeTruthy();
  });

  it("quotes the reason and keeps the changes behind one toggle", () => {
    render(<RecordTimeline label="Atividade" entries={EVENTS} />);
    expect(screen.getByText("Resultados conferidos.").tagName).toBe(
      "BLOCKQUOTE",
    );
    const toggle = screen.getByRole("button", { name: "Ver alterações" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Prensas 2").closest("ins")).toBeTruthy();
    expect(screen.getByText("Prensas 1").closest("del")).toBeTruthy();
  });

  it("shows a comment as a card, in its place in time", () => {
    render(<RecordTimeline label="Atividade" entries={[...EVENTS, COMMENT]} />);
    const list = screen.getByRole("list", { name: "Atividade" });
    const comment = rows(list)[2];
    expect(comment?.getAttribute("data-slot")).toBe("timeline-comment");
    expect(
      within(comment!).getByText("O ponto de 100 g foi repetido."),
    ).toBeTruthy();
    expect(within(comment!).getByText("#518")).toBeTruthy();
  });

  it("collapses older entries behind one control when there are many", () => {
    const many: TimelineEvent[] = Array.from({ length: 12 }, (_, index) => ({
      id: `m${index}`,
      title: `evento ${index}`,
      at: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
    }));
    render(<RecordTimeline label="Atividade" entries={many} />);
    const list = screen.getByRole("list", { name: "Atividade" });
    expect(rows(list)).toHaveLength(5);
    expect(within(list).queryByText(/evento 0\b/)).toBeNull();
    expect(within(list).getByText(/evento 11/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Mostrar 7 eventos anteriores" }),
    );
    expect(rows(list)).toHaveLength(12);
  });

  it("says when nothing happened, without a list", () => {
    render(
      <RecordTimeline label="Atividade" entries={[]} empty="Nada ainda." />,
    );
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("Nada ainda.")).toBeTruthy();
  });

  it("takes a heading, or none when the caller has one", () => {
    const { rerender } = render(
      <RecordTimeline label="Atividade" entries={EVENTS} />,
    );
    expect(screen.getByRole("heading", { name: "Atividade" })).toBeTruthy();
    rerender(<RecordTimeline label="Últimos" title={null} entries={EVENTS} />);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByRole("region", { name: "Últimos" })).toBeTruthy();
  });

  it("passes axe with events, a comment and the composer", async () => {
    const { container } = render(
      <RecordTimeline label="Atividade" entries={[...EVENTS, COMMENT]}>
        <RecordCommentComposer pending={false} onSubmit={async () => true} />
      </RecordTimeline>,
    );
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

describe("RecordCommentComposer", () => {
  it("posts the trimmed text with Ctrl+Enter and clears it once posted", async () => {
    const onSubmit = vi.fn(async () => true);
    render(<RecordCommentComposer pending={false} onSubmit={onSubmit} />);
    const box = screen.getByRole("textbox", { name: "Comentário" });
    fireEvent.change(box, { target: { value: "  Conferido.  " } });
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true });
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith("Conferido."));
    await vi.waitFor(() => expect(box).toHaveProperty("value", ""));
  });

  it("will not post an empty comment", () => {
    render(<RecordCommentComposer pending={false} onSubmit={vi.fn()} />);
    expect(
      screen
        .getByRole("button", { name: "Publicar comentário" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
});
