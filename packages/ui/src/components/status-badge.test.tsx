// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StatusBadge, StatusBadgeFocusable } from "./status-badge";

describe("StatusBadge", () => {
  it("renders the plain badge with no tooltip wiring when no description is given", () => {
    render(<StatusBadge tone="info">Em revisão</StatusBadge>);

    const badge = screen.getByText("Em revisão");
    expect(badge.getAttribute("data-slot")).toBe("badge");
    expect(badge.getAttribute("data-tone")).toBe("info");
    expect(badge.hasAttribute("aria-describedby")).toBe(false);
    expect(badge.hasAttribute("data-has-description")).toBe(false);
  });

  it("keeps the badge text exact and describes it for assistive technology", () => {
    render(
      <StatusBadge
        tone="info"
        description="Aguardando um aprovador. Nada a fazer por você."
      >
        Em revisão
      </StatusBadge>,
    );

    const badge = screen.getByText("Em revisão");
    expect(badge.getAttribute("data-slot")).toBe("badge");
    const describedBy = badge.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const description = document.getElementById(describedBy ?? "");
    expect(description?.textContent).toBe(
      "Aguardando um aprovador. Nada a fazer por você.",
    );
    expect(description?.hidden).toBe(true);
  });

  it("opens a tooltip on focus: the state label in bold, then the meaning", async () => {
    render(
      <StatusBadge
        tone="warning"
        tabIndex={0}
        description="Aguardando um aprovador."
      >
        Em revisão
      </StatusBadge>,
    );

    const badge = screen.getByText("Em revisão");
    await act(async () => {
      fireEvent.focus(badge);
    });

    const popup = document.querySelector("[data-slot=status-badge-tooltip]");
    expect(popup).not.toBeNull();
    expect(popup?.className).toContain("max-w-60");
    const lines = popup?.querySelectorAll("span > span");
    expect(lines?.[0]?.textContent).toBe("Em revisão");
    expect(lines?.[0]?.className).toContain("font-semibold");
    expect(lines?.[1]?.textContent).toBe("Aguardando um aprovador.");
    expect(lines?.[1]?.className).toContain("text-muted-foreground");
  });

  it("lets the caller name the first line when the children are not the label", async () => {
    render(
      <StatusBadge
        tone="ok"
        tabIndex={0}
        descriptionLabel="Aprovada"
        description="Certificado emitido."
      >
        <span>OK</span>
      </StatusBadge>,
    );

    await act(async () => {
      fireEvent.focus(screen.getByText("OK").parentElement ?? document.body);
    });
    const popup = document.querySelector("[data-slot=status-badge-tooltip]");
    expect(popup?.textContent).toContain("Aprovada");
    expect(popup?.textContent).toContain("Certificado emitido.");
  });

  it("is not a tab stop by default, so a list row keeps one tab stop", async () => {
    render(
      <StatusBadge tone="warning" description="Aguardando um aprovador.">
        Em revisão
      </StatusBadge>,
    );

    const badge = screen.getByText("Em revisão");
    expect(badge.hasAttribute("tabindex")).toBe(false);
    // A tap in a row belongs to the row (it opens the peek), not to the badge.
    await act(async () => {
      fireEvent.pointerDown(badge, { pointerType: "touch" });
      fireEvent.click(badge);
    });
    expect(
      document.querySelector("[data-slot=status-badge-tooltip]"),
    ).toBeNull();
  });

  it("inside StatusBadgeFocusable: a tab stop described by its meaning, opened by focus", async () => {
    render(
      <StatusBadgeFocusable>
        <StatusBadge tone="warning" description="Aguardando um aprovador.">
          Em revisão
        </StatusBadge>
      </StatusBadgeFocusable>,
    );

    const badge = screen.getByText("Em revisão");
    expect(badge.getAttribute("tabindex")).toBe("0");
    const description = document.getElementById(
      badge.getAttribute("aria-describedby") ?? "",
    );
    expect(description?.textContent).toBe("Aguardando um aprovador.");
    await act(async () => {
      fireEvent.focus(badge);
    });
    expect(
      document.querySelector("[data-slot=status-badge-tooltip]")?.textContent,
    ).toContain("Aguardando um aprovador.");
  });

  it("inside StatusBadgeFocusable: a tap opens the meaning and a second tap closes it", async () => {
    render(
      <StatusBadgeFocusable>
        <StatusBadge tone="warning" description="Aguardando um aprovador.">
          Em revisão
        </StatusBadge>
      </StatusBadgeFocusable>,
    );

    const badge = screen.getByText("Em revisão");
    const popup = () =>
      document.querySelector("[data-slot=status-badge-tooltip]");
    await act(async () => {
      fireEvent.pointerDown(badge, { pointerType: "touch" });
      fireEvent.click(badge);
    });
    expect(popup()?.textContent).toContain("Aguardando um aprovador.");

    await act(async () => {
      fireEvent.pointerDown(badge, { pointerType: "touch" });
      fireEvent.click(badge);
    });
    expect(popup()).toBeNull();
  });
});
