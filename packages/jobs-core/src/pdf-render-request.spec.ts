import { describe, expect, it } from "vitest";

import { resolvePdfRenderRequest } from "./index";
import { PDF_A3B_STAGES, pdfRenderProperties } from "./pdf-render";

const CERTIFICATE = '<html lang="pt-BR" data-pdf-layout="certificate">';
const FULL_PAGE = '<html data-pdf-layout="full-page">';
const PLAIN = '<html lang="pt-BR">';

describe("resolvePdfRenderRequest", () => {
  it("gives the certificate its own margins and both running templates", () => {
    const { properties, extraFiles } = resolvePdfRenderRequest(CERTIFICATE, {
      headerHtml: "<div>header</div>",
      footerHtml: "<div>footer</div>",
    });
    expect(properties.preferCssPageSize).toBe("true");
    expect(extraFiles["header.html"]).toBe("<div>header</div>");
    expect(extraFiles["footer.html"]).toBe("<div>footer</div>");
    expect(
      Object.keys(properties).filter((k) => k.startsWith("margin")),
    ).toEqual([]);
  });

  it("omits a running template that was not supplied", () => {
    const { extraFiles } = resolvePdfRenderRequest(CERTIFICATE, {
      footerHtml: "<div>footer</div>",
    });
    expect(extraFiles).not.toHaveProperty("header.html");
    expect(extraFiles).toHaveProperty("footer.html");
  });

  it("does not give the certificate the generic page footer", () => {
    const { extraFiles } = resolvePdfRenderRequest(CERTIFICATE, {
      footerHtml: "<div>cert footer</div>",
    });
    expect(extraFiles["footer.html"]).toBe("<div>cert footer</div>");
  });

  it("leaves the full-page branch exactly as it was", () => {
    const { properties, extraFiles } = resolvePdfRenderRequest(FULL_PAGE);
    expect(properties.preferCssPageSize).toBe("true");
    expect(properties.marginTop).toBe("0");
    expect(extraFiles).toEqual({});
  });

  it("leaves the default branch exactly as it was", () => {
    const { properties, extraFiles } = resolvePdfRenderRequest(PLAIN);
    expect(properties.preferCssPageSize).toBeUndefined();
    expect(properties.paperWidth).toBe("8.27");
    expect(extraFiles["footer.html"]).toContain("pageNumber");
  });

  it("gives Gotenberg a Letter sheet when the lab prints on Letter, and A4 otherwise", () => {
    expect(
      resolvePdfRenderRequest(PLAIN, { paper: "Letter" }).properties,
    ).toMatchObject({ paperWidth: "8.5", paperHeight: "11" });
    expect(resolvePdfRenderRequest(PLAIN, { paper: "A4" }).properties).toEqual(
      resolvePdfRenderRequest(PLAIN).properties,
    );
  });

  it("ignores header and footer markup outside the certificate branch", () => {
    const { extraFiles } = resolvePdfRenderRequest(PLAIN, {
      headerHtml: "<div>header</div>",
    });
    expect(extraFiles).not.toHaveProperty("header.html");
  });

  it("asks Gotenberg for a PDF/A-3b only when the caller wants an archival file", () => {
    expect(pdfRenderProperties(PLAIN).properties).not.toHaveProperty("stages");
    const archival = pdfRenderProperties(PLAIN, { archival: "PDF/A-3b" });
    expect(JSON.parse(archival.properties.stages ?? "[]")).toEqual([
      { op: "remediate", profile: "PDF/A-3b" },
    ]);
    expect(archival.properties.stages).toBe(PDF_A3B_STAGES);
    expect(archival.properties.paperWidth).toBe("8.27");
  });
});
