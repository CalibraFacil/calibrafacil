// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TableCell } from "./table";
import { EmptyValue, TruncatedText, TwoLineCell } from "./table-cells";

describe("table cells", () => {
  it("EmptyValue shows a dash and reads as 'sem valor'", () => {
    const { container } = render(<EmptyValue />);
    expect(container.textContent).toBe("—sem valor");
    expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe(
      "—",
    );
  });

  it("EmptyValue says what is missing in the column's own words", () => {
    const { container } = render(<EmptyValue label="Não recebida" />);
    expect(container.textContent).toBe("—Não recebida");
  });

  it("EmptyValue takes the empty meaning its table cell declares", () => {
    const { container } = render(
      <table>
        <tbody>
          <tr>
            <TableCell empty="Sem unidade">
              <EmptyValue />
            </TableCell>
            <TableCell empty="Sem unidade">
              <EmptyValue label="Sem e-mail" />
            </TableCell>
          </tr>
        </tbody>
      </table>,
    );
    const cells = container.querySelectorAll("td");
    expect(cells[0]?.textContent).toBe("—Sem unidade");
    expect(cells[1]?.textContent).toBe("—Sem e-mail");
  });

  it("TruncatedText cuts at the shared width scale", () => {
    render(<TruncatedText size="lg">Uma descrição muito longa</TruncatedText>);
    const text = screen.getByText("Uma descrição muito longa");
    expect(text.className).toContain("truncate");
    expect(text.className).toContain("max-w-96");
  });

  it("TwoLineCell renders a primary and a muted secondary line", () => {
    render(<TwoLineCell primary="Paquímetro 150 mm" secondary="PAQ-0042" />);
    expect(screen.getByText("Paquímetro 150 mm").className).toContain(
      "leading-5",
    );
    const secondary = screen.getByText("PAQ-0042");
    expect(secondary.className).toContain("text-muted-foreground");
    expect(secondary.className).toContain("leading-4");
  });
});
