/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CalibrationCertificateHtml } from "./CalibrationCertificateHtml.js";
import { massCertificateFixture } from "./fixtures.js";
import type { CalibrationCertificateData } from "./types.js";

function everyBlock(): CalibrationCertificateData {
  const data = massCertificateFixture();
  data.conformity = {
    verdict: "Conforme",
    appliesTo: "Erro de indicação em todos os pontos",
    specification: "EMA OIML R 76-1, classe III",
    decisionRule: "Aceitação simples (ILAC-G8:09/2019 §4.2.1)",
  };
  data.observations = "Instrumento ajustado antes da calibração.";
  data.methodDeviations = "Nenhum ponto repetido.";
  return data;
}

describe("golden pt-BR certificate layout", () => {
  it("prints the same bytes as before the certificate languages", async () => {
    await expect(
      `${renderToStaticMarkup(<CalibrationCertificateHtml data={everyBlock()} />)}\n`,
    ).toMatchFileSnapshot("./__golden__/pt-BR/every-block.html");
  });

  it("an unaccredited fixture prints the same bytes as before", async () => {
    const data = everyBlock();
    data.accredited = false;
    await expect(
      `${renderToStaticMarkup(<CalibrationCertificateHtml data={data} />)}\n`,
    ).toMatchFileSnapshot("./__golden__/pt-BR/every-block-unaccredited.html");
  });
});

describe("layout 1.7.0: the capacity and scale interval labels", () => {
  function labels(data: CalibrationCertificateData): string {
    return renderToStaticMarkup(<CalibrationCertificateHtml data={data} />);
  }

  it("print the instrument type's terms on a certificate frozen under 1.7.0", () => {
    const nl = labels({ ...massCertificateFixture(), language: "nl" });
    expect(nl).toContain("Maximaal weegvermogen");
    expect(nl).toContain("Werkelijke afleeseenheid");
    expect(nl).not.toContain("Schaalwaarde");
    expect(
      labels({ ...massCertificateFixture(), language: "es-MX" }),
    ).toContain("Alcance máximo");
    expect(
      labels({ ...massCertificateFixture(), language: "pt-PT+en" }),
    ).toContain("Capacidade máxima");
    expect(
      labels({ ...massCertificateFixture(), language: "fr-CA+en" }),
    ).toContain("Portée maximale");
  });

  it("keep the earlier words on a certificate frozen before 1.7.0", () => {
    const nl = labels({
      ...massCertificateFixture(),
      language: "nl+en",
      textRevision: "before-1.7",
    });
    expect(nl).toContain("Capaciteit");
    expect(nl).toContain("Schaalwaarde");
    expect(nl).not.toContain("Maximaal weegvermogen");
    expect(
      labels({
        ...massCertificateFixture(),
        language: "es",
        textRevision: "before-1.7",
      }),
    ).toContain(">Capacidad<");
  });
});
