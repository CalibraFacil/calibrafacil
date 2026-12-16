// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildPortalFleetAsset } from "@calibra-facil/contracts/fixtures";
import { DataTable } from "@calibra-facil/ui/data-table";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}));

import { fleetColumns } from "./columns";

describe("fleet columns", () => {
  afterEach(cleanup);

  it("tell a screen reader what is missing in each empty cell", () => {
    render(
      <DataTable
        columns={fleetColumns}
        data={[
          buildPortalFleetAsset({
            nextCalibrationDate: null,
            lastCertificate: null,
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sem data prevista")).toBeTruthy();
    expect(screen.getByText("Sem certificado")).toBeTruthy();
    expect(screen.queryByText("sem valor")).toBeNull();
  });
});
