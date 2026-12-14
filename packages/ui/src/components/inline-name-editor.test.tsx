// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InlineNameEditor } from "./inline-name-editor";

afterEach(cleanup);

function renderEditor(initialValue = "") {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <InlineNameEditor
      initialValue={initialValue}
      label="Nome"
      submitLabel="Salvar"
      cancelLabel="Cancelar"
      onSubmit={onSubmit}
      onCancel={onCancel}
    />,
  );
  return {
    onSubmit,
    onCancel,
    input: screen.getByRole("textbox", { name: "Nome" }),
  };
}

describe("InlineNameEditor", () => {
  it("focuses the field and saves the trimmed name on Enter", () => {
    const { onSubmit, input } = renderEditor();
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "  Filial Sul " } });
    fireEvent.submit(input.closest("form") ?? input);
    expect(onSubmit).toHaveBeenCalledWith("Filial Sul");
  });

  it("cancels on Escape without saving", () => {
    const { onSubmit, onCancel, input } = renderEditor("Matriz");
    fireEvent.change(input, { target: { value: "Outra" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not save an empty name, and closes when the name did not change", () => {
    const { onSubmit, onCancel, input } = renderEditor("Matriz");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.submit(input.closest("form") ?? input);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "Matriz " } });
    fireEvent.submit(input.closest("form") ?? input);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
