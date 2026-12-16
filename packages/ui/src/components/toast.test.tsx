// @vitest-environment jsdom

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { toast, ToastProvider } from "./toast";

afterEach(cleanup);

describe("Toasts", () => {
  it("announces a notice as a status, not as a dialog", async () => {
    render(<ToastProvider />);
    act(() => {
      toast.success("Orçamento salvo como rascunho");
    });

    const notice = await screen.findByRole("status", {
      name: "Orçamento salvo como rascunho",
    });
    expect(notice.hasAttribute("aria-modal")).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("announces an error as an alert, not as an alert dialog", async () => {
    render(<ToastProvider />);
    act(() => {
      toast.error("Falha ao salvar");
    });

    const alerts = await screen.findAllByRole("alert", { hidden: true });
    expect(alerts.some((node) => node.textContent?.includes("Falha"))).toBe(
      true,
    );
    expect(screen.queryByRole("alertdialog", { hidden: true })).toBeNull();
  });
});
