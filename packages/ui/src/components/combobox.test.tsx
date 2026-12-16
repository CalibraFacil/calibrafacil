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

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "./combobox";

afterEach(cleanup);

function typeInto(input: HTMLElement, text: string) {
  fireEvent.input(input, { target: { value: text }, inputType: "insertText" });
}

const COUNTRIES = ["Alemanha", "Brasil", "Canadá"];

function CountryField() {
  const [value, setValue] = useState<string | null>("Brasil");
  return (
    <form>
      <Combobox<string>
        items={COUNTRIES}
        value={value}
        onValueChange={(next) => setValue(next)}
      >
        <ComboboxInput aria-label="País" />
        <ComboboxContent>
          <ComboboxEmpty>Nenhum país encontrado</ComboboxEmpty>
          <ComboboxList>
            {(country: string) => (
              <ComboboxItem key={country} value={country}>
                {country}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <p data-testid="value">{value}</p>
    </form>
  );
}

function CustomerSearch({ results }: { results: string[] }) {
  return (
    <Combobox<string> value={null}>
      <ComboboxInput aria-label="Cliente" />
      <ComboboxContent>
        <ComboboxEmpty>Nenhum cliente encontrado</ComboboxEmpty>
        <ComboboxList>
          {results.map((name) => (
            <ComboboxItem key={name} value={name}>
              {name}
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

describe("Combobox", () => {
  it("selects the chosen label on focus so typing replaces it", () => {
    render(<CountryField />);
    const input = screen.getByRole<HTMLInputElement>("combobox", {
      name: "País",
    });

    fireEvent.focus(input);

    expect(input.value).toBe("Brasil");
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("Brasil".length);
    expect(fireEvent.mouseUp(input)).toBe(false);
    expect(fireEvent.mouseUp(input)).toBe(true);
  });

  it("does not let Enter submit the form while the list is open", async () => {
    render(<CountryField />);
    const input = screen.getByRole("combobox", { name: "País" });

    fireEvent.focus(input);
    typeInto(input, "Xyz");
    await waitFor(() =>
      expect(input.getAttribute("aria-expanded")).toBe("true"),
    );

    expect(screen.getByRole("status").textContent).toContain(
      "Nenhum país encontrado",
    );
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    expect(screen.getByTestId("value").textContent).toBe("Brasil");
  });

  it("picks the first match on Enter", async () => {
    render(<CountryField />);
    const input = screen.getByRole("combobox", { name: "País" });

    fireEvent.focus(input);
    typeInto(input, "Alem");
    await screen.findByRole("option", { name: "Alemanha" });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() =>
      expect(screen.getByTestId("value").textContent).toBe("Alemanha"),
    );
  });

  it("hides the empty status when the list shows results", async () => {
    render(<CustomerSearch results={["Metalúrgica Horizonte Azul S.A."]} />);
    const input = screen.getByRole("combobox", { name: "Cliente" });

    typeInto(input, "Metal");
    await screen.findByRole("option", {
      name: "Metalúrgica Horizonte Azul S.A.",
    });

    const empty = document.querySelector('[data-slot="combobox-empty"]');
    expect(empty?.className).toContain(
      "group-has-[[data-slot=combobox-item]]/combobox-popup:hidden",
    );
    expect(empty?.className).not.toContain("group-data-empty");
  });
});
