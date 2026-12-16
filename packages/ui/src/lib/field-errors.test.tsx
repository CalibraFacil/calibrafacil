// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("./toast-facade", () => ({ toast: { error: toastError } }));

import { showFieldErrors } from "./field-errors";

afterEach(() => {
  cleanup();
  toastError.mockReset();
});

function NameForm({ field = true }: { field?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      aria-label="Novo cliente"
      onSubmit={(event) => {
        event.preventDefault();
        showFieldErrors(
          event.currentTarget,
          () => setError("Informe o nome"),
          "Revise os campos destacados",
        );
      }}
    >
      {field ? (
        <input
          aria-label="Nome"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "name-error" : undefined}
        />
      ) : null}
      {error && field ? <p id="name-error">{error}</p> : null}
      <button type="submit">Criar cliente</button>
    </form>
  );
}

describe("showFieldErrors", () => {
  it("moves focus to the first invalid field instead of raising a toast", () => {
    render(<NameForm />);
    screen.getByRole("button", { name: "Criar cliente" }).click();

    const name = screen.getByRole("textbox", { name: "Nome" });
    expect(document.activeElement).toBe(name);
    expect(name.getAttribute("aria-describedby")).toBe("name-error");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("falls back to a toast when no field can carry the error", () => {
    render(<NameForm field={false} />);
    screen.getByRole("button", { name: "Criar cliente" }).click();

    expect(toastError).toHaveBeenCalledWith("Revise os campos destacados");
  });
});
