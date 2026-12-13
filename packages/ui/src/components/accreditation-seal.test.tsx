// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AccreditationSeal } from "./accreditation-seal";

describe("AccreditationSeal", () => {
  it("REQ-UI-2: renders the canonical seal artwork with the sheen layer inside the hover wrapper", () => {
    const { container } = render(
      <AccreditationSeal accreditationNumber="0123" />,
    );

    const seal = screen.getByRole("img", { name: /CAL 0123/ });
    expect(seal.closest(".accreditation-seal")).not.toBeNull();
    expect(container.querySelector(".seal-sheen")).not.toBeNull();
    expect(seal.getAttribute("width")).toBe("92");
  });

  it("REQ-UI-2: takes the width the caller asks for", () => {
    render(<AccreditationSeal accreditationNumber={null} width={120} />);

    expect(screen.getByRole("img").getAttribute("width")).toBe("120");
  });

  it("#416: another body gets no seal artwork, only its name and the number as stored", () => {
    const { container } = render(
      <AccreditationSeal
        accreditationNumber="7486.01"
        bodyCode="a2la"
        bodyName="A2LA"
      />,
    );

    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector(".accreditation-seal")).toBeNull();
    const mark = container.querySelector('[data-accreditation-mark="text"]');
    expect(mark?.textContent).toContain("A2LA");
    expect(mark?.textContent).toContain("7486.01");
    expect(mark?.textContent).toContain("ISO/IEC 17025");
    expect(mark?.textContent).not.toContain("ABNT");
    expect(mark?.textContent).not.toContain("CAL");
  });

  it("#416: Cgcre, or no body at all, keeps the seal", () => {
    render(<AccreditationSeal accreditationNumber="0123" bodyCode="cgcre" />);
    expect(screen.getByRole("img", { name: /CAL 0123/ })).not.toBeNull();
  });
});
