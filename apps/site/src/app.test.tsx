import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { loadMathEngine } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  executeCompiledMethod,
} from "@calibra-facil/method-definition";
import { roundsToWrittenFigure } from "@calibra-facil/shared/decimal";
import {
  TEMPLATE_REGISTRY,
  listTemplates,
} from "@calibra-facil/method-templates";

import {
  BUDGET,
  BUDGET_POINT,
  COVERAGE_PROBABILITY,
  ENGINE_VERSION,
  EXAMPLE_INPUTS,
  POINTS,
  REPEATABILITY_DOF,
  fixed,
} from "./components/landing/calibration-example";
import {
  QUICK_START,
  requirements as installRequirements,
} from "./components/landing/run-section";
import { certificateResults } from "./components/landing/shots";
import {
  COVERAGE_FACTORS,
  DOSSIER_URL,
  ENGINE_PIN_URL,
  FAMILIES,
} from "./components/landing/uncertainty-section";
import { render } from "./entry-server";
import { SITE_LOCALES } from "./i18n";
import {
  CODESPACES_URL,
  DEPLOYMENT_URL,
  LICENSE_URL,
  REPOSITORY_URL,
} from "./lib/site";

const LOCALE_HOMES = await SITE_LOCALES.reduce<Promise<Map<string, string>>>(
  async (previous, locale) => {
    const homes = await previous;
    homes.set(locale, await render("home", locale));
    return homes;
  },
  Promise.resolve(new Map()),
);
const HOME = await render("home", "pt-BR");
const NOT_FOUND = await render("not-found", "pt-BR");
const CERTIFICATE_RESULTS = certificateResults();

function ids(html: string): Set<string> {
  return new Set(
    [...html.matchAll(/\sid="([^"]*)"/g)].map((match) => match[1] ?? ""),
  );
}

function linkTargets(html: string): string[] {
  return [...html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)].map(
    (match) => match[1] ?? "",
  );
}

function anchorTags(html: string): string[] {
  return [...html.matchAll(/<a\s[^>]*>/g)].map((match) => match[0]);
}

const engine = await loadMathEngine();

function degreesOfFreedom(dof: number): string {
  return Number.isFinite(dof) ? String(dof) : "Infinity";
}

function coverageFactor(dof: number): string {
  return engine.coverageFactor({
    coverageProbability: String(COVERAGE_PROBABILITY),
    degreesOfFreedom: degreesOfFreedom(dof),
    degreesOfFreedomRule: "truncated",
  }).coverageFactor;
}

function relative(actual: number, expected: number): number {
  if (expected === 0) return Math.abs(actual);
  return Math.abs(actual - expected) / Math.abs(expected);
}

function alts(markup: string): string[] {
  return [...markup.matchAll(/<img\s[^>]*>/g)].map((match) =>
    (match[0].match(/\salt="([^"]*)"/)?.[1] ?? "")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&"),
  );
}

function printedValue(printed: string): number {
  return Number(printed.replace(",", "."));
}

function halfUnit(printed: string): number {
  return 0.5 * 10 ** -(printed.split(",")[1]?.length ?? 0);
}

function imageFiles(markup: string): string[] {
  const files = new Set<string>();
  for (const match of markup.matchAll(/\s(?:src|srcSet|srcset)="([^"]*)"/g)) {
    for (const entry of (match[1] ?? "").split(",")) {
      const path = entry.trim().split(/\s+/)[0];
      if (path?.startsWith("/shots/")) files.add(path);
    }
  }
  return [...files];
}

function count(html: string, pattern: RegExp): number {
  return [...html.matchAll(pattern)].length;
}

function text(markup: string): string {
  let visible = "";
  let insideTag = false;
  for (const character of markup) {
    if (character === "<") insideTag = true;
    else if (character === ">") insideTag = false;
    else if (!insideTag) visible += character;
  }
  return visible.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}"`);
  if (start < 0) throw new Error(`no section "${id}"`);
  return html.slice(start, html.indexOf("</section>", start));
}

function bodyRows(markup: string): string[][] {
  return [...markup.matchAll(/<tr[\s>][\s\S]*?<\/tr>/g)]
    .map((row) =>
      [...row[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) =>
        text(cell[1] ?? ""),
      ),
    )
    .filter((cells) => cells.length > 0);
}

function calibrations(markup: string): Set<string> {
  return new Set(
    [...markup.matchAll(/CAL-\d{4}-\d{4}/g)].map((match) => match[0]),
  );
}

function dofLabel(dof: number): string {
  return Number.isFinite(dof) ? String(dof) : "∞";
}

function publicFile(path: string): string {
  return fileURLToPath(new URL(`../public${path}`, import.meta.url));
}

function rootFile(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`../../../${name}`, import.meta.url)),
    "utf8",
  );
}

function readmeCommands(readme: string, heading: string): string[] {
  const start = readme.indexOf(`\n## ${heading}\n`);
  if (start < 0) throw new Error(`README has no "## ${heading}"`);
  const block = readme.slice(start).match(/```bash\n([\s\S]*?)```/)?.[1];
  if (!block) throw new Error(`no bash block under "## ${heading}"`);
  return block
    .split("\n")
    .map((line) => line.replace(/\s+#.*$/, "").trim())
    .filter(Boolean);
}

function quickStartCommands(): string[] {
  return QUICK_START.replace(/ \\\n\s*/g, " ")
    .split("\n")
    .map((line) => line.trim());
}

describe("home page", () => {
  const html = HOME;

  it("links every in-page anchor to a section that exists", () => {
    const sections = ids(html);
    const anchors = linkTargets(html)
      .filter((href) => href.startsWith("/#") || href.startsWith("#"))
      .map((href) => href.slice(href.indexOf("#") + 1));

    expect(anchors.length).toBeGreaterThan(0);
    expect(anchors.filter((anchor) => !sections.has(anchor))).toEqual([]);
  });

  it("only links within the page, to the docs or out to absolute URLs", () => {
    const internalPaths = linkTargets(html).filter(
      (href) =>
        href.startsWith("/") &&
        !href.startsWith("/#") &&
        href !== "/" &&
        href !== "/en/" &&
        href !== "/fr/" &&
        href !== "/es/" &&
        href !== "/docs/",
    );

    expect(internalPaths).toEqual([]);
  });

  it("opens every external link in a new tab without an opener", () => {
    const external = anchorTags(html).filter((tag) =>
      /href="https?:\/\//.test(tag),
    );

    expect(external.length).toBeGreaterThan(0);
    expect(
      external.filter(
        (tag) =>
          !tag.includes('target="_blank"') ||
          !tag.includes('rel="noopener noreferrer"'),
      ),
    ).toEqual([]);
  });

  it("has one h1 and the page landmarks", () => {
    expect(count(html, /<h1[\s>]/g)).toBe(1);
    expect(count(html, /<main[\s>]/g)).toBe(1);
    expect(count(html, /<header[\s>]/g)).toBe(1);
    expect(count(html, /<footer[\s>]/g)).toBe(1);
    expect(html).toContain('href="#conteudo"');
    expect(ids(html).has("conteudo")).toBe(true);
  });

  it("labels every section by a heading that exists", () => {
    const sectionTags = [...html.matchAll(/<section\s[^>]*>/g)].map(
      (match) => match[0],
    );
    const labels = sectionTags.map(
      (tag) => tag.match(/aria-labelledby="([^"]*)"/)?.[1],
    );

    expect(sectionTags.length).toBeGreaterThanOrEqual(5);
    expect(labels.filter((label) => !label || !ids(html).has(label))).toEqual(
      [],
    );
  });

  it("serves every screenshot in both themes, at two pixel densities, with its size", () => {
    const pictures = [...html.matchAll(/<picture[\s\S]*?<\/picture>/g)]
      .map((match) => match[0])
      .filter((picture) => picture.includes("/shots/"));
    expect(pictures.length).toBeGreaterThan(0);
    for (const picture of pictures) {
      const img = picture.match(/<img\s[^>]*>/)?.[0] ?? "";
      expect(img).toMatch(/\swidth="\d+"/);
      expect(img).toMatch(/\sheight="\d+"/);
      expect(img).toContain('loading="lazy"');
      expect(img.match(/srcSet="([^"]*)"/i)?.[1]?.split(",")).toHaveLength(2);
    }
    const files = imageFiles(html);
    for (const file of files.filter((path) => path.includes("-light-"))) {
      expect(files).toContain(file.replace("-light-", "-dark-"));
    }
    for (const file of files) {
      expect(() => readFileSync(publicFile(file)), file).not.toThrow();
    }
    expect(count(html, /<picture data-theme="light"/g)).toBe(
      count(html, /<picture data-theme="dark"/g),
    );
    expect(count(html, /<picture data-theme="dark"/g)).toBeGreaterThan(0);
  });

  it("opens on the app: the hero's picture, described, before the five points", () => {
    const hero = section(html, "produto");
    expect(imageFiles(hero)).toContain("/shots/desk-light-1344.webp");
    expect(imageFiles(hero)).toContain("/shots/desk-phone-dark-1200.webp");
    expect(alts(hero)[0]).toContain("um notebook mostra no CalibraFácil");
    expect(hero.indexOf("/shots/desk-")).toBeLessThan(hero.indexOf("<ol"));
  });

  it("gives every content image a text alternative and marks the decorative ones", () => {
    const images = [...html.matchAll(/<img\s[^>]*>/g)].map((match) => match[0]);

    const unlabelled = images.filter((tag) => {
      const alt = tag.match(/\salt="([^"]*)"/)?.[1];
      if (alt === undefined) return true;
      if (alt === "") return !tag.includes('aria-hidden="true"');
      return alt.trim().length < 3;
    });
    expect(unlabelled).toEqual([]);
  });

  it("shows crops of the calibration's issued certificate, with its numbers, and says it is unsigned", () => {
    const certificate = section(html, "certificado");
    expect(
      imageFiles(certificate).filter((path) =>
        path.startsWith("/shots/cert-page-"),
      ),
    ).toEqual(["/shots/cert-page-600.webp", "/shots/cert-page-1200.webp"]);

    const descriptions = alts(certificate);
    expect(descriptions.some((alt) => alt.includes("CAL-2026-0054"))).toBe(
      true,
    );
    const results = descriptions.find((alt) =>
      alt.includes("resultados da calibração em gramas"),
    );
    expect(results).toContain("portal.laboratorio-modelo.example/v/");
    expect(CERTIFICATE_RESULTS).toHaveLength(POINTS.length);
    CERTIFICATE_RESULTS.forEach((row, index) => {
      const point = POINTS[index];
      if (!point) throw new Error("no point");
      expect(results).toContain(
        `${row.point}, erro ${row.error}, U ${row.expanded}, k ${row.k}, ν(eff) ${row.veff}`,
      );
      expect(
        Math.abs(printedValue(row.expanded) - point.expanded / 1000),
      ).toBeLessThanOrEqual(halfUnit(row.expanded));
      expect(
        Math.abs(printedValue(row.error) - point.error / 1000),
      ).toBeLessThanOrEqual(halfUnit(row.error));
      expect(row.k).toBe(fixed(point.k, 2));
      expect(row.point).toBe(`${point.mRef.toFixed(4).replace(".", ",")} g`);
      expect(row.veff).toBe(
        point.veff >= 1e6
          ? "∞"
          : point.veff > 100
            ? ">100"
            : String(Math.trunc(point.veff)),
      );
    });

    expect(text(html)).not.toMatch(/certificado assinado/i);
    expect(count(text(html), /PAdES/g)).toBe(1);
    expect(text(certificate)).toContain(
      "a página avisa que o PDF não tem assinatura",
    );
  });

  it("shows the public page the QR code opens, as it reads", () => {
    const verification = alts(section(html, "certificado")).find((alt) =>
      alt.startsWith("A página pública de verificação"),
    );
    expect(verification).toContain("registro encontrado, CAL-2026-0054");
    expect(verification).toContain("não tem assinatura digital");
    expect(verification).toContain(
      "o idioma do certificado, português do Brasil",
    );
  });

  it("follows one calibration from the hero to the certificate and the record", () => {
    expect(calibrations(section(html, "produto"))).toEqual(
      new Set(["CAL-2026-0054"]),
    );
    expect(section(html, "portal")).toContain("Laticínios Coxilha Branca");
    for (const id of ["certificado", "dia-a-dia"]) {
      expect(calibrations(section(html, id)), id).toEqual(
        new Set(["CAL-2026-0054"]),
      );
      expect(section(html, id), id).toContain("Laticínios Coxilha Branca");
      expect(section(html, id), id).toContain("LCB-BAL-018");
    }
  });

  it("keeps the local development addresses inside the install terminal", () => {
    const install = section(html, "rodar");
    const rest = html.replace(install, "");
    expect(install).toContain("http://localhost:5173");
    expect(install).toContain("admin@laboratorio.test");
    expect(rest).not.toMatch(/localhost|\.test\b/);
  });

  it("says once, for the whole page, that the names and data are fictitious", () => {
    expect(count(text(html), /fictícios/g)).toBe(1);
  });

  it("names the license and no copyright holder: the project has no company behind it", () => {
    const footer = html.slice(html.indexOf("<footer"));
    expect(footer).toContain(`href="${LICENSE_URL}"`);
    expect(text(footer)).toContain("licença MIT");
    expect(text(html)).not.toMatch(/copyright|©/i);
  });

  it("ends no heading with a period", () => {
    const headings = [
      ...html.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/g),
    ].map((match) => text(match[2] ?? ""));
    expect(headings.length).toBeGreaterThan(5);
    expect(headings.filter((heading) => heading.endsWith("."))).toEqual([]);
  });

  it("describes the record's results as the lab app prints them", () => {
    const record = alts(section(html, "dia-a-dia"))[0];
    for (const row of [
      "10,0000 g: erro 0,00000 g, U 0,00025 g, k 2,08",
      "20,0000 g: erro −0,00010 g, U 0,00040 g, k 2,01",
      "50,0000 g: erro −0,00011 g, U 0,00091 g, k 2,00",
      "100,0000 g: erro 0,0000 g, U 0,0018 g, k 2,00",
      "200,0000 g: erro 0,0000 g, U 0,0036 g, k 2,00",
    ]) {
      expect(record).toContain(row);
    }
    expect(record).toContain("±0,0036 g, no ponto de 200,0000 g");
  });

  it("shows each component's type, distribution, ν, u and share in the budget's cells", () => {
    const budget = section(html, "incerteza");
    expect(bodyRows(budget.slice(0, budget.indexOf("</table>")))).toEqual([
      ["Repetibilidade u(δIrep)", "A", "Normal", "4", "0,071", "33,9 %"],
      [
        "Arredondamento no zero u(δIdig0)",
        "B",
        "Retangular",
        "∞",
        "0,029",
        "5,7 %",
      ],
      [
        "Arredondamento na carga u(δIdigL)",
        "B",
        "Retangular",
        "∞",
        "0,029",
        "5,7 %",
      ],
      ["Excentricidade u(δIecc)", "B", "Retangular", "∞", "0,006", "0,2 %"],
      ["Padrões (certificado) u(δmc)", "B", "Normal", "∞", "0,010", "0,7 %"],
      ["Empuxo do ar u(δmB)", "B", "u informada", "∞", "0,089", "53,8 %"],
      ["Deriva dos padrões u(δmD)", "B", "Retangular", "∞", "0,004", "0,1 %"],
    ]);
  });

  it("shows in the hero each point's error and uncertainty, as the certificate prints them", () => {
    const hero = section(html, "produto");
    const columns = [...hero.matchAll(/<a\s[^>]*aria-label="([^"]*)"/g)].map(
      (match) => match[1] ?? "",
    );
    expect(columns).toHaveLength(POINTS.length);
    CERTIFICATE_RESULTS.forEach((row, index) => {
      const label = columns[index] ?? "";
      expect(label).toContain(`Ponto de ${POINTS[index]?.nominal} g`);
      expect(label).toContain(`incerteza ${row.expanded} g, k ${row.k}`);
      expect(text(hero)).toContain(`±${row.expanded}`);
    });
  });

  it("states k with its coverage probability in the budget's result", () => {
    const budget = section(html, "incerteza");
    const results = [
      ...budget.matchAll(
        /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g,
      ),
    ].map((match) => [text(match[1] ?? ""), text(match[2] ?? "")]);

    expect(results).toEqual([
      ["U = k·uc", "±0,25 mg"],
      ["uc", "0,121 mg"],
      ["νeff", "34"],
      ["k (p ≈ 95,45 %)", fixed(BUDGET_POINT.k, 2)],
    ]);
  });
});

describe("methods section", () => {
  it("lists exactly the templates in the platform catalog", () => {
    const listed = FAMILIES.map((family) => family.template);
    expect(new Set(listed)).toEqual(new Set(Object.keys(TEMPLATE_REGISTRY)));
    expect(listed).toHaveLength(Object.keys(TEMPLATE_REGISTRY).length);
  });

  it("calls them drafts, once and plainly, because every template is one", () => {
    for (const template of listTemplates()) {
      expect(template.governance?.reviewStatus, template.key).toBe(
        "draft_pending_revalidation",
      );
    }
    const html = HOME;
    const start = html.indexOf('id="metodos"');
    const methods = html.slice(start, html.indexOf("</section>", start));
    expect(text(methods)).toContain("Todos são rascunhos");

    const rows = [
      ...methods.matchAll(/<li[^>]*data-template="([^"]+)"[^>]*>/g),
    ];
    expect(rows.map((row) => row[1])).toEqual(
      FAMILIES.map((family) => family.template),
    );
    expect(html).not.toMatch(/métodos prontos|método padrão|recomendado/i);
  });
});

const DOSSIER = `validation/math-engine/v${ENGINE_VERSION}/dossier.tex`;
const DOSSIER_EXISTS = existsSync(
  fileURLToPath(new URL(`../../../${DOSSIER}`, import.meta.url)),
);

function threeDecimalTable(dossier: string): string {
  const end = dossier.indexOf("\\label{tab:three}");
  const start = dossier.lastIndexOf("\\begin{table}", end);
  if (start < 0 || end < 0)
    throw new Error("no table tab:three in the dossier");
  return dossier.slice(start, end);
}

describe.skipIf(!DOSSIER_EXISTS)("the dossier of this engine version", () => {
  it("prints each row of the page's table in its three-decimal table, reference and engine", () => {
    const table = threeDecimalTable(rootFile(DOSSIER));
    expect(table).toContain("independent reference");
    expect(table).toContain("p = 0{,}9545");
    const dossierRows = new Map(
      [
        ...table.matchAll(
          /^\s*(\d+|\\\(\\infty\\\))\s*&\s*[\d,]+\s*&\s*[\d,]+\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&/gm,
        ),
      ].map((match) => [
        match[1]?.startsWith("\\(") ? "∞" : (match[1] ?? ""),
        [match[2], match[3]],
      ]),
    );
    expect(dossierRows.size).toBeGreaterThan(10);
    for (const row of COVERAGE_FACTORS) {
      expect(dossierRows.get(dofLabel(row.dof)), dofLabel(row.dof)).toEqual([
        row.reference,
        row.engine,
      ]);
    }
  });

  it("finds in GUM Table G.2 the one cell the page says the GUM prints wrong", () => {
    const dossier = rootFile(DOSSIER);
    expect(dossier).toMatch(/all 168 cells of GUM Table G\.2\s+but one/);
    expect(dossier).toMatch(/\\gdiff\{1\{,\}70\}\{1\{,\}69\}/);
  });
});

describe("the coverage factors against the independent reference", () => {
  it("names the version of the engine it was checked against", () => {
    expect(engine.identity.engineVersion).toBe(ENGINE_VERSION);
  });

  it("is what the engine computes for k at p = 0,9545 exactly, rounded to three places", () => {
    expect(COVERAGE_PROBABILITY).toBe(0.9545);
    for (const row of COVERAGE_FACTORS) {
      const k = coverageFactor(row.dof);
      expect(
        roundsToWrittenFigure(k, row.engine.replace(",", ".")),
        `${dofLabel(row.dof)}: ${k}`,
      ).toBe(true);
    }
  });

  it("shows the table on the page, row by row", () => {
    const budget = section(HOME, "incerteza");
    const tables = [...budget.matchAll(/<table[\s\S]*?<\/table>/g)];
    expect(bodyRows(tables[1]?.[0] ?? "")).toEqual(
      COVERAGE_FACTORS.map((row) => [
        dofLabel(row.dof),
        row.reference,
        row.engine,
        "confere",
      ]),
    );
  });

  it.each(SITE_LOCALES)(
    "labels it as a reference and the engine, never as GUM Table G.2 (%s)",
    (locale) => {
      const html = LOCALE_HOMES.get(locale) ?? "";
      const budget = section(html, "incerteza");
      const table = [...budget.matchAll(/<table[\s\S]*?<\/table>/g)][1]?.[0];
      expect(table).toBeDefined();
      const header = text(table?.match(/<thead[\s\S]*?<\/thead>/)?.[0] ?? "");
      const caption = text(
        table?.match(/<caption[\s\S]*?<\/caption>/)?.[0] ?? "",
      );
      expect(header).not.toMatch(/G\.2/);
      expect(caption).not.toMatch(/G\.2|GUM/);
      expect(caption).toMatch(/0[.,]9545|95[.,]45/);
      expect(text(budget)).toMatch(/167\D+168/);
      expect(text(budget)).not.toMatch(
        /(?:G\.2|GUM)[^.;]*(?:3[.,]307|2[.,]005)/,
      );
    },
  );

  it("links the dossier and the test that pins the engine to files of this repository", () => {
    const budget = section(HOME, "incerteza");
    const links = linkTargets(budget);
    expect(links).toContain(DOSSIER_URL);
    expect(links).toContain(ENGINE_PIN_URL);
    for (const url of [DOSSIER_URL, ENGINE_PIN_URL]) {
      const path = url.replace(
        new RegExp(`^${REPOSITORY_URL}/(?:tree|blob)/main/`),
        "",
      );
      expect(path, url).not.toBe(url);
      expect(
        existsSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url))),
        path,
      ).toBe(true);
    }
    expect(DOSSIER_URL).toMatch(
      new RegExp(
        `/validation/math-engine/v${ENGINE_VERSION.replaceAll(".", "\\.")}$`,
      ),
    );
  });
});

describe("the example calibration", () => {
  const template = TEMPLATE_REGISTRY["weighing-instrument"];

  it("is what the catalog template computes from these inputs, on this engine", () => {
    const compiled = compileMethodDraft(template.buildDraft(), { engine });
    if (!compiled.ok) {
      throw new Error(
        compiled.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n"),
      );
    }
    const result = executeCompiledMethod(
      compiled.method,
      {
        inputs: {
          pontos_pesagem: POINTS.map((point) => ({
            m_ref: point.mRef,
            indicacao: point.indication,
            incerteza_padrao: point.standardExpanded,
            k_referencia: EXAMPLE_INPUTS.standardCoverageFactor,
            resolucao: EXAMPLE_INPUTS.resolution,
            u_empuxo: point.buoyancy,
            deriva: point.drift,
          })),
          repetibilidade: [
            {
              carga: `${EXAMPLE_INPUTS.repeatabilityLoad} g`,
              ...Object.fromEntries(
                EXAMPLE_INPUTS.repeatability.map((reading, index) => [
                  `leitura_${index + 1}`,
                  reading,
                ]),
              ),
            },
          ],
          excentricidade: EXAMPLE_INPUTS.eccentricityPositions.map(
            (indicacao, index) => ({ posicao: String(index + 2), indicacao }),
          ),
          indicacao_centro: EXAMPLE_INPUTS.eccentricityCentre,
          carga_excentricidade: EXAMPLE_INPUTS.eccentricityLoad,
        },
      },
      { engine },
    );

    expect(result.ok).toBe(true);
    expect(result.engine.engineVersion).toBe(ENGINE_VERSION);

    const model = result.measurementModelResults.find(
      (entry) => entry.key === "erro_indicacao",
    );
    const rows = model && Array.isArray(model.result) ? model.result : [];
    expect(model?.degreesOfFreedomRule).toBe("truncated");
    expect(rows).toHaveLength(POINTS.length);
    const inMilligrams = (text: string | undefined) => Number(text) * 1000;
    POINTS.forEach((point, index) => {
      const row = rows[index];
      const near = (actual: number, expected: number) =>
        expect(relative(actual, expected), `${point.nominal} g`).toBeLessThan(
          1e-12,
        );
      near(inMilligrams(row?.value), point.error);
      near(
        inMilligrams(
          row?.budget.find((line) => line.symbol === "dI_rep")
            ?.standardUncertainty,
        ),
        point.uRepeatability,
      );
      near(inMilligrams(row?.combinedStandardUncertainty), point.uc);
      near(Number(row?.effectiveDegreesOfFreedom), point.veff);
      near(Number(row?.coverageFactor), point.k);
      near(inMilligrams(row?.expandedUncertainty), point.expanded);
      expect(row?.coverageDegreesOfFreedom).toBe(
        String(Math.floor(point.veff)),
      );
    });

    const budgetRow = rows[POINTS.indexOf(BUDGET_POINT)];
    const uncertain = (budgetRow?.budget ?? [])
      .filter((line) => Number(line.standardUncertainty) !== 0)
      .map((line) => line.symbol);
    expect(BUDGET.map((component) => component.key).sort()).toEqual(
      uncertain.sort(),
    );
    for (const component of BUDGET) {
      const line = budgetRow?.budget.find(
        (entry) => entry.symbol === component.key,
      );
      expect(
        relative(inMilligrams(line?.standardUncertainty), component.u),
        component.key,
      ).toBeLessThan(1e-12);
    }
  });

  it("is the template's measurand", () => {
    expect(template.governance?.measurand).toContain("E = indicação − m_ref");
  });

  it("combines the budget's components into u_c by root sum of squares", () => {
    const sumOfSquares = BUDGET.reduce(
      (sum, component) => sum + component.u * component.u,
      0,
    );
    expect(relative(Math.sqrt(sumOfSquares), BUDGET_POINT.uc)).toBeLessThan(
      1e-12,
    );
  });

  it("recomputes E, s, ν_eff, k and U = k·u_c for every point", () => {
    for (const point of POINTS) {
      expect((point.indication - point.mRef) * 1000).toBeCloseTo(
        point.error,
        9,
      );
      const repeatability = engine.typeA({
        observations: EXAMPLE_INPUTS.repeatability.map(String),
      });
      expect(
        relative(
          Number(repeatability.sampleStandardDeviation) * 1000,
          point.uRepeatability,
        ),
      ).toBeLessThan(1e-9);

      const welch = engine.welchSatterthwaite({
        terms: {
          rep: {
            scaledUncertainty: String(point.uRepeatability),
            degreesOfFreedom: String(REPEATABILITY_DOF),
          },
          rest: {
            scaledUncertainty: String(
              Math.sqrt(point.uc ** 2 - point.uRepeatability ** 2),
            ),
          },
        },
      });
      const veff = Number(welch.effectiveDegreesOfFreedom);
      expect(relative(veff, point.veff)).toBeLessThan(1e-9);

      const k = Number(coverageFactor(veff));
      expect(relative(k, point.k)).toBeLessThan(1e-9);
      expect(relative(point.expanded, point.k * point.uc)).toBeLessThan(1e-12);
    }
  });

  it("gets the same ν_eff from the full budget, Type B terms at ν = ∞", () => {
    const welch = engine.welchSatterthwaite({
      terms: Object.fromEntries(
        BUDGET.map((component) => [
          component.key,
          {
            scaledUncertainty: String(component.u),
            degreesOfFreedom: degreesOfFreedom(component.dof),
          },
        ]),
      ),
    });
    const veff = Number(welch.effectiveDegreesOfFreedom);
    expect(relative(veff, BUDGET_POINT.veff)).toBeLessThan(1e-9);
  });
});

function jpegSize(bytes: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset < bytes.length) {
    const marker = bytes.readUInt16BE(offset);
    const length = bytes.readUInt16BE(offset + 2);
    if (
      marker >= 0xffc0 &&
      marker <= 0xffcf &&
      ![0xffc4, 0xffc8, 0xffcc].includes(marker)
    ) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error("no start-of-frame segment");
}

describe("install instructions", () => {
  const readme = rootFile("README.md");

  it("runs the README's Quick start, command for command", () => {
    expect(quickStartCommands()).toEqual(readmeCommands(readme, "Quick start"));
  });

  it("sends self-hosting to the guide the README points to", () => {
    expect(readme).toContain("\n## Self-hosting\n");
    expect(readme).toContain("DEPLOYMENT.md");
    expect(section(HOME, "rodar")).toContain(`href="${DEPLOYMENT_URL}"`);
  });

  it("asks for the Node.js and pnpm the repository pins", () => {
    const node = rootFile(".nvmrc").trim();
    const rootPackage: unknown = JSON.parse(rootFile("package.json"));
    const packageManager =
      typeof rootPackage === "object" && rootPackage !== null
        ? Reflect.get(rootPackage, "packageManager")
        : undefined;
    const pnpm = String(packageManager).match(/^pnpm@(\d+)\./)?.[1];
    expect(node).toMatch(/^\d+$/);
    expect(pnpm).toBeDefined();

    const requirements = readme.match(/^Requirements: (.*)$/m)?.[1] ?? "";
    expect(requirements).toContain(`**Node.js ${node}**`);
    expect(requirements).toContain(`**pnpm ${pnpm}**`);
    expect(requirements).toContain("**Bun 1.x**");

    expect(installRequirements()).toContain(
      `Node.js ${node}, pnpm ${pnpm}, Bun 1.x e Docker`,
    );
  });

  it("offers the README's Codespaces route", () => {
    expect(readme).toContain(CODESPACES_URL);
    expect(HOME).toContain(`href="${CODESPACES_URL}"`);
  });
});

describe("published images", () => {
  const publicDir = fileURLToPath(new URL("../public/", import.meta.url));

  it("declares the Open Graph image at its real size", () => {
    const indexHtml = readFileSync(
      fileURLToPath(new URL("../index.html", import.meta.url)),
      "utf8",
    );
    const content = (property: string) =>
      indexHtml.match(
        new RegExp(`property="${property}"\\s+content="([^"]*)"`),
      )?.[1];

    const image = content("og:image");
    expect(image).toMatch(/\/og-image\.jpg$/);
    const size = jpegSize(readFileSync(`${publicDir}og-image.jpg`));
    expect(content("og:image:width")).toBe(String(size.width));
    expect(content("og:image:height")).toBe(String(size.height));
  });

  it("asks no other origin for anything: fonts, scripts and styles are local", () => {
    const indexHtml = readFileSync(
      fileURLToPath(new URL("../index.html", import.meta.url)),
      "utf8",
    );
    const styles = readFileSync(
      fileURLToPath(new URL("./styles.css", import.meta.url)),
      "utf8",
    );
    expect(indexHtml).not.toMatch(
      /<(?:script|link)\b[^>]*(?:src|href)="https?:/,
    );
    expect(styles).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//);
    expect(styles).not.toMatch(/@import\s+["']?(?:url\()?https?:/);
  });
});

describe("not-found page", () => {
  const html = NOT_FOUND;

  it("renders a way back home", () => {
    expect(html).toContain("Página não encontrada");
    expect(linkTargets(html)).toContain("/");
  });

  it("has one h1", () => {
    expect(count(html, /<h1[\s>]/g)).toBe(1);
  });
});
