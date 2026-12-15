import { X509Certificate, createVerify } from "node:crypto";
import type { SwSapienConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { describe, expect, it } from "vitest";
import {
  DE_CUSTOMER,
  MX_CALIBRATIONS,
  MX_CUSTOMER,
  MX_LAB,
  billingSource,
  taxLine,
} from "../clearance-fixtures.testing";
import { testCsd } from "../keys.testing";
import { satCadenaOriginal, validateCfdi } from "../validation.testing";
import { CsdError, csdSigner, openCsd } from "./csd";
import {
  buildCfdiDraft,
  buildPaymentDraft,
  localTimestamp,
  signCfdi,
  zonedToUtc,
} from "./draft";
import type { CfdiDraft } from "./model";

const config: SwSapienConnectionConfig = {
  provider: "sw_sapien",
  authMode: "token",
  rfc: "EKU9003173C9",
  issuerName: "ESCUELA KEMPER URGATE",
  taxRegime: "601",
  expeditionPostalCode: "42501",
  productCode: "81141504",
  unitCode: "E48",
  series: "CF",
  timeZone: "America/Mexico_City",
};

const csd = testCsd();
const signer = csdSigner({
  certificateBase64: csd.certificateBase64,
  keyBase64: csd.keyBase64,
  password: csd.password,
  expectedRfc: "EKU9003173C9",
});

const options = {
  kind: "cfdi" as const,
  receiverTaxRegime: "601",
  use: "G03",
  paymentMethod: "PPD" as const,
  paymentForm: "99",
};

function draftOf(result: ReturnType<typeof buildCfdiDraft>): CfdiDraft {
  if (!result.ok) throw new Error(result.problems.join(","));
  return result.draft;
}

async function checkSigned(draft: CfdiDraft) {
  const signed = signCfdi(draft, signer, "2026-12-14T10:15:00");
  expect(await validateCfdi(signed.xml)).toEqual([]);
  expect(signed.cadena).toBe(await satCadenaOriginal(signed.xml));
  const verify = createVerify("RSA-SHA256");
  verify.update(signed.cadena, "utf8");
  const publicKey = new X509Certificate(
    Buffer.from(csd.certificateBase64, "base64"),
  ).publicKey;
  expect(verify.verify(publicKey, signed.sello, "base64")).toBe(true);
  return signed;
}

describe(
  "CFDI 4.0 drafts, cadena original and seal",
  { timeout: 30_000 },
  () => {
    it("an ingreso at 16% with a discount passes the SAT XSD and its cadena equals the SAT stylesheet's", async () => {
      const draft = draftOf(
        buildCfdiDraft({
          source: billingSource({
            number: "FAC-2026-0042",
            seller: MX_LAB,
            buyer: MX_CUSTOMER,
            currency: "MXN",
            items: MX_CALIBRATIONS,
            tax: taxLine("standard", "16", "IVA"),
            discountCents: 10_000,
          }),
          config,
          options,
          originalUuid: null,
        }),
      );
      const signed = await checkSigned(draft);
      expect(signed.xml).toContain('TipoDeComprobante="I"');
      expect(signed.xml).toContain('MetodoPago="PPD"');
      expect(signed.xml).toContain('NoCertificado="30001000000500003416"');
      expect(signed.xml).toContain('Descuento="100.00"');
      expect(
        signed.cadena.startsWith(
          "||4.0|CF|FAC-2026-0042|2026-12-14T10:15:00|99|30001000000500003416|3840.00|100.00|MXN|",
        ),
      ).toBe(true);
    });

    it("an egreso relates the original UUID and a foreign customer is XEXX010101000 with its residence", async () => {
      const credit = draftOf(
        buildCfdiDraft({
          source: billingSource({
            kind: "credit_note",
            number: "NC-2026-0001",
            seller: MX_LAB,
            buyer: MX_CUSTOMER,
            currency: "MXN",
            items: MX_CALIBRATIONS.slice(1),
            tax: taxLine("standard", "16", "IVA"),
          }),
          config,
          options: {
            ...options,
            use: "G02",
            paymentMethod: "PUE",
            paymentForm: "03",
          },
          originalUuid: "e710e588-269d-421e-81c3-2b77f58c31aa",
        }),
      );
      const signedCredit = await checkSigned(credit);
      expect(signedCredit.xml).toContain('TipoRelacion="01"');
      expect(signedCredit.xml).toContain(
        'UUID="E710E588-269D-421E-81C3-2B77F58C31AA"',
      );
      const foreign = draftOf(
        buildCfdiDraft({
          source: billingSource({
            number: "FAC-2026-0043",
            seller: MX_LAB,
            buyer: DE_CUSTOMER,
            currency: "MXN",
            items: MX_CALIBRATIONS,
            tax: taxLine("zero_rated", "0", "IVA"),
          }),
          config,
          options: { ...options, paymentMethod: "PUE", paymentForm: "03" },
          originalUuid: null,
        }),
      );
      const signedForeign = await checkSigned(foreign);
      expect(signedForeign.xml).toContain('Rfc="XEXX010101000"');
      expect(signedForeign.xml).toContain('ResidenciaFiscal="DEU"');
      expect(signedForeign.xml).toContain('TasaOCuota="0.000000"');
    });

    it("an exempt sale carries Exento without a rate or amount", async () => {
      const draft = draftOf(
        buildCfdiDraft({
          source: billingSource({
            number: "FAC-2026-0044",
            seller: MX_LAB,
            buyer: MX_CUSTOMER,
            currency: "MXN",
            items: MX_CALIBRATIONS,
            tax: taxLine("exempt", "0", "IVA"),
          }),
          config,
          options: { ...options, paymentMethod: "PUE", paymentForm: "03" },
          originalUuid: null,
        }),
      );
      const signed = await checkSigned(draft);
      expect(signed.xml).toContain('TipoFactor="Exento"');
      expect(signed.xml).not.toContain("TotalImpuestosTrasladados");
    });

    it("a payment complement for a PPD invoice splits the paid amount over its tax", async () => {
      const invoice = billingSource({
        number: "FAC-2026-0042",
        seller: MX_LAB,
        buyer: MX_CUSTOMER,
        currency: "MXN",
        items: MX_CALIBRATIONS,
        tax: taxLine("standard", "16", "IVA"),
      });
      const result = buildPaymentDraft({
        invoice,
        config,
        options,
        invoiceUuid: "e710e588-269d-421e-81c3-2b77f58c31aa",
        number: "FAC-2026-0042-P1",
        paidAt: "2026-12-20T12:00:00",
        paymentForm: "03",
        paidCents: 232_000,
        previousBalanceCents: invoice.totalCents,
        installment: 1,
      });
      const signed = await checkSigned(draftOf(result));
      expect(signed.xml).toContain('TipoDeComprobante="P"');
      expect(signed.xml).toContain('UsoCFDI="CP01"');
      expect(signed.xml).toContain('ImpPagado="2320.00"');
      expect(signed.xml).toContain('ImpSaldoInsoluto="2134.40"');
      expect(signed.xml).toContain('TotalTrasladosBaseIVA16="2000.00"');
      expect(signed.xml).toContain('TotalTrasladosImpuestoIVA16="320.00"');
    });

    it("refuses a foreign currency, a reverse charge, a customer without RFC and a credit with no original", () => {
      const result = buildCfdiDraft({
        source: billingSource({
          kind: "credit_note",
          number: "NC-1",
          seller: MX_LAB,
          buyer: { ...MX_CUSTOMER, identifiers: [] },
          currency: "USD",
          items: MX_CALIBRATIONS,
          tax: taxLine("reverse_charge", "0"),
        }),
        config,
        options,
        originalUuid: null,
      });
      expect(result).toEqual({
        ok: false,
        problems: [
          "currency_not_supported",
          "unsupported_tax",
          "receiver_rfc_missing",
          "original_missing",
        ],
      });
    });

    it("reads the certificate number from the serial and refuses a wrong password, another RFC or an expired CSD", () => {
      const opened = openCsd({
        certificateBase64: csd.certificateBase64,
        keyBase64: csd.keyBase64,
        password: csd.password,
      });
      expect(opened.certificateNumber).toBe("30001000000500003416");
      expect(opened.rfc).toBe("EKU9003173C9");
      const problem = (input: Parameters<typeof openCsd>[0]) => {
        try {
          openCsd(input);
          return null;
        } catch (error) {
          return error instanceof CsdError ? error.problem : "other";
        }
      };
      expect(problem({ ...csd, password: "wrong", expectedRfc: null })).toBe(
        "key_unreadable",
      );
      expect(problem({ ...csd, expectedRfc: "AAA010101AAA" })).toBe(
        "rfc_mismatch",
      );
      const old = testCsd({ notAfter: new Date(Date.now() - 1_000) });
      expect(problem(old)).toBe("expired");
    });

    it("writes the issue time in the lab's zone and reads the stamp time back", () => {
      const at = new Date("2026-12-14T16:15:00Z");
      expect(localTimestamp(at, "America/Mexico_City")).toBe(
        "2026-12-14T10:15:00",
      );
      expect(
        zonedToUtc("2026-12-14T10:15:00", "America/Mexico_City").toISOString(),
      ).toBe("2026-12-14T16:15:00.000Z");
    });
  },
);
