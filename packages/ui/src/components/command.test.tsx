// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Command, CommandDialog, CommandInput, CommandList } from "./command";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

afterEach(cleanup);

function Palette() {
  const [open, setOpen] = useState(false);
  return (
    <div
      onKeyDown={(event) => {
        if (event.ctrlKey && event.key === "k") setOpen(true);
      }}
    >
      <button type="button">Clientes</button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput autoFocus placeholder="Buscar" />
          <CommandList />
        </Command>
      </CommandDialog>
    </div>
  );
}

describe("CommandDialog", () => {
  it("gives focus back to where it was when Esc closes a palette opened from the keyboard", async () => {
    render(<Palette />);
    const origin = screen.getByRole("button", { name: "Clientes" });
    origin.focus();

    fireEvent.keyDown(origin, { key: "k", ctrlKey: true });
    const input = await screen.findByPlaceholderText("Buscar");
    await waitFor(() => expect(document.activeElement).toBe(input));

    fireEvent.keyDown(input, { key: "Escape" });

    await waitFor(() => expect(document.activeElement).toBe(origin));
  });
});
