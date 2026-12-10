// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FormSection } from "./form-section";

describe("FormSection", () => {
  it("disables every plain control inside when disabled (DOM fieldset)", () => {
    render(
      <FormSection title="Identificação" disabled>
        <button type="button">Plain button</button>
        <input aria-label="Nome" />
      </FormSection>,
    );

    expect(
      screen
        .getByRole("group", { name: "Identificação" })
        .hasAttribute("disabled"),
    ).toBe(true);
    // A control inherits a disabled fieldset through :disabled (its own
    // `disabled` property only reflects its own attribute).
    expect(
      screen.getByRole("button", { name: "Plain button" }).matches(":disabled"),
    ).toBe(true);
    expect(screen.getByLabelText("Nome").matches(":disabled")).toBe(true);
  });

  it("leaves its controls enabled by default", () => {
    render(
      <FormSection title="Identificação">
        <button type="button">Plain button</button>
      </FormSection>,
    );

    expect(
      screen.getByRole("button", { name: "Plain button" }).matches(":disabled"),
    ).toBe(false);
  });
});
