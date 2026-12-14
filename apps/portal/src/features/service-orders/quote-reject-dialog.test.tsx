// @vitest-environment jsdom

import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { QuoteRejectDialog } from "./quote-reject-dialog";

afterEach(() => {
  cleanup();
});

type Outcome = { resolve: () => void; reject: (message: string) => void };

function Harness({
  onAttempt,
  midJob = false,
}: {
  onAttempt: (outcome: Outcome) => void;
  midJob?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <p data-testid="state">{open ? "open" : "closed"}</p>
      <QuoteRejectDialog
        open={open}
        onOpenChange={setOpen}
        quoteNumber="OS-1/ORC"
        reason={reason}
        onReasonChange={setReason}
        pending={pending}
        error={error}
        midJob={midJob}
        onConfirm={() => {
          setPending(true);
          setError(null);
          onAttempt({
            resolve: () => {
              setPending(false);
              setOpen(false);
            },
            reject: (message) => {
              setPending(false);
              setError(message);
            },
          });
        }}
      />
    </>
  );
}

function textarea(): HTMLTextAreaElement {
  const element = screen.getByLabelText("Motivo da recusa");
  if (!(element instanceof HTMLTextAreaElement)) {
    throw new Error("reason field is not a textarea");
  }
  return element;
}

describe("QuoteRejectDialog", () => {
  it("cannot be dismissed while the refusal is in flight", async () => {
    let outcome: Outcome | undefined;
    render(<Harness onAttempt={(next) => (outcome = next)} />);

    fireEvent.click(screen.getByRole("button", { name: "Confirmar recusa" }));

    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByTestId("state").textContent).toBe("open");
    expect(textarea().readOnly).toBe(true);
    expect(textarea().disabled).toBe(false);

    act(() => outcome?.resolve());
    await waitFor(
      () => expect(screen.getByTestId("state").textContent).toBe("closed"),
      { timeout: 4_000 },
    );
  }, 15_000);

  it("keeps the typed reason and shows the error when the refusal fails", () => {
    let outcome: Outcome | undefined;
    render(<Harness onAttempt={(next) => (outcome = next)} />);

    fireEvent.change(textarea(), {
      target: { value: "Valor acima do esperado" },
    });
    const confirm = screen.getByRole("button", { name: "Confirmar recusa" });
    confirm.focus();
    fireEvent.click(confirm);
    act(() => outcome?.reject("Não foi possível recusar o orçamento."));

    expect(screen.getByTestId("state").textContent).toBe("open");
    expect(textarea().value).toBe("Valor acima do esperado");
    expect(screen.getByRole("alert").textContent).toBe(
      "Não foi possível recusar o orçamento.",
    );
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Confirmar recusa" }),
    );
    expect(document.activeElement).toBe(confirm);
  });

  it("closes on success", async () => {
    render(<Harness onAttempt={(outcome) => outcome.resolve()} />);

    fireEvent.click(screen.getByRole("button", { name: "Confirmar recusa" }));

    await waitFor(() =>
      expect(screen.getByTestId("state").textContent).toBe("closed"),
    );
  });

  it("does not say the service stops for a re-quote of an order in progress", () => {
    render(<Harness onAttempt={() => {}} midJob />);

    expect(screen.getByText(/o serviço em andamento continua/)).toBeTruthy();
    expect(screen.queryByText(/não executa o serviço orçado/)).toBeNull();
  });
});
