import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type {
  BillingPartySnapshot,
  LegacyBillingPartySnapshot,
} from "@calibra-facil/shared/tax";
import { EINVOICE_FORMAT_SPECS, type EInvoiceFormat } from "./formats.js";
import { generateEInvoiceXml } from "./generate.js";
import { isValidIban } from "./map.js";
import { SCENARIOS } from "./scenarios.testing.js";
import type { EInvoiceSource } from "./source.js";
import {
  runRuleSet,
  validateXsd,
  type RuleSet,
  type XsdRoot,
} from "./validation.testing.js";

const FIXTURES = fileURLToPath(new URL("../fixtures/", import.meta.url));
const UPDATE = process.env.UPDATE_GOLDEN === "1";

const SAXONJS_BIG_INTEGER_RULES = new Set(["BR-DE-19", "DE-R-019"]);

const RULES: Readonly<Record<EInvoiceFormat, readonly RuleSet[]>> = {
  "xrechnung-ubl": ["en16931-ubl", "xrechnung-ubl"],
  "xrechnung-cii": ["en16931-cii", "xrechnung-cii"],
  "factur-x": ["en16931-cii"],
  "en16931-cii": ["en16931-cii"],
  "en16931-ubl": ["en16931-ubl"],
  "peppol-bis": ["en16931-ubl", "peppol-ubl"],
};

function xsdRoot(format: EInvoiceFormat, creditNote: boolean): XsdRoot {
  if (EINVOICE_FORMAT_SPECS[format].syntax === "cii") return "cii";
  return creditNote ? "ubl-credit-note" : "ubl-invoice";
}

function legacyParty(party: BillingPartySnapshot): LegacyBillingPartySnapshot {
  if (party.version === undefined) return party;
  return {
    name: party.legalName ?? party.name,
    legalName: party.tradeName,
    kind: party.kind,
    country: party.country,
    address: party.address,
    identifiers: party.identifiers,
    taxRegistrations: party.taxRegistrations,
  };
}

function legacySource(source: EInvoiceSource): EInvoiceSource {
  return {
    ...source,
    seller: legacyParty(source.seller),
    buyer: legacyParty(source.buyer),
  };
}

const cases = SCENARIOS.flatMap((scenario) =>
  scenario.formats.map((format) => ({ scenario, format })),
);

describe("golden e-invoices", () => {
  it.each(
    cases.map(
      (entry) => [`${entry.scenario.name} ${entry.format}`, entry] as const,
    ),
  )(
    "%s matches its fixture and passes the XSD and the official rules",
    async (_label, { scenario, format }) => {
      const generated = generateEInvoiceXml(scenario.source, format);
      if (!generated.ok) {
        throw new Error(`Problems: ${JSON.stringify(generated.problems)}`);
      }
      const fixture = `${FIXTURES}${scenario.name}.${format}.xml`;
      if (UPDATE || !existsSync(fixture)) {
        mkdirSync(FIXTURES, { recursive: true });
        writeFileSync(fixture, generated.xml);
      }
      expect(generated.xml).toBe(readFileSync(fixture, "utf8"));

      const xsdErrors = await validateXsd(
        generated.xml,
        xsdRoot(format, scenario.source.kind === "credit_note"),
      );
      expect(xsdErrors).toEqual([]);

      const iban = generated.invoice.payment?.iban;
      const results = await Promise.all(
        RULES[format].map(async (ruleSet) => ({
          ruleSet,
          failures: (await runRuleSet(generated.xml, ruleSet)).filter(
            (failure) =>
              !(
                SAXONJS_BIG_INTEGER_RULES.has(failure.id) &&
                iban &&
                isValidIban(iban)
              ),
          ),
        })),
      );
      expect(results).toEqual(
        RULES[format].map((ruleSet) => ({ ruleSet, failures: [] })),
      );
    },
  );

  it.each(
    cases.map(
      (entry) => [`${entry.scenario.name} ${entry.format}`, entry] as const,
    ),
  )(
    "%s from parties frozen before snapshot version 2 is the same fixture",
    (_label, { scenario, format }) => {
      const generated = generateEInvoiceXml(
        legacySource(scenario.source),
        format,
      );
      if (!generated.ok) {
        throw new Error(`Problems: ${JSON.stringify(generated.problems)}`);
      }
      expect(generated.xml).toBe(
        readFileSync(`${FIXTURES}${scenario.name}.${format}.xml`, "utf8"),
      );
    },
  );
});
