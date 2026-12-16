import { checkIdentifier } from "@calibra-facil/shared/country/identifier-schemes";
import { describe, expect, it } from "vitest";

import { BRAZIL_LAB, DEMO_LABS, GERMAN_LAB } from "./labs";

describe("demo laboratories", () => {
  it("gives every laboratory an identifier its country accepts", () => {
    for (const lab of DEMO_LABS) {
      const checked = checkIdentifier(
        lab.identifier.scheme,
        lab.identifier.value,
      );
      expect(checked).toMatchObject({
        state: "valid",
        issuingCountry: lab.identifier.issuingCountry,
      });
      expect(lab.profile.country).toBe(lab.identifier.issuingCountry);
    }
  });

  it("signs each person in with an address no other demo person uses", () => {
    const emails = DEMO_LABS.flatMap((lab) =>
      Object.values(lab.people).map((person) => person.email),
    );
    expect(new Set(emails).size).toBe(emails.length);
    const ids = DEMO_LABS.flatMap((lab) =>
      Object.values(lab.people).map((person) => person.userId),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps one owner, one reviewer and one technician per laboratory, so approval needs two people", () => {
    for (const lab of DEMO_LABS) {
      expect(
        Object.values(lab.people)
          .map((person) => person.role)
          .toSorted(),
      ).toEqual(["admin", "owner", "technician"]);
    }
  });

  it("runs the German laboratory in euros, in English and on Berlin time", () => {
    expect(BRAZIL_LAB.profile.country).toBe("BR");
    expect(GERMAN_LAB.profile).toMatchObject({
      country: "DE",
      currency: "EUR",
      certificateLanguage: "en",
      timeZone: "Europe/Berlin",
    });
  });
});
