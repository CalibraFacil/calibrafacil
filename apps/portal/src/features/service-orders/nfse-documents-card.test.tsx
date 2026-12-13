// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PortalServiceOrderNfse } from "@calibra-facil/contracts/portal-client";
import { NfseDocumentsCard } from "./nfse-documents-card";

const KEY = "3550308221122233300018100000000000122612000015A7K3";

function note(
  overrides: Partial<PortalServiceOrderNfse> = {},
): PortalServiceOrderNfse {
  return {
    publicId: "note-1",
    nfseNumber: "12",
    accessKey: KEY,
    issuedAt: "2026-12-10T17:32:07.000Z",
    serviceAmountCents: 45000,
    xmlUrl: "https://storage.test/nfse.xml",
    pdfUrl: "https://storage.test/danfse.pdf",
    consultUrl: `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${KEY}`,
    ...overrides,
  };
}

afterEach(() => cleanup());

describe("NfseDocumentsCard", () => {
  it("renders nothing while loading and when the order has no note", () => {
    const loading = render(<NfseDocumentsCard />);
    expect(loading.container.textContent).toBe("");
    cleanup();
    const empty = render(<NfseDocumentsCard notes={[]} />);
    expect(empty.container.textContent).toBe("");
  });

  it("offers the PDF, the XML and the public consultation of each note", () => {
    render(<NfseDocumentsCard notes={[note()]} />);
    expect(screen.getByText("Nota fiscal de serviço")).toBeTruthy();
    expect(screen.getByText("Nota nº 12")).toBeTruthy();
    expect(screen.getByText(KEY)).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Baixar PDF da Nota nº 12" })
        .getAttribute("href"),
    ).toBe("https://storage.test/danfse.pdf");
    expect(
      screen
        .getByRole("link", { name: "Baixar XML da Nota nº 12" })
        .getAttribute("href"),
    ).toBe("https://storage.test/nfse.xml");
    expect(
      screen
        .getByRole("link", { name: "Conferir a autenticidade da Nota nº 12" })
        .getAttribute("href"),
    ).toContain(KEY);
  });

  it("offers only the files that exist, and says where to ask when there is none", () => {
    render(
      <NfseDocumentsCard
        notes={[
          note({ pdfUrl: null }),
          note({
            publicId: "note-2",
            nfseNumber: null,
            xmlUrl: null,
            pdfUrl: null,
            consultUrl: null,
          }),
        ]}
      />,
    );
    expect(screen.queryByRole("link", { name: /Baixar PDF/ })).toBeNull();
    expect(screen.getAllByRole("link", { name: /Baixar XML/ })).toHaveLength(1);
    expect(screen.getByText("Nota fiscal")).toBeTruthy();
    expect(
      screen.getByText("Arquivos disponíveis no laboratório"),
    ).toBeTruthy();
  });
});
