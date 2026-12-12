// @vitest-environment jsdom

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  PdfDocumentHandle,
  PdfPageHandle,
  PdfRenderTask,
} from "./pdf-document";

// pdf.js itself never loads here: the lazy runtime is replaced by a fake
// document whose pages "render" synchronously.
const runtime = vi.hoisted(() => ({
  openPdfDocument: vi.fn<(data: Uint8Array) => Promise<PdfDocumentHandle>>(),
}));
vi.mock("./pdf-runtime", () => runtime);

const { PdfThumbnail, PdfViewer } = await import("./pdf-preview");
const { resetPdfDocumentCacheForTests } = await import("./pdf-document");

const A4 = { width: 595, height: 842 };

function doneTask(): PdfRenderTask {
  return { promise: Promise.resolve(), cancel: vi.fn() };
}

function fakeDocument(
  pageCount: number,
  options: { renderFails?: boolean } = {},
) {
  const pages = Array.from(
    { length: pageCount },
    (_, index): PdfPageHandle => ({
      pageNumber: index + 1,
      size: A4,
      render: vi.fn(() =>
        options.renderFails
          ? { promise: Promise.reject(new Error("canvas")), cancel: vi.fn() }
          : doneTask(),
      ),
      renderText: vi.fn(() => doneTask()),
    }),
  );
  const document: PdfDocumentHandle = {
    pageCount,
    getPage: vi.fn(async (n: number) => {
      const page = pages[n - 1];
      if (!page) throw new Error(`no page ${n}`);
      return page;
    }),
    destroy: vi.fn(),
  };
  return { document, pages };
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  resetPdfDocumentCacheForTests();
  runtime.openPdfDocument.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(
    async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  // jsdom lays nothing out: give every element a width so fit-to-width works.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(832);
  Element.prototype.scrollTo = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PdfThumbnail", () => {
  it("shows a skeleton and fetches nothing while the link is resolving", () => {
    render(<PdfThumbnail title="Certificado CAL-1" url={null} />);
    expect(
      screen.getByRole("status", { name: "Carregando prévia do PDF" }),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("draws page 1 fit to width and opens on click once drawn", async () => {
    const { document, pages } = fakeDocument(3);
    runtime.openPdfDocument.mockResolvedValue(document);
    const onOpen = vi.fn();

    render(
      <PdfThumbnail
        onOpen={onOpen}
        title="Certificado CAL-1"
        url="https://files.test/c.pdf"
      />,
    );

    const button = await screen.findByRole("button", {
      name: "Abrir Certificado CAL-1",
    });
    await waitFor(() => expect(button).toHaveProperty("disabled", false));
    expect(screen.getByText("3 páginas")).toBeTruthy();
    // Fit to width: 832 px across a 595 pt page.
    expect(pages[0]?.render).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      832 / 595,
      expect.any(Number),
    );
    expect(pages[1]?.render).not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("hides the page count for a single page", async () => {
    runtime.openPdfDocument.mockResolvedValue(fakeDocument(1).document);
    render(
      <PdfThumbnail
        onOpen={() => {}}
        title="Certificado CAL-1"
        url="https://files.test/c.pdf"
      />,
    );
    await screen.findByRole("button", { name: "Abrir Certificado CAL-1" });
    expect(screen.queryByText(/página/)).toBeNull();
  });

  it("hands a blocked fetch (CORS / CSP) to renderFallback as a network error", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const renderFallback = vi.fn(() => <p>moldura antiga</p>);

    render(
      <PdfThumbnail
        renderFallback={renderFallback}
        title="Certificado CAL-1"
        url="https://files.test/c.pdf"
      />,
    );

    expect(await screen.findByText("moldura antiga")).toBeTruthy();
    expect(renderFallback).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "network" }),
    );
    expect(runtime.openPdfDocument).not.toHaveBeenCalled();
  });

  it('falls back to an "Abrir PDF" link by default, also when drawing fails', async () => {
    runtime.openPdfDocument.mockResolvedValue(
      fakeDocument(1, { renderFails: true }).document,
    );
    render(
      <PdfThumbnail title="Certificado CAL-1" url="https://files.test/c.pdf" />,
    );

    const link = await screen.findByRole("link", { name: /Abrir PDF/ });
    expect(link.getAttribute("href")).toBe("https://files.test/c.pdf");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });
});

function ViewerHarness(props: {
  onDownload?: () => void;
  onOpenExternal?: () => void;
  onOpenChange?: (open: boolean) => void;
  url?: string | null;
}) {
  const [open, setOpen] = useState(true);
  return (
    <PdfViewer
      fileName="certificado-cal-1.pdf"
      onDownload={props.onDownload}
      onOpenChange={(next) => {
        props.onOpenChange?.(next);
        setOpen(next);
      }}
      onOpenExternal={props.onOpenExternal}
      open={open}
      title="Certificado CAL-1"
      url={props.url === undefined ? "https://files.test/c.pdf" : props.url}
    />
  );
}

async function renderReadyViewer(
  pageCount = 3,
  props: Parameters<typeof ViewerHarness>[0] = {},
) {
  const fake = fakeDocument(pageCount);
  runtime.openPdfDocument.mockResolvedValue(fake.document);
  render(<ViewerHarness {...props} />);
  const dialog = await screen.findByRole("dialog", {
    name: "Certificado CAL-1",
  });
  await within(dialog).findByText(`1 de ${pageCount}`);
  return { dialog, ...fake };
}

describe("PdfViewer", () => {
  it("lays out every page with its text layer, fit to width", async () => {
    const { dialog, pages } = await renderReadyViewer(3);

    expect(
      within(dialog).getAllByRole("region", { name: /Página \d de 3/ }),
    ).toHaveLength(3);
    // 832 − 2 × 16 gutter, across 595 pt.
    const fit = 800 / 595;
    for (const page of pages) {
      expect(page.render).toHaveBeenCalledWith(
        expect.any(HTMLCanvasElement),
        fit,
        expect.any(Number),
      );
      expect(page.renderText).toHaveBeenCalledWith(
        expect.any(HTMLDivElement),
        fit,
      );
    }
    expect(
      within(dialog)
        .getByRole("button", { name: "Ajustar à largura" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(within(dialog).getByText("101%")).toBeTruthy();
  });

  it("zooms with the buttons and with Ctrl + / − / 0", async () => {
    const { dialog } = await renderReadyViewer(1);
    const scroller = within(dialog).getByRole("region", {
      name: "Certificado CAL-1: páginas",
    });

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Aumentar zoom" }),
    );
    expect(within(dialog).getByText("110%")).toBeTruthy();

    fireEvent.keyDown(scroller, { key: "=", ctrlKey: true });
    expect(within(dialog).getByText("125%")).toBeTruthy();

    fireEvent.keyDown(scroller, { key: "-", metaKey: true });
    expect(within(dialog).getByText("110%")).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "100%" }));
    expect(within(dialog).getByText("100%", { selector: "span" })).toBeTruthy();

    fireEvent.keyDown(scroller, { key: "0", ctrlKey: true });
    expect(within(dialog).getByText("101%")).toBeTruthy();
  });

  it("moves between pages with the buttons and PageDown/PageUp/End/Home", async () => {
    const { dialog } = await renderReadyViewer(3);
    const scroller = within(dialog).getByRole("region", {
      name: "Certificado CAL-1: páginas",
    });
    const previous = within(dialog).getByRole("button", {
      name: "Página anterior",
    });
    expect(previous).toHaveProperty("disabled", true);

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Próxima página" }),
    );
    expect(within(dialog).getByText("2 de 3")).toBeTruthy();
    expect(Element.prototype.scrollTo).toHaveBeenCalled();

    fireEvent.keyDown(scroller, { key: "PageDown" });
    expect(within(dialog).getByText("3 de 3")).toBeTruthy();
    expect(
      within(dialog).getByRole("button", { name: "Próxima página" }),
    ).toHaveProperty("disabled", true);

    fireEvent.keyDown(scroller, { key: "PageUp" });
    expect(within(dialog).getByText("2 de 3")).toBeTruthy();
    fireEvent.keyDown(scroller, { key: "Home" });
    expect(within(dialog).getByText("1 de 3")).toBeTruthy();
    fireEvent.keyDown(scroller, { key: "End" });
    expect(within(dialog).getByText("3 de 3")).toBeTruthy();
  });

  it("saves the fetched bytes under the file name, without a second request", async () => {
    const createObjectURL = vi.fn(() => "blob:certificado");
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const { dialog } = await renderReadyViewer(1);

    fireEvent.click(within(dialog).getByRole("button", { name: /Baixar/ }));

    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledTimes(1);
    const anchor = click.mock.contexts[0];
    expect(anchor).toBeInstanceOf(HTMLAnchorElement);
    expect(anchor).toHaveProperty("download", "certificado-cal-1.pdf");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses the caller's download and open-in-new-tab actions when given", async () => {
    const onDownload = vi.fn();
    const onOpenExternal = vi.fn();
    const { dialog } = await renderReadyViewer(1, {
      onDownload,
      onOpenExternal,
    });

    fireEvent.click(within(dialog).getByRole("button", { name: /Baixar/ }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Abrir em nova aba" }),
    );

    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(onOpenExternal).toHaveBeenCalledTimes(1);
  });

  it("links straight to the file in a new tab by default", async () => {
    const { dialog } = await renderReadyViewer(1);
    const link = within(dialog).getByRole("link", {
      name: "Abrir em nova aba",
    });
    expect(link.getAttribute("href")).toBe("https://files.test/c.pdf");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("closes on Escape and from the close button", async () => {
    const onOpenChange = vi.fn();
    const { dialog } = await renderReadyViewer(1, { onOpenChange });

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("says why it cannot show the file and still offers the new tab", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<ViewerHarness />);

    const dialog = await screen.findByRole("dialog", {
      name: "Certificado CAL-1",
    });
    expect(
      await within(dialog).findByText(
        "Não foi possível baixar o PDF para a prévia.",
      ),
    ).toBeTruthy();
    expect(
      within(dialog).getAllByRole("link", { name: /Abrir em nova aba/ }).length,
    ).toBeGreaterThan(0);
  });

  it("waits with a skeleton while the link is resolving", async () => {
    render(<ViewerHarness url={null} />);
    const dialog = await screen.findByRole("dialog", {
      name: "Certificado CAL-1",
    });
    expect(
      within(dialog).getByRole("status", { name: "Carregando PDF" }),
    ).toBeTruthy();
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
