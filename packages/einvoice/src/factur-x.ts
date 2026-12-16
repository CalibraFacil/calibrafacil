import {
  AFRelationship,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from "pdf-lib";

export const FACTUR_X_FILE_NAME = "factur-x.xml";

export const FACTUR_X_NAMESPACE =
  "urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#";

export const FACTUR_X_CONFORMANCE_LEVEL = "EN 16931";

export class FacturXError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FacturXError";
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const PROPERTY = (name: string, description: string) =>
  `<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>${description}</pdfaProperty:description></rdf:li>`;

const EXTENSION_SCHEMA = [
  '<rdf:li rdf:parseType="Resource">',
  "<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>",
  `<pdfaSchema:namespaceURI>${FACTUR_X_NAMESPACE}</pdfaSchema:namespaceURI>`,
  "<pdfaSchema:prefix>fx</pdfaSchema:prefix>",
  "<pdfaSchema:property><rdf:Seq>",
  PROPERTY("DocumentFileName", "The name of the embedded XML document"),
  PROPERTY(
    "DocumentType",
    "The type of the hybrid document in capital letters, e.g. INVOICE or ORDER",
  ),
  PROPERTY(
    "Version",
    "The actual version of the standard applying to the embedded XML document",
  ),
  PROPERTY(
    "ConformanceLevel",
    "The conformance level of the embedded XML document",
  ),
  "</rdf:Seq></pdfaSchema:property>",
  "</rdf:li>",
].join("");

const EXTENSION_NAMESPACES =
  'xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#"';

const FACTUR_X_DESCRIPTION = [
  `<rdf:Description rdf:about="" xmlns:fx="${FACTUR_X_NAMESPACE}">`,
  "<fx:DocumentType>INVOICE</fx:DocumentType>",
  `<fx:DocumentFileName>${FACTUR_X_FILE_NAME}</fx:DocumentFileName>`,
  "<fx:Version>1.0</fx:Version>",
  `<fx:ConformanceLevel>${FACTUR_X_CONFORMANCE_LEVEL}</fx:ConformanceLevel>`,
  "</rdf:Description>",
].join("");

const TITLE_OPENING = /<dc:title>\s*<rdf:Alt>\s*<rdf:li[^>]*>/y;

function replaceTitle(xmp: string, title: string): string {
  let from = xmp.indexOf("<dc:title>");
  while (from !== -1) {
    TITLE_OPENING.lastIndex = from;
    const opening = TITLE_OPENING.exec(xmp);
    if (opening) {
      const start = from + opening[0].length;
      const end = xmp.indexOf("</rdf:li>", start);
      if (end === -1) return xmp;
      return xmp.slice(0, start) + title + xmp.slice(end);
    }
    from = xmp.indexOf("<dc:title>", from + 1);
  }
  return xmp;
}

export function withFacturXMetadata(xmp: string, title: string): string {
  if (!/<pdfaid:part>\s*3\s*<\/pdfaid:part>|pdfaid:part="3"/.test(xmp)) {
    throw new FacturXError("The PDF is not PDF/A-3.");
  }
  if (!xmp.includes("</rdf:RDF>")) {
    throw new FacturXError("The PDF has no XMP RDF packet.");
  }
  let next = replaceTitle(xmp, escapeXml(title));
  const bag = /<pdfaExtension:schemas>\s*<rdf:Bag>/.exec(next);
  if (bag) {
    const at = bag.index + bag[0].length;
    next = `${next.slice(0, at)}${EXTENSION_SCHEMA}${next.slice(at)}`;
    next = next.replace("</rdf:RDF>", `${FACTUR_X_DESCRIPTION}</rdf:RDF>`);
    return next;
  }
  const extension = `<rdf:Description rdf:about="" ${EXTENSION_NAMESPACES}><pdfaExtension:schemas><rdf:Bag>${EXTENSION_SCHEMA}</rdf:Bag></pdfaExtension:schemas></rdf:Description>`;
  return next.replace(
    "</rdf:RDF>",
    `${FACTUR_X_DESCRIPTION}${extension}</rdf:RDF>`,
  );
}

function readMetadata(document: PDFDocument): string {
  const stream = document.catalog.lookup(PDFName.of("Metadata"));
  if (!(stream instanceof PDFRawStream)) {
    throw new FacturXError("The PDF has no XMP metadata.");
  }
  return new TextDecoder("utf-8").decode(decodePDFRawStream(stream).decode());
}

export async function embedFacturX(
  pdfA3: Uint8Array,
  xml: string,
  options: { title: string; date: Date },
): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdfA3, { updateMetadata: false });
  const original = readMetadata(document);
  const xmp = withFacturXMetadata(original, options.title);
  await document.attach(new TextEncoder().encode(xml), FACTUR_X_FILE_NAME, {
    mimeType: "text/xml",
    description: "Factur-X invoice",
    creationDate: options.date,
    modificationDate: options.date,
    afRelationship: AFRelationship.Alternative,
  });
  if (/<dc:title>/.test(original)) document.setTitle(options.title);
  const metadata = document.context.stream(new TextEncoder().encode(xmp), {
    Type: "Metadata",
    Subtype: "XML",
  });
  document.catalog.set(
    PDFName.of("Metadata"),
    document.context.register(metadata),
  );
  return document.save({ useObjectStreams: false });
}
