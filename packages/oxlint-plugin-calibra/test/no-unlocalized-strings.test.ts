import { describe, expect, it, vi } from "vitest";
import { expectClean, expectViolation } from "./harness.ts";

const RULE = "no-unlocalized-strings";

vi.setConfig({ testTimeout: 30_000 });

const WEB = "apps/web/src/features/jobs/panel.tsx";

describe("calibra/no-unlocalized-strings (real oxlint)", () => {
  it("REQ-I18N-LINT-1: reports pt-BR JSX text", async () => {
    const output = await expectViolation(RULE, {
      [WEB]: "export const c = <p>Salvar certificado</p>;\n",
    });
    expect(output).toContain("Salvar certificado");
  });

  it("REQ-I18N-LINT-2: reports a literal in a text attribute or a label prop", async () => {
    await expectViolation(RULE, {
      [WEB]: 'export const c = <button aria-label="Fechar" />;\n',
    });
    await expectViolation(RULE, {
      "apps/portal/src/features/a.tsx":
        'export const c = <Field emptyLabel={"Nenhum item"} />;\n',
    });
    await expectViolation(RULE, {
      "packages/ui/src/components/a.tsx":
        'export const c = <input placeholder="Buscar" />;\n',
    });
    await expectViolation(RULE, {
      [WEB]: 'export const c = <DataTable itemName="instrumentos" />;\n',
    });
  });

  it("REQ-I18N-LINT-3: reports literals rendered as children, through ?: && ??", async () => {
    await expectViolation(RULE, {
      [WEB]: 'export const c = (ok: boolean) => <p>{ok ? "Sim" : "Não"}</p>;\n',
    });
    await expectViolation(RULE, {
      [WEB]: 'export const c = (n?: string) => <p>{n ?? "Sem nome"}</p>;\n',
    });
  });

  it("REQ-I18N-LINT-4: reports a literal handed to a toast", async () => {
    await expectViolation(RULE, {
      [WEB]:
        'declare const toast: { error(m: string): void };\nexport const f = () => toast.error("Não foi possível salvar");\n',
    });
  });

  it("REQ-I18N-LINT-5: reports t at module level, not inside a function", async () => {
    const output = await expectViolation(RULE, {
      [WEB]:
        'import { t } from "@lingui/core/macro";\nexport const LABEL = t`Salvar`;\n',
    });
    expect(output).toContain("module level");
    await expectClean(RULE, {
      [WEB]:
        'import { t, msg } from "@lingui/core/macro";\nexport const LABEL = msg`Salvar`;\nexport function Save() { return <b>{t`Salvar`}</b>; }\nexport const f = () => t`Salvar`;\n',
    });
  });

  it("REQ-I18N-LINT-6: lets through wrapped text and text that reads the same everywhere", async () => {
    await expectClean(RULE, {
      [WEB]: [
        'import { t } from "@lingui/core/macro";',
        'import { Trans } from "@lingui/react/macro";',
        "export const C = () => (",
        '  <div className="flex gap-2" data-slot="x" aria-label={t`Fechar`}>',
        "    <Trans>Salvar <b>agora</b></Trans>",
        "    <span>PDF</span> <span>CNPJ</span> <span>kgf</span> <span>°C</span>",
        "    <span>Calibra Fácil</span> <span>—</span> <span>12,5</span>",
        '    <Icon labelClassName="font-medium" variant="outline" />',
        "  </div>",
        ");",
        "",
      ].join("\n"),
    });
  });

  it("REQ-I18N-LINT-7: leaves tests, other apps and the catalogs alone", async () => {
    await expectClean(RULE, {
      "apps/web/src/features/jobs/panel.test.tsx":
        "export const c = <p>Salvar</p>;\n",
      "apps/api/src/x.tsx": "export const c = <p>Salvar</p>;\n",
      "packages/email/src/x.tsx": "export const c = <p>Salvar</p>;\n",
    });
  });
});
