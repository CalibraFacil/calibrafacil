import { existsSync, readFileSync } from "node:fs";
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
  INPUT_FINGERPRINT,
  POINTS,
  REPEATABILITY_DOF,
  fixed,
  grams,
  signed,
} from "./components/landing/calibration-example";
import { FAMILIES } from "./components/landing/methods-section";
import { COVERAGE_ROWS } from "./components/landing/product-tour";
import { TRACKS } from "./components/landing/run-section";
import { render } from "./entry-server";
import { CODESPACES_URL } from "./lib/site";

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

/** |actual − expected| / |expected|. */
function relative(actual: number, expected: number): number {
  return Math.abs(actual - expected) / Math.abs(expected);
}

function count(html: string, pattern: RegExp): number {
  return [...html.matchAll(pattern)].length;
}

/**
 * The visible text of a markup fragment: comments (React's <!-- --> markers
 * included) and tags dropped. The stripping repeats until nothing changes, so
 * a fragment that reassembles into a tag once an inner one is removed cannot
 * survive a single pass.
 */
function text(markup: string): string {
  let stripped = markup;
  let previous: string;
  do {
    previous = stripped;
    stripped = stripped.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]*>/g, "");
  } while (stripped !== previous);
  // Whatever "<" is left opens no tag (an unterminated "<!--", say): React's
  // markup writes a visible "<" as "&lt;", so a raw one is never text.
  return stripped
    .replace(/</g, "")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The markup of the illustration whose text alternative starts with `label`,
 * up to the next illustration (or the end of the page).
 */
function illustration(html: string, label: string): string {
  const start = html.indexOf(`role="img" aria-label="${label}`);
  if (start < 0) throw new Error(`no illustration labelled "${label}…"`);
  const next = html.indexOf('role="img"', start + 1);
  return html.slice(start, next < 0 ? undefined : next);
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

/** A track's commands, one per line, continuation lines (`\\`) joined. */
function trackCommands(title: string): string[] {
  const track = TRACKS.find((candidate) => candidate.title === title);
  if (!track) throw new Error(`no track "${title}"`);
  return track.steps
    .flatMap((step) => (step.command ? [step.command] : []))
    .join("\n")
    .replace(/ \\\n\s*/g, " ")
    .split("\n")
    .map((line) => line.trim());
}

describe("home page", () => {
  const html = render("home");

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

  it("gives every product illustration a text alternative", () => {
    const illustrations = [...html.matchAll(/<div[^>]*role="img"[^>]*>/g)].map(
      (match) => match[0],
    );

    // Execution, uncertainty budget, certificate, client portal, desktop.
    expect(illustrations).toHaveLength(5);
    expect(
      illustrations.filter((tag) => !/aria-label="[^"]{20,}"/.test(tag)),
    ).toEqual([]);
  });

  it("gives every content image a text alternative and marks the decorative ones", () => {
    const images = [...html.matchAll(/<img\s[^>]*>/g)].map((match) => match[0]);

    expect(images.length).toBeGreaterThan(0);
    // Every image says what it is: a real description, or alt="" together
    // with aria-hidden="true" for a decorative one (the logo mark next to
    // the wordmark). A missing alt, or an empty alt on an image that is not
    // marked decorative, fails.
    const unlabelled = images.filter((tag) => {
      const alt = tag.match(/\salt="([^"]*)"/)?.[1];
      if (alt === undefined) return true;
      if (alt === "") return !tag.includes('aria-hidden="true"');
      return alt.trim().length < 3;
    });
    expect(unlabelled).toEqual([]);
    // The hero screenshot is content, so it carries a description.
    expect(html).toMatch(
      /<img [^>]*alt="Painel do sistema do laboratório[^"]{40,}"/,
    );
  });

  it("shows every point's error, U and k in the execution table's cells", () => {
    const rows = bodyRows(
      illustration(html, "Tela de execução de uma calibração de balança"),
    );
    expect(rows).toEqual(
      POINTS.map((point) => [
        `${point.nominal} g`,
        grams(point.indication),
        signed(point.error, 2),
        fixed(point.expanded, 2),
        fixed(point.k, 2),
      ]),
    );
  });

  it("puts error, U and k in the certificate's cells, with the coverage probability under them", () => {
    const certificate = illustration(html, "Certificado de calibração em PDF");
    expect(bodyRows(certificate)).toEqual(
      POINTS.map((point) => [
        `${point.nominal} g`,
        signed(point.error, 2),
        fixed(point.expanded, 2),
        fixed(point.k, 2),
      ]),
    );
    expect(text(certificate)).toContain(
      "U = k·uc, para uma probabilidade de abrangência de aproximadamente 95,45 %",
    );
  });

  it("shows each component's type, distribution, ν, u and share in the budget's cells", () => {
    // Written out by hand from the 200 g point (u_c = 0,114 mg), not from
    // BUDGET, so a wrong component or a broken share() fails here.
    expect(
      bodyRows(illustration(html, "Orçamento de incerteza do ponto")),
    ).toEqual([
      ["Repetibilidade u(δIrep)", "A", "Normal", "4", "0,055", "23,1 %"],
      [
        "Arredondamento no zero u(δIdig0)",
        "B",
        "Retangular",
        "∞",
        "0,029",
        "6,4 %",
      ],
      [
        "Arredondamento na carga u(δIdigL)",
        "B",
        "Retangular",
        "∞",
        "0,029",
        "6,4 %",
      ],
      ["Excentricidade u(δIecc)", "B", "Retangular", "∞", "0,058", "25,6 %"],
      ["Padrões (certificado) u(δmc)", "B", "Normal", "∞", "0,050", "19,2 %"],
      ["Empuxo do ar u(δmB)", "B", "u informada", "∞", "0,040", "12,3 %"],
      ["Deriva dos padrões u(δmD)", "B", "u informada", "∞", "0,030", "6,9 %"],
    ]);
  });

  it("lists the verification page's own checks under its verdict", () => {
    const certificate = illustration(html, "Certificado de calibração em PDF");
    const checks = [
      ...certificate.matchAll(
        /<dt[^>]*>([\s\S]*?)<\/dt>[\s\S]*?<dd[^>]*>([\s\S]*?)<\/dd>/g,
      ),
    ].map((match) => [text(match[1] ?? ""), text(match[2] ?? "")]);
    const portalPage = rootFile(
      "apps/portal/src/features/verification/verification-page.tsx",
    );
    const portalLabels = [
      ...portalPage.matchAll(/<VerdictCheck\s+label="([^"]+)"/g),
    ].map((match) => match[1]);

    expect(text(certificate)).toContain("Certificado autêntico");
    // The value ends in the state; the time stamp's carries its time before
    // it, as the portal's row does, in formatInstant's "date-time" form.
    expect(
      checks
        .slice(-portalLabels.length)
        .map(([label, value]) => [label, value?.replace(/^.* (?=OK$)/, "")]),
    ).toEqual(portalLabels.map((label) => [label, "OK"]));
    expect(portalLabels).toContain("Carimbo do tempo");
    expect(checks.find(([label]) => label === "Carimbo do tempo")?.[1]).toMatch(
      /^\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2} OK$/,
    );
  });

  it("states k with its coverage probability in the budget's result", () => {
    const budget = illustration(html, "Orçamento de incerteza do ponto");
    const results = [
      ...budget.matchAll(
        /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g,
      ),
    ].map((match) => [text(match[1] ?? ""), text(match[2] ?? "")]);

    expect(results).toEqual([
      ["uc", `${fixed(BUDGET_POINT.uc, 3)} mg`],
      ["νeff", String(Math.floor(BUDGET_POINT.veff))],
      ["k (p ≈ 95,45 %)", fixed(BUDGET_POINT.k, 2)],
      ["U = k·uc", `${fixed(BUDGET_POINT.expanded, 2)} mg`],
    ]);
  });
});

describe("methods section", () => {
  it("lists exactly the templates in the platform catalog", () => {
    const listed = FAMILIES.map((family) => family.template);
    expect(new Set(listed)).toEqual(new Set(Object.keys(TEMPLATE_REGISTRY)));
    expect(listed).toHaveLength(Object.keys(TEMPLATE_REGISTRY).length);
  });

  it("calls them drafts, in the lede and on every card, because every template is one", () => {
    for (const template of listTemplates()) {
      expect(template.governance?.reviewStatus, template.key).toBe(
        "draft_pending_revalidation",
      );
    }
    const html = render("home");
    const section = html.slice(
      html.indexOf('id="metodos"'),
      html.indexOf("</section>", html.indexOf('id="metodos"')),
    );
    const lede = section.match(
      /<h2[\s\S]*?<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/,
    )?.[1];
    expect(text(lede ?? "")).toContain("Todos são rascunhos");

    const cards = [
      ...section.matchAll(/<li data-template="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g),
    ];
    expect(cards.map((card) => card[1])).toEqual(
      FAMILIES.map((family) => family.template),
    );
    expect(
      cards.filter((card) => !text(card[2] ?? "").includes("rascunho")),
    ).toEqual([]);
    expect(html).not.toMatch(/métodos prontos|método padrão|recomendado/i);
  });
});

function templateDefinition(key: string) {
  if (!(key in TEMPLATE_REGISTRY)) throw new Error(`no template "${key}"`);
  const template = listTemplates().find((entry) => entry.key === key);
  if (!template) throw new Error(`no template "${key}"`);
  return template;
}
const templateFormula = (key: string, output: string) =>
  templateDefinition(key).productDefinition.formulas.find(
    (entry) => entry.outputKey === output,
  )?.expression;

describe("the coverage factor in the product tour", () => {
  const html = render("home");
  /** The visible text of the tour's row for `basis`. */
  const rowText = (basis: string) => {
    const row = html.match(
      new RegExp(`<li[^>]*data-coverage="${basis}"[^>]*>([\\s\\S]*?)</li>`),
    )?.[1];
    if (!row) throw new Error(`no coverage row "${basis}"`);
    return text(row).replace(/ /g, " ");
  };
  const STUDENT_T_9545 =
    "if_zero(u_repetibilidade, 2, student_t_inverse_2t(0.0455, veff))";

  it("has one row for every template in the catalog", () => {
    const listed = COVERAGE_ROWS.flatMap((row) => row.templates);
    expect(new Set(listed)).toEqual(new Set(Object.keys(TEMPLATE_REGISTRY)));
    expect(listed).toHaveLength(Object.keys(TEMPLATE_REGISTRY).length);
  });

  it("says what each row's templates do to get k", () => {
    for (const row of COVERAGE_ROWS) {
      const words = rowText(row.basis);
      for (const key of row.templates) {
        const { productDefinition, citations } = templateDefinition(key);
        const models = productDefinition.measurementModels ?? [];
        const label = `${row.basis}: ${key}`;
        switch (row.basis) {
          case "student-t-95.45":
            // k is the two-tailed t at α = 0.0455 with ν_eff, 2 when the
            // Type A repeatability is zero; U = k·u_c.
            expect(templateFormula(key, "fator_k"), label).toBe(STUDENT_T_9545);
            expect(templateFormula(key, "u_expandida"), label).toBe(
              "fator_k * u_combinada",
            );
            expect(words).toContain("t de Student, 95,45 %");
            expect(words).toContain("graus de liberdade efetivos");
            expect(words).toContain("k = 2 se a repetibilidade for zero");
            break;
          case "student-t-95":
            // No fixed k: the engine derives it from ν_eff at p = 0.95.
            expect(models.length, label).toBeGreaterThan(0);
            for (const model of models) {
              expect(model.coverageProbability, label).toBe(0.95);
              expect(model.coverageFactor, label).toBeUndefined();
            }
            expect(templateFormula(key, "fator_k"), label).toBeUndefined();
            expect(words).toContain("t de Student, 95 %");
            expect(words).toContain("graus de liberdade efetivos");
            break;
          case "k2-cg15":
            // U = 2·u_c although the budget has a Type A repeatability term,
            // the cg-15 §5.1.5.4 recommendation.
            expect(templateFormula(key, "fator_k"), label).toBeUndefined();
            expect(templateFormula(key, "u_expandida"), label).toBe(
              "2 * u_combinada",
            );
            expect(
              templateFormula(key, "u_repetibilidade"),
              label,
            ).toBeDefined();
            expect(citations.join(" "), label).toMatch(/EURAMET cg-15/);
            expect(words).toContain("k = 2");
            expect(words).toContain("Tipo A");
            expect(words).toContain("EURAMET cg-15");
            break;
          case "k2-type-b":
            // A fixed k = 2 on a model whose inputs are all Type B (ν = ∞).
            expect(models.length, label).toBeGreaterThan(0);
            for (const model of models) {
              expect(model.coverageFactor, label).toBe(2);
              // The schema leaves a quantity untyped; its JSON says enough.
              const quantities = JSON.stringify(model.quantities);
              expect(model.quantities.length, label).toBeGreaterThan(0);
              expect(quantities, label).not.toContain('"type_a"');
              const dofs = [
                ...quantities.matchAll(/"degreesOfFreedom":([^,}]+)/g),
              ].map((match) => match[1]);
              expect(
                dofs.filter((dof) => dof !== '"Infinity"'),
                label,
              ).toEqual([]);
            }
            expect(
              templateFormula(key, "u_repetibilidade"),
              label,
            ).toBeUndefined();
            expect(words).toContain("k = 2");
            expect(words).toContain("Tipo B");
            break;
          default: {
            // A new basis must get its own checks, not pass silently.
            const unhandled: never = row.basis;
            throw new Error(
              `no checks for coverage basis ${String(unhandled)}`,
            );
          }
        }
      }
    }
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
            excentricidade_max: EXAMPLE_INPUTS.eccentricityMaxDifference,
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
    expect(result.inputFingerprint).toBe(
      `execution-input:${INPUT_FINGERPRINT}`,
    );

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
    expect(trackCommands("Na sua máquina")).toEqual(
      readmeCommands(readme, "Quick start"),
    );
  });

  it("runs the README's Self-hosting, command for command", () => {
    expect(trackCommands("No seu servidor")).toEqual(
      readmeCommands(readme, "Self-hosting"),
    );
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

    const note = TRACKS.find((track) => track.title === "Na sua máquina")?.note;
    expect(note).toContain(`Node.js ${node}, pnpm ${pnpm}, Bun 1.x e Docker`);
  });

  it("offers the README's Codespaces route", () => {
    expect(readme).toContain(CODESPACES_URL);
    expect(render("home")).toContain(`href="${CODESPACES_URL}"`);
  });
});

/** Width and height of a WebP (lossy VP8, lossless VP8L or extended VP8X). */
function webpSize(bytes: Buffer): { width: number; height: number } {
  const chunk = bytes.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    return {
      width: 1 + bytes.readUIntLE(24, 3),
      height: 1 + bytes.readUIntLE(27, 3),
    };
  }
  if (chunk === "VP8 ") {
    return {
      width: bytes.readUInt16LE(26) & 0x3fff,
      height: bytes.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`not a WebP chunk: ${chunk}`);
}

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

  it("declares the hero's real aspect ratio on every source", () => {
    const html = render("home");
    const sources = [...html.matchAll(/<source\s[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => tag.includes('srcSet="/hero/'));
    expect(sources.length).toBeGreaterThan(0);
    for (const tag of sources) {
      const first = tag.match(/srcSet="([^ ]+)/)?.[1] ?? "";
      const declaredWidth = Number(tag.match(/\swidth="(\d+)"/)?.[1]);
      const declaredHeight = Number(tag.match(/\sheight="(\d+)"/)?.[1]);
      const webp = first.replace(/\.avif$/, ".webp");
      const size = webpSize(readFileSync(`${publicDir}${webp.slice(1)}`));
      // The declared box and the file agree to within a pixel of rounding.
      expect(
        Math.abs(declaredHeight - (declaredWidth * size.height) / size.width),
        first,
      ).toBeLessThan(1);
    }
  });

  it("ships every file the hero's srcsets name", () => {
    const html = render("home");
    const files = [
      ...html.matchAll(/(?:src|srcSet|srcset)="([^"]+)"/g),
    ].flatMap((match) =>
      (match[1] ?? "")
        .split(",")
        .map((candidate) => candidate.trim().split(/\s+/)[0] ?? "")
        .filter((path) => path.startsWith("/hero/")),
    );

    expect(files.length).toBeGreaterThanOrEqual(24);
    expect(
      files.filter((file) => !existsSync(`${publicDir}${file.slice(1)}`)),
    ).toEqual([]);
  });
});

describe("not-found page", () => {
  const html = render("not-found");

  it("renders a way back home", () => {
    expect(html).toContain("Página não encontrada");
    expect(linkTargets(html)).toContain("/");
  });

  it("has one h1", () => {
    expect(count(html, /<h1[\s>]/g)).toBe(1);
  });
});
