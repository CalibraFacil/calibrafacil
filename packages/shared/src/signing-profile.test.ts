import { describe, expect, it } from "vitest";

import {
  SIGNING_PROFILES,
  SIGNING_PROFILE_TRAITS,
  certificateMatchesProfile,
  isSigningProfileAllowed,
  resolveSigningProfile,
  signingForCountry,
  trustListsForCountry,
} from "./signing-profile";
import { SUPPORTED_COUNTRIES } from "./country/types";

describe("signingForCountry", () => {
  it("keeps ICP-Brasil as the Brazilian default, and for a lab with no country", () => {
    expect(signingForCountry("BR").default).toBe("icp_brasil");
    expect(signingForCountry(null).default).toBe("icp_brasil");
    expect(signingForCountry("").default).toBe("icp_brasil");
  });

  it("defaults the EU to a seal with a qualified certificate and DE/NL to named release", () => {
    expect(signingForCountry("FR").default).toBe(
      "eu_seal_qualified_certificate",
    );
    expect(signingForCountry("ES").default).toBe(
      "eu_seal_qualified_certificate",
    );
    expect(signingForCountry("AT").default).toBe(
      "eu_seal_qualified_certificate",
    );
    expect(signingForCountry("DE").default).toBe("named_release");
    expect(signingForCountry("NL").default).toBe("named_release");
  });

  it("allows named release only where the accreditation body accepts it", () => {
    expect(isSigningProfileAllowed("DE", "named_release")).toBe(true);
    expect(isSigningProfileAllowed("NL", "named_release")).toBe(true);
    expect(isSigningProfileAllowed("AT", "named_release")).toBe(true);
    expect(isSigningProfileAllowed("FR", "named_release")).toBe(false);
    expect(isSigningProfileAllowed("BR", "named_release")).toBe(false);
    expect(isSigningProfileAllowed("US", "named_release")).toBe(false);
  });

  it("keeps the ESIGN record to the United States", () => {
    expect(signingForCountry("US").default).toBe("esign_simple");
    for (const country of SUPPORTED_COUNTRIES) {
      if (country === "US") continue;
      expect(isSigningProfileAllowed(country, "esign_simple")).toBe(false);
    }
  });

  it("offers GB advanced PAdES first, with an EU seal based on a qualified certificate as the option", () => {
    expect(signingForCountry("GB").default).toBe("pades_advanced");
    expect(signingForCountry("UK").allowed).toContain(
      "eu_seal_qualified_certificate",
    );
  });

  it("puts the default inside the allowed list for every country", () => {
    for (const country of [...SUPPORTED_COUNTRIES, "JP", "ZZ", null]) {
      const signing = signingForCountry(country);
      expect(signing.allowed).toContain(signing.default);
      expect(signing.source.length).toBeGreaterThan(0);
    }
  });
});

describe("resolveSigningProfile", () => {
  it("uses the stored profile when the country allows it", () => {
    expect(
      resolveSigningProfile({
        country: "DE",
        signingProfile: "eu_seal_qualified_certificate",
      }),
    ).toBe("eu_seal_qualified_certificate");
  });

  it("falls back to the country default for an unknown or disallowed profile", () => {
    expect(
      resolveSigningProfile({ country: "FR", signingProfile: "named_release" }),
    ).toBe("eu_seal_qualified_certificate");
    expect(
      resolveSigningProfile({ country: "BR", signingProfile: "bogus" }),
    ).toBe("icp_brasil");
    expect(resolveSigningProfile({ country: "US", signingProfile: null })).toBe(
      "esign_simple",
    );
  });
});

describe("certificateMatchesProfile", () => {
  it("treats a certificate stored before profiles existed as ICP-Brasil", () => {
    expect(certificateMatchesProfile(null, "icp_brasil")).toBe(true);
    expect(
      certificateMatchesProfile(null, "eu_seal_qualified_certificate"),
    ).toBe(false);
    expect(certificateMatchesProfile("pades_advanced", "pades_advanced")).toBe(
      true,
    );
    expect(certificateMatchesProfile("pades_advanced", "icp_brasil")).toBe(
      false,
    );
  });
});

describe("SIGNING_PROFILE_TRAITS", () => {
  it("names a source for every profile and a level only for PAdES ones", () => {
    for (const profile of SIGNING_PROFILES) {
      const traits = SIGNING_PROFILE_TRAITS[profile];
      expect(traits.source.length).toBeGreaterThan(0);
      expect(traits.level !== null).toBe(traits.cryptographic);
      expect(traits.needsCertificate).toBe(traits.cryptographic);
    }
    expect(SIGNING_PROFILE_TRAITS.eu_seal_qualified_certificate.level).toBe(
      "B-LT",
    );
    expect(SIGNING_PROFILE_TRAITS.pades_advanced.level).toBe("B-T");
  });
});

describe("trustListsForCountry", () => {
  it("checks a UK laboratory against the UK list first, then the EU list", () => {
    expect(trustListsForCountry("GB").lists).toEqual(["uk", "eu"]);
    expect(trustListsForCountry("uk").lists).toEqual(["uk", "eu"]);
    expect(trustListsForCountry("GB").source).toMatch(/24A/);
  });

  it("keeps everyone else on the EU list alone", () => {
    for (const country of ["FR", "DE", "IE", "BR", "US", null]) {
      expect(trustListsForCountry(country).lists).toEqual(["eu"]);
    }
  });
});
