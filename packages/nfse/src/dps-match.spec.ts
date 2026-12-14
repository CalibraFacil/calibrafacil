import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeFixtureCa } from "@calibra-facil/signing/testing";
import { openNfseCredential } from "./credential";
import { buildSignedDps, type DpsInput } from "./dps";
import { compareNoteWithDps } from "./dps-match";
import { parseNfseXml } from "./nfse-xml";
import { makeIcpFixtureCertificate } from "./testing";

const NOTE = readFileSync(
  new URL("../fixtures/nfse-authorized.xml", import.meta.url),
  "utf8",
);

const ca = makeFixtureCa();
const fixture = makeIcpFixtureCertificate(ca, {
  password: "secret",
  cnpj: "11222333000181",
});
const credential = openNfseCredential(fixture.p12, "secret");

const INPUT: DpsInput = {
  environment: "restricted_production",
  issuedAt: new Date("2026-12-10T17:32:00.000Z"),
  series: 1,
  number: 5,
  competenceDate: "2026-12-09",
  provider: {
    cnpj: "11222333000181",
    municipalityCode: "3550308",
    municipalRegistration: "123456",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    ibsCbsSimplesRegime: null,
    specialTaxRegime: "none",
    phone: null,
    email: null,
  },
  customer: {
    taxId: "45997418000153",
    name: "Cliente Fixture SA",
    address: null,
    email: null,
  },
  service: {
    placeMunicipalityCode: "3550308",
    nationalTaxCode: "170901",
    municipalTaxCode: null,
    nbsCode: null,
    simplesActivityCode: null,
    description: "Calibração de balança",
  },
  amounts: { serviceCents: 45_000, unconditionalDiscountCents: 0 },
  iss: { retention: "not_retained", rateBps: null },
  approximateTaxBps: null,
  ibsCbs: null,
};

function note(xml = NOTE) {
  const parsed = parseNfseXml(xml);
  if (!parsed.ok) throw new Error("fixture is not an NFS-e");
  return parsed.nfse;
}

const dps = (overrides: Partial<DpsInput> = {}) =>
  buildSignedDps({ ...INPUT, ...overrides }, credential).xml;

describe("a note found by the DPS identity is ours only when it says what our DPS says", () => {
  it("the note of our own declaration matches: provider, customer, amount and issue instant", () => {
    expect(compareNoteWithDps(note(), dps())).toEqual([]);
  });

  it("a note of the same identity issued by other software for another customer and amount does not", () => {
    const theirs = note(
      NOTE.replace("<CNPJ>45997418000153</CNPJ>", "<CNPJ>04252011000110</CNPJ>")
        .replace("<vServ>450.00</vServ>", "<vServ>900.00</vServ>")
        .replace(
          "<dhEmi>2026-12-10T14:32:00-03:00</dhEmi>",
          "<dhEmi>2026-11-03T09:10:00-03:00</dhEmi>",
        ),
    );
    expect(compareNoteWithDps(theirs, dps())).toEqual([
      "customer",
      "amount",
      "issued_at",
    ]);
  });

  it("the issue instant alone tells two declarations of the same customer and amount apart", () => {
    expect(
      compareNoteWithDps(
        note(),
        dps({ issuedAt: new Date("2026-12-10T17:32:01.000Z") }),
      ),
    ).toEqual(["issued_at"]);
  });

  it("a stored declaration that cannot be read never matches", () => {
    expect(compareNoteWithDps(note(), "<DPS/>")).toEqual(["dps_unreadable"]);
    expect(compareNoteWithDps(note(), "not xml <")).toEqual(["dps_unreadable"]);
  });
});
