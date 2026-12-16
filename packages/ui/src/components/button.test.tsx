// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./button";

describe("Button", () => {
  it("renders through a native <button> without a Base UI nativeButton error, and through a link as a link", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <>
        <Button render={<button type="button" />}>Voltar</Button>
        <Button render={<a href="/metodos" />}>Métodos</Button>
      </>,
    );
    expect(
      errors.mock.calls.filter((call) =>
        String(call[0]).includes("nativeButton"),
      ),
    ).toEqual([]);
    expect(screen.getByRole("button", { name: "Voltar" }).tagName).toBe(
      "BUTTON",
    );
    expect(screen.getByText("Métodos").closest("a")).not.toBeNull();
    errors.mockRestore();
  });

  it("a disabled button that keeps focus is announced and styled as disabled", () => {
    render(
      <Button disabled focusableWhenDisabled>
        Salvar
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Salvar" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(button.className).toContain("data-disabled:opacity-64");
  });

  it("a loading button is announced as disabled and keeps keyboard focus", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Salvar</Button>);
    const button = screen.getByRole("button", { name: /Salvar/ });
    button.focus();

    rerender(
      <Button onClick={onClick} loading>
        Salvar
      </Button>,
    );

    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(document.activeElement).toBe(button);
    button.click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("REQ-UI-5: an icon-only button is announced by its aria-label", () => {
    render(<Button size="icon" aria-label="Fechar" />);

    expect(screen.getByRole("button", { name: "Fechar" })).toBeTruthy();
  });

  it("REQ-UI-5: every icon size requires an accessible name at the type level", () => {
    const unlabelled = () => (
      <>
        {/* @ts-expect-error */}
        <Button size="icon" />
        {/* @ts-expect-error */}
        <Button size="icon-xs" />
        {/* @ts-expect-error */}
        <Button size="icon-sm" />
        {/* @ts-expect-error */}
        <Button size="icon-lg" />
      </>
    );
    const labelled = () => (
      <>
        <Button size="icon-sm" aria-label="Editar" />
        <Button>Salvar</Button>
        <Button size="sm">Salvar</Button>
      </>
    );

    expect(typeof unlabelled).toBe("function");
    expect(typeof labelled).toBe("function");
  });

  it("REQ-UI-1: a text button keeps its default size classes", () => {
    render(<Button>Salvar</Button>);

    expect(screen.getByRole("button", { name: "Salvar" }).className).toContain(
      "h-9",
    );
  });
});
