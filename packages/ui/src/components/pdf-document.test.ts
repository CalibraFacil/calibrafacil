import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PdfDocumentHandle } from "./pdf-document";

const runtime = vi.hoisted(() => ({
  openPdfDocument: vi.fn<(data: Uint8Array) => Promise<PdfDocumentHandle>>(),
}));

vi.mock("./pdf-runtime", () => runtime);

const { acquirePdfDocument, PdfLoadError, resetPdfDocumentCacheForTests } =
  await import("./pdf-document");

function fakeDocument(): PdfDocumentHandle {
  return { pageCount: 2, getPage: vi.fn(), destroy: vi.fn() };
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  resetPdfDocumentCacheForTests();
  runtime.openPdfDocument.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(
    async () => new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("acquirePdfDocument", () => {
  it("fetches in CORS mode without cookies and hands the bytes to pdf.js", async () => {
    const document = fakeDocument();
    runtime.openPdfDocument.mockResolvedValue(document);

    const lease = acquirePdfDocument("https://files.test/a.pdf");
    const opened = await lease.promise;

    expect(fetchMock).toHaveBeenCalledWith(
      "https://files.test/a.pdf",
      expect.objectContaining({ mode: "cors", credentials: "omit" }),
    );
    expect(runtime.openPdfDocument).toHaveBeenCalledWith(
      new Uint8Array([37, 80, 68, 70]),
    );
    expect(opened.document).toBe(document);
    expect(opened.blob.type).toBe("application/pdf");
    expect(opened.blob.size).toBe(4);
  });

  it("shares one fetch and one parse between holders of the same key", async () => {
    runtime.openPdfDocument.mockResolvedValue(fakeDocument());

    const first = acquirePdfDocument("https://files.test/a.pdf?sig=1", "a");
    const second = acquirePdfDocument("https://files.test/a.pdf?sig=2", "a");

    expect(await first.promise).toBe(await second.promise);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports a fetch that gets no response (CORS, CSP, offline) as a network error and retries next time", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const lease = acquirePdfDocument("https://files.test/a.pdf");
    const error = await lease.promise.catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(PdfLoadError);
    expect(error).toMatchObject({ kind: "network" });
    expect(runtime.openPdfDocument).not.toHaveBeenCalled();

    runtime.openPdfDocument.mockResolvedValue(fakeDocument());
    await acquirePdfDocument("https://files.test/a.pdf").promise;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports an HTTP refusal and a pdf.js failure by kind", async () => {
    fetchMock.mockResolvedValueOnce(new Response("denied", { status: 403 }));
    await expect(
      acquirePdfDocument("https://files.test/a.pdf").promise,
    ).rejects.toMatchObject({ kind: "http" });

    runtime.openPdfDocument.mockRejectedValueOnce(new Error("Invalid PDF"));
    await expect(
      acquirePdfDocument("https://files.test/b.pdf").promise,
    ).rejects.toMatchObject({ kind: "parse" });
  });

  it("destroys the document a while after the last holder lets go", async () => {
    vi.useFakeTimers();
    const document = fakeDocument();
    runtime.openPdfDocument.mockResolvedValue(document);

    const lease = acquirePdfDocument("https://files.test/a.pdf");
    await lease.promise;
    lease.release();
    lease.release(); // a second release is a no-op

    await vi.advanceTimersByTimeAsync(19_000);
    expect(document.destroy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(document.destroy).toHaveBeenCalledTimes(1);
  });

  it("keeps the document when someone takes it again before the delay ends (StrictMode, viewer after thumbnail)", async () => {
    vi.useFakeTimers();
    const document = fakeDocument();
    runtime.openPdfDocument.mockResolvedValue(document);

    const thumbnail = acquirePdfDocument("https://files.test/a.pdf");
    await thumbnail.promise;
    thumbnail.release();
    const viewer = acquirePdfDocument("https://files.test/a.pdf");

    await vi.advanceTimersByTimeAsync(60_000);
    expect(document.destroy).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    viewer.release();
  });
});
