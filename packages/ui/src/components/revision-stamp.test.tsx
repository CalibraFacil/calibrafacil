// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RevisionStamp } from "./revision-stamp";

describe("RevisionStamp", () => {
  it("shows revision, engine and method and reads them in words", () => {
    const { container } = render(
      <RevisionStamp engine="0.6.0" method="ROT-002 rev.1" revision={0} />,
    );

    const stamp = container.querySelector("[data-slot=revision-stamp]");
    const visible = stamp?.querySelector("[aria-hidden=true]");
    expect(visible?.textContent).toBe("Rev. 0·GUM 0.6.0·ROT-002 rev.1");
    expect(
      screen.getByText("revisão 0, motor GUM 0.6.0, método ROT-002 rev.1")
        .className,
    ).toContain("sr-only");
  });

  it("is an outline badge in sentence case, not a dashed uppercase mono chip", () => {
    const { container } = render(<RevisionStamp engine="0.6.0" revision={2} />);
    const stamp = container.querySelector("[data-slot=revision-stamp]");
    const className = stamp?.className ?? "";
    expect(className).toContain("border-input");
    expect(className).not.toContain("border-dashed");
    expect(className).not.toContain("uppercase");
    expect(className).not.toContain("font-mono");
  });

  it("renders only the parts it is given, and nothing at all without data", () => {
    const { container, rerender } = render(<RevisionStamp engine="0.6.0" />);
    expect(container.textContent).toContain("GUM 0.6.0");
    expect(container.textContent).not.toContain("Rev.");

    rerender(<RevisionStamp />);
    expect(container.firstChild).toBeNull();
  });

  it("plays the stamp-in only when asked, with a reduced-motion fallback", () => {
    const { container, rerender } = render(<RevisionStamp revision={3} />);
    const stamp = () =>
      container.querySelector("[data-slot=revision-stamp]")?.className ?? "";
    expect(stamp()).not.toContain("starting:");

    rerender(<RevisionStamp revision={3} stampIn />);
    // A calm coss-style fade that scales up from 0.96, never a slam from above 1.
    expect(stamp()).toContain("starting:scale-96");
    expect(stamp()).not.toMatch(/starting:scale-\[?1\.\d/);
    expect(stamp()).toContain("starting:opacity-0");
    expect(stamp()).toContain("motion-reduce:starting:scale-100");
  });
});
