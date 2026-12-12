// @vitest-environment jsdom

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { DataPlate, DataPlateField } from "./data-plate";
import { Peek, PeekSection } from "./peek";

function noop() {}

function Harness({
  onOpenRecord = noop,
  onNavigate,
  withReturnFocus = false,
}: {
  onOpenRecord?: () => void;
  onNavigate?: (direction: 1 | -1) => void;
  withReturnFocus?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const other = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button onClick={() => setOpen(true)} type="button">
        Linha 0116/2026
      </button>
      <button ref={other} type="button">
        Linha 0115/2026
      </button>
      <Peek
        actions={<button type="button">Baixar PDF</button>}
        description="Emitido · Conforme"
        onNavigate={onNavigate}
        onOpenChange={setOpen}
        onOpenRecord={onOpenRecord}
        open={open}
        returnFocus={withReturnFocus ? other : undefined}
        title="Certificado nº 0116/2026"
      >
        <DataPlate label="Dados do certificado" variant="plain">
          <DataPlateField label="Cliente">Farmacêutica Ipê</DataPlateField>
        </DataPlate>
        <PeekSection title="Últimos eventos">
          <p>Liberado ao cliente</p>
        </PeekSection>
      </Peek>
    </>
  );
}

async function openFromRow() {
  const row = screen.getByRole("button", { name: "Linha 0116/2026" });
  row.focus();
  fireEvent.click(row);
  const dialog = await screen.findByRole("dialog", {
    name: "Certificado nº 0116/2026",
  });
  await waitFor(() => expect(document.activeElement).toBe(dialog));
  return { row, dialog };
}

describe("Peek", () => {
  it("opens as a named dialog with its header, actions and body, and takes focus on its surface", async () => {
    render(<Harness />);
    const { dialog } = await openFromRow();

    expect(dialog.textContent).toContain("Prévia");
    expect(dialog.textContent).toContain("Emitido · Conforme");
    expect(screen.getByRole("button", { name: "Baixar PDF" })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Últimos eventos" }).textContent,
    ).toContain("Liberado ao cliente");
  });

  it("holds a plain plate, never a card inside the card-shaped drawer", async () => {
    render(<Harness />);
    const { dialog } = await openFromRow();

    const plate = screen.getByRole("region", { name: "Dados do certificado" });
    expect(dialog.contains(plate)).toBe(true);
    expect(plate.getAttribute("data-variant")).toBe("plain");
    expect(dialog.querySelector("[data-slot=card]")).toBeNull();
  });

  it("Enter on the drawer opens the full record", async () => {
    const onOpenRecord = vi.fn();
    render(<Harness onOpenRecord={onOpenRecord} />);
    const { dialog } = await openFromRow();

    fireEvent.keyDown(dialog, { key: "Enter" });
    expect(onOpenRecord).toHaveBeenCalledTimes(1);
  });

  it("Enter on a button inside keeps the button's own action", async () => {
    const onOpenRecord = vi.fn();
    render(<Harness onOpenRecord={onOpenRecord} />);
    await openFromRow();

    fireEvent.keyDown(screen.getByRole("button", { name: "Baixar PDF" }), {
      key: "Enter",
    });
    expect(onOpenRecord).not.toHaveBeenCalled();
  });

  it("J/K and ↓/↑ on the drawer move to the next/previous row", async () => {
    const onNavigate = vi.fn();
    render(<Harness onNavigate={onNavigate} />);
    const { dialog } = await openFromRow();

    fireEvent.keyDown(dialog, { key: "j" });
    fireEvent.keyDown(dialog, { key: "ArrowUp" });
    expect(onNavigate.mock.calls).toEqual([[1], [-1]]);
  });

  it("Space closes and focus returns to the row that opened it", async () => {
    render(<Harness />);
    const { row, dialog } = await openFromRow();

    fireEvent.keyDown(dialog, { key: " " });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(row));
  });

  it("Escape closes; returnFocus sends focus to the row now selected", async () => {
    render(<Harness withReturnFocus />);
    const { dialog } = await openFromRow();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Linha 0115/2026" }),
      ),
    );
  });

  it("is non-modal by default: the list stays usable and no backdrop renders", async () => {
    render(<Harness />);
    await openFromRow();

    expect(document.querySelector("[data-slot=peek-backdrop]")).toBeNull();
    // A click on another row does not dismiss it.
    act(() => {
      fireEvent.pointerDown(
        screen.getByRole("button", { name: "Linha 0115/2026" }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Linha 0115/2026" }));
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("the close button is named and closes the drawer", async () => {
    render(<Harness />);
    await openFromRow();

    fireEvent.click(screen.getByRole("button", { name: "Fechar prévia" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
