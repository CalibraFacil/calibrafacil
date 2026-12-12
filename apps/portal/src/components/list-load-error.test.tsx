// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { DataTable } from "@calibra-facil/ui/data-table";

import { ListLoadError } from "./list-load-error";

afterEach(cleanup);

describe("ListLoadError", () => {
  it("names what failed, says what to do and retries", () => {
    const onRetry = vi.fn();
    render(
      <ListLoadError title="Não foi possível carregar" onRetry={onRetry} />,
    );

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Não foi possível carregar")).toBeTruthy();
    expect(screen.getByText(/Tente novamente em instantes/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows the server's message instead of the generic one", () => {
    render(
      <ListLoadError
        title="Não foi possível carregar"
        message="Sem permissão para ver as solicitações."
        onRetry={() => {}}
      />,
    );

    expect(
      screen.getByText("Sem permissão para ver as solicitações."),
    ).toBeTruthy();
    expect(screen.queryByText(/Tente novamente em instantes/)).toBeNull();
  });

  it("replaces the table, headers included, inside DataTable", () => {
    render(
      <DataTable
        columns={[{ accessorKey: "name", header: "Nome" }]}
        data={[]}
        itemName="instrumentos"
        error={<ListLoadError title="Falhou" onRetry={() => {}} />}
      />,
    );

    expect(screen.getByText("Falhou")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText("Nome")).toBeNull();
  });
});
