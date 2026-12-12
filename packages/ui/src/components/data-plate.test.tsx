// @vitest-environment jsdom

import { render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";

import { STATUS_TONE } from "../lib/status-tone";
import { DataPlate, DataPlateField, DataPlateStrip } from "./data-plate";

const AXE_OPTIONS = {
  runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
  rules: { "color-contrast": { enabled: false } },
} satisfies axe.RunOptions;

describe("DataPlate", () => {
  it("is a named region whose cells are a definition list of key/value pairs", () => {
    render(
      <DataPlate columns={5} label="Placa do instrumento">
        <DataPlateField label="Tag" mono>
          PAQ-0042
        </DataPlateField>
        <DataPlateField label="Cliente" span={2}>
          Metalúrgica Horizonte Azul S.A.
        </DataPlateField>
      </DataPlate>,
    );

    const plate = screen.getByRole("region", { name: "Placa do instrumento" });
    const terms = within(plate).getAllByRole("term");
    const values = within(plate).getAllByRole("definition");
    expect(terms.map((term) => term.textContent)).toEqual(["Tag", "Cliente"]);
    expect(values.map((value) => value.textContent)).toEqual([
      "PAQ-0042",
      "Metalúrgica Horizonte Azul S.A.",
    ]);
  });

  it("is a coss card surface and keeps the caller's classes (tailwind-merge must not drop the border)", () => {
    render(
      <DataPlate className="mt-2" label="Placa">
        <DataPlateField label="Tag">A</DataPlateField>
      </DataPlate>,
    );
    const plate = screen.getByRole("region");
    expect(plate.tagName).toBe("SECTION");
    expect(plate.getAttribute("data-slot")).toBe("data-plate");
    const classes = plate.className.split(" ");
    expect(classes).toEqual(
      expect.arrayContaining(["border", "rounded-2xl", "bg-card", "mt-2"]),
    );
  });

  it('variant="plain" drops the card chrome but keeps the named section and grid', () => {
    render(
      <DataPlate columns={2} label="Placa" variant="plain">
        <DataPlateField label="Tag">A</DataPlateField>
      </DataPlate>,
    );
    const plate = screen.getByRole("region", { name: "Placa" });
    expect(plate.tagName).toBe("SECTION");
    expect(plate.getAttribute("data-variant")).toBe("plain");
    for (const chrome of [
      "border",
      "rounded-2xl",
      "bg-card",
      "shadow-xs",
      "p-4",
    ]) {
      expect(plate.className.split(" ")).not.toContain(chrome);
    }
    expect(screen.getByRole("term").textContent).toBe("Tag");
  });

  it("labels fields in sentence-case sans, never uppercase mono", () => {
    render(
      <DataPlate label="Placa">
        <DataPlateField label="Nº de série">1A0457712</DataPlateField>
      </DataPlate>,
    );
    const term = screen.getByRole("term");
    expect(term.className).toContain("text-label");
    expect(term.className).not.toContain("uppercase");
    expect(term.className).not.toContain("font-mono");
  });

  it("renders codes in tabular mono and names in sans", () => {
    render(
      <DataPlate label="Placa">
        <DataPlateField label="Nº de série" mono>
          1A0457712
        </DataPlateField>
        <DataPlateField label="Modelo">Wika CPG500</DataPlateField>
      </DataPlate>,
    );

    expect(screen.getByText("1A0457712").className).toContain("font-mono");
    expect(screen.getByText("1A0457712").className).toContain("tabular-nums");
    expect(screen.getByText("Wika CPG500").className).not.toContain(
      "font-mono",
    );
  });

  it("paints a toned value with the status text class and keeps the text", () => {
    render(
      <DataPlate label="Placa">
        <DataPlateField label="Próx. cal." mono tone="warning">
          11/12/2026
        </DataPlateField>
      </DataPlate>,
    );

    expect(screen.getByText("11/12/2026").className).toContain(
      STATUS_TONE.warning.text,
    );
  });

  it("announces an empty value as 'não informado' instead of a bare dash", () => {
    render(
      <DataPlate label="Placa">
        <DataPlateField label="Local">{null}</DataPlateField>
      </DataPlate>,
    );

    expect(screen.getByRole("definition").textContent).toBe("—não informado");
  });

  it("sets the column count and spans through CSS variables", () => {
    render(
      <DataPlate columns={4} label="Placa">
        <DataPlateField label="Cliente" span={2}>
          ACME
        </DataPlateField>
      </DataPlate>,
    );

    const grid = screen.getByRole("region").querySelector("dl");
    expect(grid?.style.getPropertyValue("--plate-cols")).toBe("4");
    const cell = screen.getByText("Cliente").parentElement;
    expect(cell?.style.getPropertyValue("--field-span")).toBe("2");
  });

  it("shows the heading line only when a title, status or stamp is given", () => {
    const { rerender } = render(
      <DataPlate label="Placa">
        <DataPlateField label="Tag">A</DataPlateField>
      </DataPlate>,
    );
    expect(document.querySelector("[data-slot=data-plate-heading]")).toBeNull();

    rerender(
      <DataPlate
        label="Placa"
        stamp={<span>REV. 0</span>}
        status={<span>Emitido</span>}
        title="Certificado nº 0116/2026"
      >
        <DataPlateField label="Tag">A</DataPlateField>
      </DataPlate>,
    );
    const heading = document.querySelector("[data-slot=data-plate-heading]");
    expect(heading?.textContent).toContain("Certificado nº 0116/2026");
    expect(heading?.textContent).toContain("Emitido");
    expect(heading?.textContent).toContain("REV. 0");
  });

  it("passes axe with an icon, heading and wrapped cells", async () => {
    const { container } = render(
      <DataPlate icon={<svg />} label="Placa do padrão" title="MP-2231">
        <DataPlateField label="Validade" mono>
          12/03/2027
        </DataPlateField>
        <DataPlateField label="Rastreável a">RBC</DataPlateField>
      </DataPlate>,
    );
    const results = await axe.run(container, AXE_OPTIONS);
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

describe("DataPlateStrip", () => {
  it("shows values only but keeps each key for screen readers", () => {
    render(
      <DataPlateStrip
        items={[
          { id: "job", label: "Calibração", value: "CAL-2026-0125" },
          { id: "point", label: "Ponto", value: "3/11", emphasis: true },
          { id: "env", label: "Ambiente", value: "20,1 °C", hideOnPhone: true },
        ]}
      />,
    );

    const terms = screen.getAllByRole("term");
    expect(terms.map((term) => term.textContent)).toEqual([
      "Calibração",
      "Ponto",
      "Ambiente",
    ]);
    expect(screen.getByText("20,1 °C").parentElement?.className).toContain(
      "max-sm:hidden",
    );
    expect(terms[0]?.className).toContain("sr-only");
    expect(screen.getByText("3/11").className).toContain("font-semibold");
    // Not the old boxed, uppercase plate: no cell borders, no uppercase.
    const strip = document.querySelector("[data-slot=data-plate-strip]");
    expect(strip?.className).not.toContain("uppercase");
    expect(strip?.querySelector(".border-s")).toBeNull();
  });
});
