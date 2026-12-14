import { describe, expect, it } from "vitest";

import { readGoldenAct, readGoldenPage } from "./fixtures";
import {
  actCategoryOf,
  actNumber,
  actRefs,
  brandsIn,
  classesIn,
  familyMembersIn,
  isBlockPage,
  modelsIn,
  pamListOf,
  parseResultPage,
  readActText,
  readEmenta,
  scopeOf,
} from "./pam";

const scalePage = readGoldenPage("balanca-1.html");
const waterPage = readGoldenPage("hidrometro-1.html");
const livePage = readGoldenPage("balanca-1-2026-12-14.html");
const names = (ementa: string) => modelsIn(ementa).map((model) => model.name);

describe("result pages", () => {
  it("reads the ten acts of a page, newest first", () => {
    const rows = parseResultPage(scalePage);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({
      seqAto: 8894,
      number: 530,
      year: 2026,
      date: "2026-08-28",
      status: "em_vigor",
      hasPdf: true,
    });
    expect(rows[0]?.ementa).toBe(
      "Aprovar os modelos da família INPSC-XXXX-ID-12B 4.0, de instrumentos de pesagem não automáticos,classe de exatidão III, marca INOVE",
    );
    expect(rows.map((row) => row.number)).toEqual([
      530, 507, 494, 499, 475, 457, 449, 371, 421, 432,
    ]);
  });

  it("still reads the page as the site serves it today", () => {
    const rows = parseResultPage(livePage);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({ seqAto: 8935, number: 698, year: 2026 });
    expect(rows.every((row) => row.hasPdf)).toBe(true);
  });

  it("reads the water meters' page the same way", () => {
    const rows = parseResultPage(waterPage);
    expect(rows).toHaveLength(10);
    expect(
      rows.every(
        (row) => row.seqAto > 0 && /^\d{4}-\d{2}-\d{2}$/.test(row.date),
      ),
    ).toBe(true);
  });

  it("gives an act without its full text no PDF and skips a row without a status", () => {
    const withoutPdf = scalePage.replace(/PAM008894\.pdf/g, "nada.pdf");
    expect(parseResultPage(withoutPdf)[0]?.hasPdf).toBe(false);
    const withoutStatus = scalePage.replace(
      "-- Em vigor</strong>",
      "--</strong>",
    );
    expect(parseResultPage(withoutStatus)[0]?.seqAto).not.toBe(8894);
  });

  it("keeps only the year of a date the site mistyped", () => {
    const mistyped = scalePage.replace("de 28/08/2026", "de 27/29/2026");
    expect(parseResultPage(mistyped)[0]?.date).toBe("2026-01-01");
  });

  it("tells the firewall's block page apart", () => {
    expect(isBlockPage("<title>Aplicação Bloqueada</title>")).toBe(true);
    expect(isBlockPage(scalePage)).toBe(false);
  });
});

describe("ementa", () => {
  it("reads a family with wildcards, its class and its brand", () => {
    const reading = readEmenta(
      "Aprovar os modelos da família VTX-xxx de instrumentos de pesagem não automáticos, classe de exatidão III, marca Mettler Toledo",
    );
    expect(reading.category).toBe("aprovacao");
    expect(reading.models).toEqual([{ name: "VTX-xxx", family: true }]);
    expect(reading.classes).toEqual(["III"]);
    expect(reading.brands).toEqual(["Mettler Toledo"]);
  });

  it("keeps a comma inside a model's name and splits a list", () => {
    expect(
      names(
        "Aprovar os modelos UJ-H, UJ-H 0,75, UJ-H 1,5 e UJ-H 2,5 de medidores de volume de água",
      ),
    ).toEqual(["UJ-H", "UJ-H 0,75", "UJ-H 1,5", "UJ-H 2,5"]);
    expect(
      names("Aprovar os modelos 3104B, 3106,3107 e 3109 de balança"),
    ).toEqual(["3104B", "3106", "3107", "3109"]);
  });

  it("reads a prefix with a group of endings as one model per ending", () => {
    expect(
      names("os modelos MARK( 160 /220 ; 330 e  500 ) de instrumento"),
    ).toEqual(["MARK 160", "MARK 220", "MARK 330", "MARK 500"]);
  });

  it("reads a range of models, never a range of loads", () => {
    expect(names("Aprovar os modelos 8217/1 a 8217/6 de instrumento")).toEqual([
      "8217/1",
      "8217/2",
      "8217/3",
      "8217/4",
      "8217/5",
      "8217/6",
    ]);
    expect(
      modelsIn("Aprovar o modelo UL-20, para pesagem de 5 a 30 kg, marca X."),
    ).toEqual([{ name: "UL-20", family: false }]);
  });

  it("joins two models with an upper-case E only when they share a start", () => {
    expect(names("dos modelos WT3000 E WT3000-I, marca WEIGHTECH")).toEqual([
      "WT3000",
      "WT3000-I",
    ]);
    expect(modelsIn("Aprovar o modelo KN E 10001 de instrumento")).toEqual([
      { name: "KN E 10001", family: false },
    ]);
  });

  it("reads slash-joined families apart and keeps LAxxx/A whole", () => {
    expect(
      modelsIn("Aprovar os modelos da Família LAxxx/A de instrumentos"),
    ).toEqual([{ name: "LAxxx/A", family: true }]);
  });

  it("names no model for 'o modelo supra' or 'os modelos abaixo descritos'", () => {
    expect(
      modelsIn("Alterar o item 3 do modelo supra, de instrumento"),
    ).toEqual([]);
    expect(
      modelsIn("Aprovar os modelos abaixo descritos, de instrumento"),
    ).toEqual([]);
  });

  it("reads two brands of one plate and a list an aditivo adds", () => {
    expect(
      brandsIn(
        "de instrumento de pesagem, marca TOLEDO ou PRIX, aprovado pela",
      ),
    ).toEqual(["TOLEDO", "PRIX"]);
    expect(brandsIn("A marca se aplica ainda aos modelos X")).toEqual([]);
    expect(brandsIn("Aprovar o modelo X1, marca DE LEO.")).toEqual(["DE LEO"]);
  });

  it("reads an inclusion as one, with its parent act", () => {
    const reading = readEmenta(
      "Incluir os modelos KN E 10001 e KN CD 20/01 na Portaria Inmetro/Dimel n.º 344, de 23 de novembro de 2010",
    );
    expect(reading.category).toBe("inclusao");
    expect(reading.models.map((model) => model.name)).toEqual([
      "KN E 10001",
      "KN CD 20/01",
    ]);
    expect(reading.refs).toEqual([{ number: 344, year: 2010 }]);
    expect(
      actCategoryOf("Aprovar a inclusão dos modelos X na Portaria 1/1996"),
    ).toBe("inclusao");
  });

  it("reads short act references only after nº or inside a list of them", () => {
    expect(
      actRefs("Portarias INMETRO/DIMEL nºs 122/96 e 088/98, relativas"),
    ).toEqual([
      { number: 122, year: 1996 },
      { number: 88, year: 1998 },
    ]);
    expect(actRefs("o modelo KN CD 20/01 de instrumento")).toEqual([]);
  });

  it("reads old and new water-meter classes", () => {
    expect(
      classesIn("tipo mecânico, classe de exatidão B(H) e A(V), marca X"),
    ).toEqual(["B(H)", "A(V)"]);
    expect(classesIn("eletrônico, digitais, classe III.")).toEqual(["III"]);
  });

  it("leaves automatic weighing out and tells a road scale and an indicator", () => {
    expect(
      scopeOf(
        "balanca",
        "Aprovar o modelo X de instrumento de pesagem automático em movimento",
      ),
    ).toBe("fora");
    expect(
      scopeOf(
        "balanca",
        "Aprovar o modelo X de instrumento de pesagem não automático rodoviário",
      ),
    ).toBe("balanca_rodoviaria");
    expect(
      scopeOf("indicador", "Aprovar o modelo X de dispositivo indicador"),
    ).toBe("indicador");
    expect(pamListOf("Aprovar o modelo X de taxímetro")).toBeNull();
    expect(pamListOf("Aprovar o modelo X de hidrômetro")).toBe("hidrometro");
  });
});

describe("act texts", () => {
  it("reads VTX-xxx (424/2026, pdf.js): parties, the family's envelope, d = e, Min, n and temperature", () => {
    const act = readActText(readGoldenAct("portaria-424-2026.pdfjs.txt"));
    expect(act.name).toBe("Portaria Inmetro 424/2026");
    expect(act.brand).toBe("Mettler Toledo");
    expect(act.models).toEqual([{ name: "VTX-xxx", family: true }]);
    expect(act.requerente).toEqual({
      name: "Mettler-Toledo Indústria e Comércio Ltda",
      cnpj: "49.372.576/0001-79",
    });
    expect(act.fabricante?.name).toBe("Mettler - Toledo, LLC");
    expect(act.plate).toEqual({
      classes: ["III"],
      max: { from: 50000, to: 250000, unit: "kg" },
      e: { from: 5, unit: "kg" },
      dEqualsE: true,
      n: { to: 10000, unit: "" },
      minLoad: "20.e",
      temperature: { from: -10, to: 40 },
    });
    expect(act.confidence).toBe(1);
  });

  it("reads LAxxx/A (599/2024) the same from pdf.js and from pdftotext", () => {
    for (const name of [
      "portaria-599-2024.pdfjs.txt",
      "portaria-599-2024.layout.txt",
    ]) {
      const act = readActText(readGoldenAct(name));
      expect(act.brand, name).toBe("Mettler Toledo");
      expect(act.models, name).toEqual([{ name: "LAxxx/A", family: true }]);
      expect(act.plate.classes, name).toEqual(["I", "II"]);
      expect(act.plate.max, name).toEqual({ from: 82, to: 6200, unit: "g" });
      expect(act.plate.e, name).toEqual({ from: 0.001, unit: "g" });
      expect(act.plate.d, name).toEqual({ from: 0.0001, unit: "g" });
    }
  });

  it("reads an old act (187/2000) from its prose", () => {
    const act = readActText(readGoldenAct("portaria-187-2000.layout.txt"));
    expect(act.name).toBe("Portaria Inmetro 187/2000");
    expect(act.brand).toBe("TOLEDO");
  });

  it("names the act an aditivo adds to (46/2013)", () => {
    const act = readActText(readGoldenAct("portaria-46-2013.layout.txt"));
    expect(act.name).toBe("Portaria Inmetro 46/2013");
    expect(act.parent).toEqual({ number: 123, year: 1997 });
    expect(act.brand).toBe("Toledo");
  });

  it("takes the class from Art. 1 when the table lost it (342/2022)", () => {
    const act = readActText(readGoldenAct("portaria-342-2022.layout.txt"));
    expect(act.models.map((model) => model.name)).toEqual(["DP30-T"]);
    expect(act.plate.classes).toEqual(["III"]);
    expect(act.requerente?.name).toBe("ELGIN S/A");
  });

  it("lists a family's members from its table (8/2012)", () => {
    const act = readActText(readGoldenAct("portaria-8-2012.pdfjs.txt"));
    expect(act.models).toEqual([{ name: "AD", family: true }]);
    expect(act.members).toContain("AD200");
    expect(act.members).toContain("AD5002");
    expect(act.members).not.toContain("AD");
  });

  it("reads members across a header row and in a spaced family's rows", () => {
    expect(
      familyMembersIn("Modelo   R8-20.0   R8-20.1   R8-20.2", [
        { name: "R8-20", family: true },
      ]),
    ).toEqual(["R8-20.0", "R8-20.1", "R8-20.2"]);
    expect(
      familyMembersIn(
        ["PR 30/100   100   0,05", "PR 30/200   200   0,1"].join("\n"),
        [{ name: "PR 30", family: true }],
      ),
    ).toEqual(["PR 30/100", "PR 30/200"]);
    expect(
      familyMembersIn("AD200   210   0,01", [{ name: "AD200", family: false }]),
    ).toEqual([]);
  });

  it("reads numbers as the acts print them", () => {
    expect(actNumber("50.000")).toBe(50000);
    expect(actNumber("0,0001")).toBe(0.0001);
    expect(actNumber("2200")).toBe(2200);
    expect(actNumber("1.250,5")).toBe(1250.5);
    expect(actNumber("abc")).toBeUndefined();
  });
});
