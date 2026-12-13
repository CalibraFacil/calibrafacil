import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  ENGINE_VERSION as MATH_ENGINE_VERSION,
  coverageFactorForProbability,
  sampleStandardDeviation,
  welchSatterthwaiteDegreesOfFreedom,
} from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  createMethodExecutionEngine,
  executeCompiledMethod,
  methodEngineMetadata,
} from "@calibra-facil/method-definition";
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
  FAMILIES,
  GUM_TABLE_G2,
} from "./components/landing/uncertainty-section";
import { render } from "./entry-server";
import { CODESPACES_URL, DEPLOYMENT_URL, LICENSE_URL } from "./lib/site";

// The pt-BR pages, rendered as scripts/prerender.mjs renders them. The
// English page has its own suite (app-en.test.tsx), so this file's
// formatters stay in pt-BR.
const HOME = await render("home", "pt-BR");
const NOT_FOUND = await render("not-found", "pt-BR");
const CERTIFICATE_RESULTS = certificateResults();

function ids(html: string): Set<string> {
  return new Set(
    [...html.matchAll(/\sid="([^"]*)"/g)].map((match) => match[1] ?? ""),
  );
}

/** The href of every <a>, in document order. */
function linkTargets(html: string): string[] {
  return [...html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)].map(
    (match) => match[1] ?? "",
  );
}

/** Every opening <a> tag, whole. */
function anchorTags(html: string): string[] {
  return [...html.matchAll(/<a\s[^>]*>/g)].map((match) => match[0]);
}

/** |actual − expected| / |expected|, or |actual| where 0 is expected. */
function relative(actual: number, expected: number): number {
  if (expected === 0) return Math.abs(actual);
  return Math.abs(actual - expected) / Math.abs(expected);
}

/** The alt text of every <img> in a fragment, in order. */
function alts(markup: string): string[] {
  return [...markup.matchAll(/<img\s[^>]*>/g)].map(
    (match) => match[0].match(/\salt="([^"]*)"/)?.[1] ?? "",
  );
}

/** A number as the certificate prints it, decimal comma: "0,00022". */
function printedValue(printed: string): number {
  return Number(printed.replace(",", "."));
}

/** Half a unit of a printed number's last decimal: "0,00022" → 0.000005. */
function halfUnit(printed: string): number {
  return 0.5 * 10 ** -(printed.split(",")[1]?.length ?? 0);
}

/** Every file a fragment's <picture>s point at: src and srcset entries. */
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

/**
 * The visible text of a markup fragment: everything from a "<" to the next ">"
 * (tags and React's <!-- --> markers alike) is skipped by a character scan, not
 * a regex. React escapes a visible "<" or ">" as an entity, so neither is text.
 */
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

/** The markup of the <section> whose id is `id`. */
function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}"`);
  if (start < 0) throw new Error(`no section "${id}"`);
  return html.slice(start, html.indexOf("</section>", start));
}

/** Each <tr> of a fragment, as the text of its <td> cells. */
function bodyRows(markup: string): string[][] {
  return [...markup.matchAll(/<tr[\s>][\s\S]*?<\/tr>/g)]
    .map((row) =>
      [...row[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) =>
        text(cell[1] ?? ""),
      ),
    )
    .filter((cells) => cells.length > 0);
}

/** The calibration numbers a fragment names. */
function calibrations(markup: string): Set<string> {
  return new Set(
    [...markup.matchAll(/CAL-\d{4}-\d{4}/g)].map((match) => match[0]),
  );
}

/** ν as the page prints it. */
function dofLabel(dof: number): string {
  return Number.isFinite(dof) ? String(dof) : "∞";
}

/** A file the site publishes, by its path on the site. */
function publicFile(path: string): string {
  return fileURLToPath(new URL(`../public${path}`, import.meta.url));
}

/** A file at the repository root. */
function rootFile(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`../../../${name}`, import.meta.url)),
    "utf8",
  );
}

/** The command lines of the first ```bash block under a README heading. */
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

/** The Quick start's commands, one per line, continuations (`\\`) joined. */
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
        // The same page in English, French and Spanish (language-link.tsx).
        href !== "/en/" &&
        href !== "/fr/" &&
        href !== "/es/" &&
        // apps/docs, published at /docs by scripts/build-docs.mjs.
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

  it("gives every drawing a text alternative", () => {
    const labels = [...html.matchAll(/<div[^>]*role="img"[^>]*>/g)].map(
      (match) => match[0].match(/aria-label="([^"]*)"/)?.[1] ?? "",
    );

    // In page order. The product itself is screenshots (<img> with alt);
    // the budget and the k table are real tables, not drawings.
    expect(labels.map((label) => label.split(/[:,]/)[0])).toEqual([
      "Gráfico do fator de abrangência k contra os graus de liberdade ν",
      "O aplicativo desktop sem conexão",
      "A política tenant_isolation",
    ]);
    expect(labels.filter((label) => label.length < 60)).toEqual([]);
  });

  it("serves every screenshot in both themes, at two pixel densities, with its size", () => {
    const pictures = [...html.matchAll(/<picture[\s\S]*?<\/picture>/g)].map(
      (match) => match[0],
    );
    expect(pictures.length).toBeGreaterThan(0);
    for (const picture of pictures) {
      const img = picture.match(/<img\s[^>]*>/)?.[0] ?? "";
      expect(img).toMatch(/\swidth="\d+"/);
      expect(img).toMatch(/\sheight="\d+"/);
      expect(img).toContain('loading="lazy"');
      // Two widths per format.
      expect(img.match(/srcSet="([^"]*)"/i)?.[1]?.split(",")).toHaveLength(2);
    }
    // A themed screenshot has its other theme next to it.
    const files = imageFiles(html);
    for (const file of files.filter((path) => path.includes("-light-"))) {
      expect(files).toContain(file.replace("-light-", "-dark-"));
    }
    for (const file of files) {
      expect(() => readFileSync(publicFile(file)), file).not.toThrow();
    }
    // Every themed shot comes in both themes.
    expect(count(html, /<picture data-theme="light"/g)).toBe(
      count(html, /<picture data-theme="dark"/g),
    );
    expect(count(html, /<picture data-theme="dark"/g)).toBeGreaterThan(0);
  });

  it("gives every content image a text alternative and marks the decorative ones", () => {
    const images = [...html.matchAll(/<img\s[^>]*>/g)].map((match) => match[0]);

    // The certificate is a real page; any capture must say what it shows: a
    // real description, or alt="" together with aria-hidden="true" for a
    // decorative one.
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
    const crops = imageFiles(certificate).filter((path) =>
      path.startsWith("/shots/cert-"),
    );
    expect(crops.filter((path) => path.endsWith("-600.webp"))).toEqual([
      "/shots/cert-page-600.webp",
    ]);

    const descriptions = alts(certificate);
    expect(descriptions.some((alt) => alt.includes("CAL-2026-0093"))).toBe(
      true,
    );
    const results = descriptions.find((alt) =>
      alt.includes("resultados da calibração em gramas"),
    );
    // The QR code is shown, and it points at the public portal, never at a
    // development address.
    expect(results).toContain("portal.laboratorio-modelo.example/v/");
    // Each printed row is the engine's value at the certificate's rounding:
    // within half a unit of its last decimal, k to two decimals, ν_eff
    // truncated as the GUM enters the t table (G.4.1), ∞ past the
    // product's cut-off.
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
      expect(row.veff).toBe(
        point.veff >= 1e6 ? "∞" : String(Math.trunc(point.veff)),
      );
    });

    // The demo has no A1 certificate, so its PDF is unsigned, and the
    // verification page shown says so: the page claims an issued,
    // verifiable certificate and states signing once, as a capability,
    // with what the public page shows without it.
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
    expect(verification).toContain("registro encontrado, CAL-2026-0093");
    expect(verification).toContain("não tem assinatura digital");
  });

  it("follows one calibration from the record to the certificate and the portal", () => {
    for (const id of ["produto", "certificado", "portal"]) {
      expect(calibrations(section(html, id)), id).toEqual(
        new Set(["CAL-2026-0093"]),
      );
      // The same customer and instrument in every picture.
      expect(section(html, id), id).toContain("Laticínios Coxilha Branca");
      expect(section(html, id), id).toContain("LCB-BAL-009");
    }
  });

  it("keeps the local development addresses inside the install terminal", () => {
    const install = section(html, "rodar");
    const rest = html.replace(install, "");
    expect(install).toContain("http://localhost:5173");
    expect(install).toContain("admin@laboratorio.test");
    // Pictures included: their descriptions name no dev address either.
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
    // Copied from the screenshot, not built from POINTS: the description
    // must say what the picture shows.
    const record = alts(section(html, "produto"))[0];
    for (const row of [
      "10 g: erro 0,00000 g, U 0,00022 g, k 2,02",
      "20 g: erro −0,00010 g, U 0,00040 g, k 2,01",
      "50 g: erro +0,00009 g, U 0,00090 g, k 2,00",
      "100 g: erro −0,0001 g, U 0,0018 g, k 2,00",
      "200 g: erro 0,0000 g, U 0,0036 g, k 2,00",
    ]) {
      expect(record).toContain(row);
    }
    expect(record).toContain("±0,0036 g");
  });

  it("shows each component's type, distribution, ν, u and share in the budget's cells", () => {
    // Written out by hand from the 10 g point (u_c = 0,109 mg), not from
    // BUDGET, so a wrong component or a broken share() fails here. The
    // budget is the section's first table.
    const budget = section(html, "incerteza");
    expect(bodyRows(budget.slice(0, budget.indexOf("</table>")))).toEqual([
      ["Repetibilidade u(δIrep)", "A", "Normal", "4", "0,045", "17,0 %"],
      [
        "Arredondamento no zero u(δIdig0)",
        "B",
        "Retangular",
        "∞",
        "0,029",
        "7,1 %",
      ],
      [
        "Arredondamento na carga u(δIdigL)",
        "B",
        "Retangular",
        "∞",
        "0,029",
        "7,1 %",
      ],
      [
        "Excentricidade u(δIecc)",
        "B",
        "Retangular",
        "∞",
        "0,000",
        "zero neste ponto",
      ],
      ["Padrões (certificado) u(δmc)", "B", "Normal", "∞", "0,013", "1,5 %"],
      ["Empuxo do ar u(δmB)", "B", "u informada", "∞", "0,089", "67,2 %"],
      ["Deriva dos padrões u(δmD)", "B", "u informada", "∞", "0,004", "0,1 %"],
    ]);
  });

  it("states k with its coverage probability in the budget's result", () => {
    const budget = section(html, "incerteza");
    const results = [
      ...budget.matchAll(
        /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g,
      ),
    ].map((match) => [text(match[1] ?? ""), text(match[2] ?? "")]);

    expect(results).toEqual([
      // The product's report rules: u_c one digit beyond U, so k·u_c
      // reproduces it (2,02 × 0,109 = 0,220 → 0,22); ν_eff truncated.
      ["uc", "0,109 mg"],
      ["νeff", "138"],
      ["k (p ≈ 95,45 %)", fixed(BUDGET_POINT.k, 2)],
      ["U = k·uc", "±0,22 mg"],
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

describe("the engine against GUM Table G.2", () => {
  const dossier = rootFile(
    `validation/math-engine/v${ENGINE_VERSION}/dossier.tex`,
  );
  /** The dossier's p = 95,45 % columns (table, engine) by ν. */
  const dossierRows = new Map(
    [
      ...dossier.matchAll(
        /^\s*(\d+|\\\(\\infty\\\))\s*&\s*[\d,]+\s*&\s*[\d,]+\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&/gm,
      ),
    ].map((match) => [
      match[1]?.startsWith("\\(") ? "∞" : (match[1] ?? ""),
      [match[2], match[3]],
    ]),
  );

  it("prints each row as the dossier of this engine version does", () => {
    expect(dossierRows.size).toBeGreaterThan(10);
    for (const row of GUM_TABLE_G2) {
      expect(dossierRows.get(dofLabel(row.dof)), dofLabel(row.dof)).toEqual([
        row.table,
        row.engine,
      ]);
    }
  });

  it("is what the engine computes for k at p = 95,45 %", () => {
    for (const row of GUM_TABLE_G2) {
      const k = coverageFactorForProbability(COVERAGE_PROBABILITY, row.dof);
      expect(fixed(k, 3), dofLabel(row.dof)).toBe(row.engine);
    }
  });

  it("shows the table on the page, row by row", () => {
    const budget = section(HOME, "incerteza");
    const tables = [...budget.matchAll(/<table[\s\S]*?<\/table>/g)];
    expect(bodyRows(tables[1]?.[0] ?? "")).toEqual(
      GUM_TABLE_G2.map((row) => [
        dofLabel(row.dof),
        row.table,
        row.engine,
        "confere",
      ]),
    );
  });
});

describe("the example calibration", () => {
  const template = TEMPLATE_REGISTRY["weighing-instrument"];

  it("is what the catalog template computes from these inputs, on this engine", () => {
    const engine = createMethodExecutionEngine();
    const compiled = compileMethodDraft(template.buildDraft(), {
      engine,
      engineMetadata: methodEngineMetadata(),
    });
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
            rep_1: point.repeatability[0],
            rep_2: point.repeatability[1],
            rep_3: point.repeatability[2],
            rep_4: point.repeatability[3],
            rep_5: point.repeatability[4],
            excentricidade_max: point.eccentricity,
            carga_excentricidade: EXAMPLE_INPUTS.eccentricityLoad,
            u_empuxo: point.buoyancy,
            u_deriva: point.drift,
          })),
        },
      },
      { engine },
    );

    expect(result.ok).toBe(true);
    expect(result.engineVersion).toBe(ENGINE_VERSION);
    expect(MATH_ENGINE_VERSION).toBe(ENGINE_VERSION);

    /** One output per point, in mg (the template works in g). */
    const perPoint = (key: string, scale = 1000): number[] => {
      const value = result.outputs[key];
      if (!Array.isArray(value)) throw new Error(`${key} is not per point`);
      return value.map((entry) => Number(entry) * scale);
    };
    const close = (actual: number[], expected: number[]) => {
      expect(actual).toHaveLength(expected.length);
      actual.forEach((value, index) =>
        expect(relative(value, expected[index] ?? Number.NaN)).toBeLessThan(
          1e-12,
        ),
      );
    };
    close(
      perPoint("erro"),
      POINTS.map((point) => point.error),
    );
    close(
      perPoint("u_repetibilidade"),
      POINTS.map((point) => point.uRepeatability),
    );
    close(
      perPoint("u_combinada"),
      POINTS.map((point) => point.uc),
    );
    close(
      perPoint("veff", 1),
      POINTS.map((point) => point.veff),
    );
    close(
      perPoint("fator_k", 1),
      POINTS.map((point) => point.k),
    );
    close(
      perPoint("u_expandida"),
      POINTS.map((point) => point.expanded),
    );

    // The budget's components: the template's formula outputs, and the two
    // it takes as entered (buoyancy and drift).
    const budgetIndex = POINTS.indexOf(BUDGET_POINT);
    const entered: Record<string, number> = {
      u_empuxo: BUDGET_POINT.buoyancy * 1000,
      u_deriva: BUDGET_POINT.drift * 1000,
    };
    for (const component of BUDGET) {
      const computed =
        entered[component.key] ?? perPoint(component.key)[budgetIndex] ?? 0;
      expect(relative(computed, component.u), component.key).toBeLessThan(
        1e-12,
      );
    }
  });

  it("uses the components of the template's model, in its order", () => {
    const combined = template.productDefinition.formulas.find(
      (formula) => formula.outputKey === "u_combinada",
    );
    const terms = [...(combined?.expression ?? "").matchAll(/(\w+) \^ 2/g)].map(
      (match) => match[1],
    );

    expect(terms).toEqual(BUDGET.map((component) => component.key));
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
      expect(
        relative(
          sampleStandardDeviation([...point.repeatability]) * 1000,
          point.uRepeatability,
        ),
      ).toBeLessThan(1e-9);

      // Welch–Satterthwaite: only the Type A term has finite degrees of
      // freedom (ν = n − 1 = 4), so it alone enters the denominator.
      const veff = welchSatterthwaiteDegreesOfFreedom(
        point.uc ** 2,
        [point.uRepeatability ** 2],
        [REPEATABILITY_DOF],
      );
      expect(relative(veff, point.veff)).toBeLessThan(1e-9);

      // The template's student_t_inverse_2t truncates ν_eff to an integer
      // first (GUM G.4.1), so k is the t quantile at ⌊ν_eff⌋.
      const k = coverageFactorForProbability(
        COVERAGE_PROBABILITY,
        Math.floor(veff),
      );
      expect(relative(k, point.k)).toBeLessThan(1e-9);
      expect(relative(point.expanded, point.k * point.uc)).toBeLessThan(1e-12);
    }
  });

  it("gets the same ν_eff from the full budget, Type B terms at ν = ∞", () => {
    const veff = welchSatterthwaiteDegreesOfFreedom(
      BUDGET_POINT.uc ** 2,
      BUDGET.map((component) => component.u ** 2),
      BUDGET.map((component) => component.dof),
    );
    expect(relative(veff, BUDGET_POINT.veff)).toBeLessThan(1e-9);
  });
});

/** Width and height from a JPEG's start-of-frame segment. */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset < bytes.length) {
    const marker = bytes.readUInt16BE(offset);
    const length = bytes.readUInt16BE(offset + 2);
    // SOF0..SOF15, except DHT (C4), JPG (C8) and DAC (CC).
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
