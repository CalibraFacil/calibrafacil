import { readFileSync } from "node:fs";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
  decodePDFRawStream,
} from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  FACTUR_X_FILE_NAME,
  FacturXError,
  embedFacturX,
  withFacturXMetadata,
} from "./factur-x.js";
import { generateEInvoiceXml } from "./generate.js";
import { scenario } from "./scenarios.testing.js";
import { runRuleSet, validateXsd } from "./validation.testing.js";

const PDF_A3 = new Uint8Array(
  readFileSync(new URL("../fixtures/gotenberg-pdfa-3b.pdf", import.meta.url)),
);

function decode(stream: unknown): string {
  if (!(stream instanceof PDFRawStream)) throw new Error("Not a stream");
  return new TextDecoder().decode(decodePDFRawStream(stream).decode());
}

function dict(value: unknown): PDFDict {
  if (!(value instanceof PDFDict)) throw new Error("Not a dictionary");
  return value;
}

describe("Factur-X hybrid PDF", () => {
  it("embeds the CII XML as factur-x.xml with the Factur-X XMP on a PDF/A-3", async () => {
    const generated = generateEInvoiceXml(
      scenario("fr-domestic").source,
      "factur-x",
    );
    if (!generated.ok) throw new Error("Problems");
    const date = new Date("2026-12-14T09:00:00Z");
    const pdf = await embedFacturX(PDF_A3, generated.xml, {
      title: "F-2026-0318",
      date,
    });
    const document = await PDFDocument.load(pdf, { updateMetadata: false });

    const af = document.catalog.lookup(PDFName.of("AF"));
    if (!(af instanceof PDFArray)) throw new Error("No /AF array");
    expect(af.size()).toBe(1);
    const fileSpec = dict(af.lookup(0));
    expect(fileSpec.lookup(PDFName.of("AFRelationship"))).toBe(
      PDFName.of("Alternative"),
    );
    const fileName = fileSpec.lookup(PDFName.of("UF"));
    expect(
      fileName instanceof PDFString || fileName instanceof PDFHexString
        ? fileName.decodeText()
        : String(fileName),
    ).toBe(FACTUR_X_FILE_NAME);
    const embedded = dict(fileSpec.lookup(PDFName.of("EF"))).lookup(
      PDFName.of("F"),
    );
    if (!(embedded instanceof PDFRawStream))
      throw new Error("No embedded file");
    expect(embedded.dict.lookup(PDFName.of("Subtype"))).toBe(
      PDFName.of("text/xml"),
    );
    const xml = decode(embedded);
    expect(xml).toBe(generated.xml);
    expect(await validateXsd(xml, "cii")).toEqual([]);
    expect(await runRuleSet(xml, "en16931-cii")).toEqual([]);

    const xmp = decode(document.catalog.lookup(PDFName.of("Metadata")));
    expect(xmp).toContain("<pdfaid:part>3</pdfaid:part>");
    expect(xmp).toContain(
      "<fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>",
    );
    expect(xmp).toContain(
      "<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>",
    );
    expect(xmp).toContain("<pdfaSchema:prefix>fx</pdfaSchema:prefix>");
    expect(xmp).toContain(">F-2026-0318</rdf:li>");
    expect(document.getTitle()).toBe("F-2026-0318");
  });

  it("refuses a PDF that is not PDF/A-3", async () => {
    const plain = await PDFDocument.create();
    plain.addPage();
    const bytes = await plain.save();
    await expect(
      embedFacturX(bytes, "<x/>", { title: "x", date: new Date() }),
    ).rejects.toBeInstanceOf(FacturXError);
    expect(() =>
      withFacturXMetadata("<x:xmpmeta><rdf:RDF></rdf:RDF></x:xmpmeta>", "x"),
    ).toThrow(FacturXError);
  });

  it("adds its schema to an existing PDF/A extension list instead of a second one", () => {
    const xmp = [
      "<x:xmpmeta><rdf:RDF>",
      '<rdf:Description rdf:about=""><pdfaid:part>3</pdfaid:part></rdf:Description>',
      '<rdf:Description rdf:about=""><pdfaExtension:schemas><rdf:Bag><rdf:li>other</rdf:li></rdf:Bag></pdfaExtension:schemas></rdf:Description>',
      "</rdf:RDF></x:xmpmeta>",
    ].join("");
    const next = withFacturXMetadata(xmp, "Title & Co");
    expect(next.match(/<pdfaExtension:schemas>/g)).toHaveLength(1);
    expect(next).toContain("<pdfaSchema:prefix>fx</pdfaSchema:prefix>");
    expect(next).toContain("<rdf:li>other</rdf:li>");
  });

  it("replaces the dc:title text and leaves the rest of the packet alone", () => {
    const xmp = [
      "<x:xmpmeta><rdf:RDF>",
      '<rdf:Description rdf:about=""><pdfaid:part>3</pdfaid:part>',
      '<dc:title>\n <rdf:Alt>\n  <rdf:li xml:lang="x-default">Old</rdf:li></rdf:Alt></dc:title>',
      "</rdf:Description></rdf:RDF></x:xmpmeta>",
    ].join("");
    const next = withFacturXMetadata(xmp, "Fatura <1> & Co");
    expect(next).toContain(
      '<rdf:li xml:lang="x-default">Fatura &lt;1&gt; &amp; Co</rdf:li>',
    );
    expect(next).not.toContain(">Old<");
  });

  it("reads an adversarial dc:title packet in linear time", () => {
    const repeated = "<dc:title><rdf:Alt><rdf:li>".repeat(40_000);
    const xmp = `<rdf:RDF><pdfaid:part>3</pdfaid:part>${repeated}</rdf:RDF>`;
    const started = performance.now();
    withFacturXMetadata(xmp, "T");
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});
