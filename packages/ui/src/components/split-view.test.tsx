// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { SplitView, useListNavigation } from "./split-view";

const IDS = ["CAL-2026-0122", "CAL-2026-0117", "CAL-2026-0123"];

function Queue({
  initial = null,
  onActivate,
  onPeek,
  global = false,
  loop = false,
}: {
  initial?: string | null;
  onActivate?: (id: string) => void;
  onPeek?: (id: string) => void;
  global?: boolean;
  loop?: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(initial);
  const nav = useListNavigation({
    ids: IDS,
    selectedId: selected,
    onSelect: setSelected,
    onActivate,
    onPeek,
    label: "Calibrações em revisão",
    global,
    loop,
  });
  return (
    <SplitView
      aside={<p>Antes de aprovar</p>}
      asideLabel="Decisão"
      detail={
        <div>
          <p data-testid="detail">{selected ?? "nada selecionado"}</p>
          <input aria-label="Comentário" />
        </div>
      }
      detailLabel="Evidências"
      list={
        <ul {...nav.listProps}>
          {IDS.map((id) => (
            <li
              key={id}
              {...nav.getItemProps(id)}
              className={nav.itemClassName(id === selected)}
            >
              {id}
            </li>
          ))}
        </ul>
      }
      listLabel="Fila"
    />
  );
}

const option = (name: string) => screen.getByRole("option", { name });

describe("SplitView", () => {
  it("renders list, detail and aside as named regions", () => {
    render(<Queue />);
    expect(screen.getByRole("region", { name: "Fila" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Evidências" })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "Decisão" })).toBeTruthy();
  });

  it("shows one pane on a phone: the list, or the detail once chosen", () => {
    const { rerender } = render(
      <SplitView detail="D" detailLabel="Detalhe" list="L" listLabel="Lista" />,
    );
    expect(
      screen.getByRole("region", { name: "Lista" }).className,
    ).not.toContain("max-md:hidden");
    rerender(
      <SplitView
        detail="D"
        detailLabel="Detalhe"
        list="L"
        listLabel="Lista"
        mobilePane="detail"
      />,
    );
    expect(screen.getByRole("region", { name: "Lista" }).className).toContain(
      "max-md:hidden",
    );
  });
});

describe("useListNavigation", () => {
  it("is a named listbox with one tab stop (the selected row, else the first)", () => {
    const { unmount } = render(<Queue />);
    const listbox = screen.getByRole("listbox", {
      name: "Calibrações em revisão",
    });
    const tabbable = within(listbox)
      .getAllByRole("option")
      .filter((row) => row.tabIndex === 0);
    expect(tabbable.map((row) => row.textContent)).toEqual(["CAL-2026-0122"]);
    unmount();

    render(<Queue initial="CAL-2026-0123" />);
    expect(option("CAL-2026-0123").tabIndex).toBe(0);
    expect(option("CAL-2026-0123").getAttribute("aria-selected")).toBe("true");
    expect(option("CAL-2026-0122").tabIndex).toBe(-1);
  });

  it("J/K and ↓/↑ move the selection and the focus; it stops at the ends", () => {
    render(<Queue initial="CAL-2026-0122" />);
    option("CAL-2026-0122").focus();

    fireEvent.keyDown(option("CAL-2026-0122"), { key: "j" });
    expect(option("CAL-2026-0117").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(option("CAL-2026-0117"));
    expect(screen.getByTestId("detail").textContent).toBe("CAL-2026-0117");

    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "ArrowDown",
    });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "j" });
    expect(document.activeElement).toBe(option("CAL-2026-0123"));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "k" });
    expect(document.activeElement).toBe(option("CAL-2026-0117"));
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "ArrowUp",
    });
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "ArrowUp",
    });
    expect(document.activeElement).toBe(option("CAL-2026-0122"));
  });

  it("wraps with loop, and Home/End jump", () => {
    render(<Queue initial="CAL-2026-0123" loop />);
    option("CAL-2026-0123").focus();

    fireEvent.keyDown(option("CAL-2026-0123"), { key: "j" });
    expect(document.activeElement).toBe(option("CAL-2026-0122"));
    fireEvent.keyDown(option("CAL-2026-0122"), { key: "End" });
    expect(document.activeElement).toBe(option("CAL-2026-0123"));
    fireEvent.keyDown(option("CAL-2026-0123"), { key: "Home" });
    expect(document.activeElement).toBe(option("CAL-2026-0122"));
  });

  it("Enter activates and Space peeks the focused row", () => {
    const onActivate = vi.fn();
    const onPeek = vi.fn();
    render(
      <Queue initial="CAL-2026-0122" onActivate={onActivate} onPeek={onPeek} />,
    );

    fireEvent.keyDown(option("CAL-2026-0117"), { key: "Enter" });
    expect(onActivate).toHaveBeenCalledWith("CAL-2026-0117");
    expect(option("CAL-2026-0117").getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(option("CAL-2026-0123"), { key: " " });
    expect(onPeek).toHaveBeenCalledWith("CAL-2026-0123");
  });

  it("a click selects the row", () => {
    render(<Queue />);
    fireEvent.click(option("CAL-2026-0117"));
    expect(screen.getByTestId("detail").textContent).toBe("CAL-2026-0117");
  });

  it("ignores keys with modifiers", () => {
    render(<Queue initial="CAL-2026-0122" />);
    fireEvent.keyDown(option("CAL-2026-0122"), { key: "j", ctrlKey: true });
    expect(option("CAL-2026-0122").getAttribute("aria-selected")).toBe("true");
  });

  it("global: J/K move the selection from outside the list but never from a field", () => {
    render(<Queue global initial="CAL-2026-0122" />);

    fireEvent.keyDown(document.body, { key: "j" });
    expect(screen.getByTestId("detail").textContent).toBe("CAL-2026-0117");
    // Focus is not stolen from where the user is.
    expect(document.activeElement).toBe(document.body);

    const field = screen.getByRole("textbox", { name: "Comentário" });
    field.focus();
    fireEvent.keyDown(field, { key: "j" });
    expect(screen.getByTestId("detail").textContent).toBe("CAL-2026-0117");
  });

  it("without global, J/K outside the list do nothing", () => {
    render(<Queue initial="CAL-2026-0122" />);
    fireEvent.keyDown(document.body, { key: "j" });
    expect(screen.getByTestId("detail").textContent).toBe("CAL-2026-0122");
  });

  it("passes axe", async () => {
    const { container } = render(<Queue initial="CAL-2026-0117" />);
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
