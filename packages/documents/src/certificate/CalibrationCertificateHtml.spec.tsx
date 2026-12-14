/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CalibrationCertificateHtml } from "./CalibrationCertificateHtml.js";
import {
  certificateHeaderHtml,
  certificateHeaderHtmlFor,
} from "./certificate-styles.js";
import { massCertificateFixture } from "./fixtures.js";
import type { CalibrationCertificateData } from "./types.js";

function render(data: CalibrationCertificateData): string {
  return renderToStaticMarkup(<CalibrationCertificateHtml data={data} />);
}

function body(data: CalibrationCertificateData): string {
  const html = render(data);
  const start = html.indexOf("</style>");
  if (start === -1) throw new Error("expected an inlined stylesheet");
  return html.slice(start);
}

function a2la(): CalibrationCertificateData {
  const data = massCertificateFixture();
  data.lab.accreditationBodyCode = "a2la";
  data.lab.accreditationNumber = "7486.01";
  return data;
}

function masthead(html: string): string {
  return html.slice(
    html.indexOf('<header class="masthead"'),
    html.indexOf("</header>"),
  );
}

describe("CalibrationCertificateHtml", () => {
  it("prints the identity page before any results (§7.8.2.1 + editorial survey)", () => {
    const html = render(massCertificateFixture());
    expect(html.indexOf("Item calibrado")).toBeLessThan(
      html.indexOf("Resultados antes do ajuste"),
    );
    expect(html.indexOf("Padrões e rastreabilidade")).toBeLessThan(
      html.indexOf("Resultados antes do ajuste"),
    );
  });

  it("§7.8.2.1(j): prints the issue date even when it equals the calibration date", () => {
    const data = massCertificateFixture();
    data.dates.performedAtText = "25/06/2026";
    data.dates.issuedAtText = "25/06/2026";
    const html = render(data);
    expect(html).toContain("Calibração");
    expect(html).toContain("Emissão");
    expect(html.match(/25\/06\/2026/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("never prints ± anywhere in the results tables", () => {
    const html = render(massCertificateFixture());
    const tablesOnly = html.slice(
      html.indexOf("Resultados antes do ajuste"),
      html.indexOf("Incerteza de medição"),
    );
    expect(tablesOnly).not.toContain("±");
    expect(tablesOnly).not.toContain("&plusmn;");
    expect(tablesOnly).not.toContain("+/-");
  });

  it("does not uppercase the coverage factor or the Greek nu", () => {
    const html = render(massCertificateFixture());
    expect(html).toContain('class="num no-caps">k<');
    expect(html).toContain("ν(eff)");
  });

  it("§7.8.2.1(d): always ends with an explicit end-of-document mark", () => {
    expect(render(massCertificateFixture())).toContain("Fim do certificado");
  });

  it("§7.8.2.1(l): always states that results refer only to the calibrated item", () => {
    expect(render(massCertificateFixture())).toContain(
      "referem-se exclusivamente ao item calibrado",
    );
  });

  describe("accreditation seal (NIE-Cgcre-009)", () => {
    it("renders the symbol and the ILAC MRA declaration when accredited", () => {
      const html = body(massCertificateFixture());
      expect(html).toContain("masthead__seal");
      expect(html).toContain("ABNT NBR");
      expect(html).toContain(
        "A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.",
      );
    });

    it("suppresses the symbol and says so when NOT accredited", () => {
      const data = massCertificateFixture();
      data.accredited = false;
      const html = body(data);
      expect(html).not.toContain("masthead__seal");
      expect(html).toContain("não estão cobertos pela acreditação");
      expect(html).not.toContain(
        "A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.",
      );
    });

    it("suppresses the symbol when the accreditation number is missing", () => {
      const data = massCertificateFixture();
      data.lab.accreditationNumber = null;
      const html = body(data);
      expect(html).not.toContain("masthead__seal");
    });
  });

  describe("accreditation by a body other than Cgcre", () => {
    it("prints the number as stored, not truncated to six digits under CAL", () => {
      const html = body(a2la());
      expect(html).toContain("7486.01");
      expect(html).not.toContain("748601");
      expect(html).not.toContain("CAL 7486");
    });

    it("prints no seal artwork, only the text block with the body and the standard", () => {
      const top = masthead(body(a2la()));
      expect(top).not.toContain("masthead__seal");
      expect(top).not.toContain("<svg");
      expect(top).toContain('data-accreditation-mark="text"');
      expect(top).toContain(">A2LA<");
      expect(top).toContain("ISO/IEC 17025");
      expect(top).toContain("Acreditação nº");
    });

    it("never claims ABNT NBR or Cgcre", () => {
      const html = body(a2la());
      expect(html).not.toContain("ABNT NBR");
      expect(html).not.toContain("Cgcre");
      expect(html).not.toContain("Inmetro/");

      const withheld = a2la();
      withheld.accredited = false;
      const unsealed = body(withheld);
      expect(unsealed).not.toContain("Cgcre");
      expect(unsealed).toContain(
        "Os resultados deste certificado não estão cobertos pela acreditação do laboratório (A2LA).",
      );
      expect(masthead(unsealed)).not.toContain("data-accreditation-mark");
    });

    it("an unlisted body prints its free-text name", () => {
      const data = massCertificateFixture();
      data.lab.accreditationBodyCode = "other";
      data.lab.accreditationBody = "Organismo Exemplo de Acreditação";
      data.lab.accreditationNumber = "OEA-17025/12";
      const top = masthead(body(data));
      expect(top).toContain("Organismo Exemplo de Acreditação");
      expect(top).toContain("OEA-17025/12");
      expect(top).not.toContain("<svg");
    });

    it("the running header names the body and the international standard", () => {
      const header = certificateHeaderHtmlFor(a2la());
      expect(header).toContain(
        "Laboratório de Calibração acreditado de acordo com a ISO/IEC 17025 pelo organismo de acreditação A2LA, sob o número 7486.01",
      );
      expect(header).not.toContain("Cgcre");
      expect(header).not.toContain("ABNT NBR");

      const withheld = a2la();
      withheld.accredited = false;
      expect(certificateHeaderHtmlFor(withheld)).not.toContain("acreditado");
    });

    it("the running header escapes a free-text body name", () => {
      const data = massCertificateFixture();
      data.lab.accreditationBodyCode = "other";
      data.lab.accreditationBody = "<b>Org</b>";
      data.lab.accreditationNumber = "12";
      const header = certificateHeaderHtmlFor(data);
      expect(header).toContain("&lt;b&gt;Org&lt;/b&gt;");
      expect(header).not.toContain("<b>");
    });

    it("speaks the certificate's language, since no Cgcre sentence is prescribed", () => {
      const data = a2la();
      data.language = "en";
      const top = masthead(body(data));
      expect(top).toContain("Accreditation No.");
      expect(top).not.toContain("Acreditação");
      expect(certificateHeaderHtmlFor(data)).toBe(
        certificateHeaderHtml({
          certificateNumber: data.certificateNumber,
          language: "en",
          accreditationNumberText: "7486.01",
          accreditationBodyName: "A2LA",
        }),
      );
      expect(certificateHeaderHtmlFor(data)).toContain(
        "Calibration laboratory accredited according to ISO/IEC 17025 by the accreditation body A2LA, under number 7486.01",
      );
      expect(certificateHeaderHtmlFor(data)).not.toContain("Laboratório");

      data.accredited = false;
      const unsealed = body(data);
      expect(unsealed).toContain(
        "The results in this certificate are not covered by the laboratory&#x27;s accreditation (A2LA).",
      );
      expect(unsealed).not.toContain("não estão cobertos");
    });

    it("a bilingual certificate gives both languages, French first", () => {
      const data = a2la();
      data.language = "fr-CA+en";
      expect(masthead(body(data))).toContain(
        "Nº d&#x27;accréditation / Accreditation No.",
      );
      const header = certificateHeaderHtmlFor(data);
      expect(header).toContain(
        "Laboratoire d&#39;étalonnage accrédité selon l&#39;ISO/IEC 17025 par l&#39;organisme d&#39;accréditation A2LA, sous le numéro 7486.01",
      );
      expect(header).toContain(
        '<span lang="en" style="display:block;">Calibration laboratory accredited according to ISO/IEC 17025 by the accreditation body A2LA, under number 7486.01</span>',
      );

      data.accredited = false;
      const unsealed = body(data);
      expect(unsealed).toContain(
        "Les résultats de ce certificat ne sont pas couverts par l&#x27;accréditation du laboratoire (A2LA).",
      );
      expect(unsealed).toContain(
        "The results in this certificate are not covered by the laboratory&#x27;s accreditation (A2LA).",
      );
    });
  });

  describe("conditional sections", () => {
    it("§7.8.2.1(n): prints method deviations only when there are any", () => {
      expect(render(massCertificateFixture())).not.toContain(
        "Desvios em relação ao método",
      );

      const data = massCertificateFixture();
      data.methodDeviations = "Ponto de 500 kg não executado.";
      const html = render(data);
      expect(html).toContain("Desvios em relação ao método");
      expect(html).toContain("Ponto de 500 kg não executado.");
    });

    it("§7.8.6.2: prints a conformity statement only when the method declares one", () => {
      expect(render(massCertificateFixture())).not.toContain(
        "Declaração de conformidade",
      );

      const data = massCertificateFixture();
      data.conformity = {
        verdict: "Conforme",
        appliesTo: "Todos os pontos após o ajuste",
        specification: "EMA OIML R 76-1, classe III",
        decisionRule: "Aceitação simples, banda de guarda g = 0 (ILAC-G8)",
      };
      const html = render(data);
      expect(html).toContain("Conforme");
      expect(html).toContain("Todos os pontos após o ajuste");
      expect(html).toContain("EMA OIML R 76-1, classe III");
      expect(html).toContain("Aceitação simples");
    });

    it("§7.8.4.1(c): omits the traceability sentence when it cannot be evidenced", () => {
      const data = massCertificateFixture();
      data.traceabilityStatementText = null;
      const html = render(data);
      expect(html).not.toContain("metrologicamente rastreáveis");
      expect(html).toContain("Padrões e rastreabilidade");
    });

    it("prints repeatability and eccentricity only for methods that produce them", () => {
      const html = render(massCertificateFixture());
      expect(html).toContain("Repetibilidade");
      expect(html).toContain("Excentricidade");
      expect(html).toContain("Leitura 5");
      expect(html).toContain("A (centro)");

      const other = massCertificateFixture();
      other.repeatability = null;
      other.eccentricity = null;
      const bare = render(other);
      expect(bare).not.toContain("Excentricidade");
      expect(bare).not.toContain("Leitura 5");
    });

    it("renders the eccentricity diagram inline, and only once", () => {
      const data = massCertificateFixture();
      if (!data.eccentricity)
        throw new Error("fixture must carry eccentricity");
      data.eccentricity.indicatorSvg =
        '<svg xmlns="http://www.w3.org/2000/svg"><text>Posição do indicador</text></svg>';
      const html = render(data);
      expect(html).toContain("<svg");
      expect(html.match(/Posição do indicador/g)).toHaveLength(1);
    });

    it("omits the diagram when the method declares no indicator", () => {
      const data = massCertificateFixture();
      if (!data.eccentricity)
        throw new Error("fixture must carry eccentricity");
      data.eccentricity.indicatorSvg = null;
      const html = body(data);
      expect(html).toContain("Excentricidade");
      expect(html).not.toContain("ecc__diagram");
    });

    it("keeps section numbering contiguous when sections are skipped", () => {
      const html = render(massCertificateFixture());
      const numbers = [...html.matchAll(/<h2>(\d+)\./g)].map((match) =>
        Number(match[1]),
      );
      expect(numbers.length).toBeGreaterThan(4);
      expect(numbers).toEqual(numbers.map((_, index) => index + 1));
    });
  });

  it("escapes the certificate number in the Gotenberg running header", () => {
    const header = certificateHeaderHtml({
      certificateNumber: '<script>alert("x")</script>',
      accreditationNumberText: "CAL 9999",
    });
    expect(header).not.toContain("<script>");
    expect(header).toContain("&lt;script&gt;");
  });

  it("prints the signatory's handwritten signature when there is one", () => {
    const data = massCertificateFixture();
    data.signatory.signatureImageDataUrl = "data:image/png;base64,AAAA";
    const html = body(data);
    expect(html).toContain("signature__image");
    expect(html).toContain("data:image/png;base64,AAAA");
  });

  it("still authorises by name when the signatory has no image", () => {
    const html = body(massCertificateFixture());
    expect(html).not.toContain("signature__image");
    expect(html).toContain("signature__rule");
    expect(html).toContain("signature__name");
  });

  it("escapes customer-controlled text", () => {
    const data = massCertificateFixture();
    data.customer.name = '<script>alert("xss")</script>';
    data.methodDeviations = "<img src=x onerror=alert(1)>";
    const html = render(data);
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
  });
  describe("REQ-C2-1: the calibrating body", () => {
    it("prints the legal name, CNPJ and address of the laboratory that calibrated", () => {
      const data = massCertificateFixture();
      data.calibratingBody = {
        legalName: "Lab Filial Ltda",
        cnpj: "22.222.222/0001-22",
        addressText: "Av. da Filial, 200 — Pelotas/RS",
      };
      const html = body(data);
      expect(html).toContain("Laboratório calibrador");
      expect(html).toContain("Lab Filial Ltda");
      expect(html).toContain("22.222.222/0001-22");
      expect(html).toContain("Av. da Filial, 200 — Pelotas/RS");
    });

    it("prints nothing for a certificate frozen before it was modelled", () => {
      const html = body(massCertificateFixture());
      expect(html).not.toContain("Laboratório calibrador");
      expect(html).not.toContain("CNPJ do laboratório");
    });
  });

  describe("identifiers labelled by their scheme", () => {
    it("prints the lab's identifiers in the masthead under their own label", () => {
      const data = massCertificateFixture();
      data.lab.cnpj = null;
      data.lab.identifiers = [
        { label: "Ondernemingsnummer", display: "0123.456.749" },
      ];
      const head = masthead(render(data));
      expect(head).toContain("<div>Ondernemingsnummer 0123.456.749</div>");
      expect(head).not.toContain("CNPJ");
    });

    it("prints no lab identifier line when the list is empty", () => {
      const data = massCertificateFixture();
      data.lab.cnpj = null;
      data.lab.identifiers = [];
      expect(masthead(render(data))).not.toContain("CNPJ");
    });

    it("labels the customer's identifier with its scheme, else the generic label", () => {
      const data = massCertificateFixture();
      data.customer.taxId = "DE136695976";
      data.customer.taxIdLabel = "USt-IdNr.";
      const html = body(data);
      expect(html).toContain(
        '<span class="field__label">USt-IdNr.</span><span class="field__value field__value--mono">DE136695976</span>',
      );
      expect(html).not.toContain("CNPJ / CPF");
      data.customer.taxIdLabel = null;
      expect(body(data)).toContain("CNPJ / CPF");
    });

    it("labels the calibrating body's identifier in both languages", () => {
      const data = massCertificateFixture();
      data.language = "fr-CA+en";
      data.calibratingBody = {
        legalName: "Laboratoire Bruxelles SRL",
        cnpj: null,
        identifiers: [{ label: "BCE", display: "0123.456.749" }],
        addressText: "Rue Neuve 1 — 1000 Bruxelles",
      };
      const html = body(data);
      expect(html).toContain("BCE du laboratoire");
      expect(html).toContain("Laboratory BCE");
      expect(html).toContain("0123.456.749");
      expect(html).not.toContain("CNPJ du laboratoire");
    });
  });
});
