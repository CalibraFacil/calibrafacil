export const SIGNING_PROFILES = [
  "icp_brasil",
  "eu_seal_qualified_certificate",
  "pades_advanced",
  "named_release",
  "esign_simple",
] as const;

export type SigningProfile = (typeof SIGNING_PROFILES)[number];

export function isSigningProfile(value: unknown): value is SigningProfile {
  return SIGNING_PROFILES.some((profile) => profile === value);
}

export type PadesLevel = "B-B" | "B-T" | "B-LT";

export type SigningTrustFramework =
  | "icp_brasil"
  | "eu_trusted_list"
  | "public_roots";

export type SigningProfileTraits = {
  cryptographic: boolean;
  needsCertificate: boolean;
  level: PadesLevel | null;
  requiresTimestamp: boolean;
  trustFramework: SigningTrustFramework | null;
  certificateKind:
    | "icp_brasil"
    | "qualified_seal_certificate"
    | "advanced"
    | null;
  source: string;
};

export const SIGNING_PROFILE_TRAITS: Record<
  SigningProfile,
  SigningProfileTraits
> = {
  icp_brasil: {
    cryptographic: true,
    needsCertificate: true,
    level: "B-B",
    requiresTimestamp: false,
    trustFramework: "icp_brasil",
    certificateKind: "icp_brasil",
    source: "br.md §5, §6; SPEC §5",
  },
  eu_seal_qualified_certificate: {
    cryptographic: true,
    needsCertificate: true,
    level: "B-LT",
    requiresTimestamp: true,
    trustFramework: "eu_trusted_list",
    certificateKind: "qualified_seal_certificate",
    source: "international.md §b; SPEC §5",
  },
  pades_advanced: {
    cryptographic: true,
    needsCertificate: true,
    level: "B-T",
    requiresTimestamp: true,
    trustFramework: "public_roots",
    certificateKind: "advanced",
    source: "international.md §b; gb.md §6; us.md §6; ca.md §6; mx.md §6",
  },
  named_release: {
    cryptographic: false,
    needsCertificate: false,
    level: null,
    requiresTimestamp: false,
    trustFramework: null,
    certificateKind: null,
    source: "de.md §5 (DAkkS R-17025-K Annex A); nl.md §5 (RvA ASR106)",
  },
  esign_simple: {
    cryptographic: false,
    needsCertificate: false,
    level: null,
    requiresTimestamp: false,
    trustFramework: null,
    certificateKind: null,
    source: "us.md §5 (ESIGN, 15 U.S.C. 7001)",
  },
};

export type CountrySigning = {
  default: SigningProfile;
  allowed: readonly SigningProfile[];
  source: string;
};

const EU_MEMBER_STATES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
] as const;

const NAMED_RELEASE_COUNTRIES = ["DE", "NL", "AT"] as const;

const NAMED_RELEASE_DEFAULT_COUNTRIES = ["DE", "NL"] as const;

function inList(list: readonly string[], code: string): boolean {
  return list.some((candidate) => candidate === code);
}

function effectiveCountry(country: string | null | undefined): string {
  const code = (country ?? "").trim().toUpperCase();
  if (code === "UK") return "GB";
  if (code === "EL") return "GR";
  return code || "BR";
}

export function isEuMemberState(country: string | null | undefined): boolean {
  return inList(EU_MEMBER_STATES, effectiveCountry(country));
}

export function signingForCountry(
  country: string | null | undefined,
): CountrySigning {
  const code = effectiveCountry(country);
  if (code === "BR") {
    return {
      default: "icp_brasil",
      allowed: ["icp_brasil", "pades_advanced"],
      source: "br.md §5, §6",
    };
  }
  if (inList(EU_MEMBER_STATES, code)) {
    const namedRelease = inList(NAMED_RELEASE_COUNTRIES, code);
    return {
      default: inList(NAMED_RELEASE_DEFAULT_COUNTRIES, code)
        ? "named_release"
        : "eu_seal_qualified_certificate",
      allowed: namedRelease
        ? ["eu_seal_qualified_certificate", "pades_advanced", "named_release"]
        : ["eu_seal_qualified_certificate", "pades_advanced"],
      source: namedRelease
        ? "international.md §b; de.md §5; nl.md §5; at.md §5 (AT by analogy, unconfirmed)"
        : "international.md §b",
    };
  }
  if (code === "GB") {
    return {
      default: "pades_advanced",
      allowed: ["pades_advanced", "eu_seal_qualified_certificate"],
      source: "gb.md §6; international.md §b",
    };
  }
  if (code === "US") {
    return {
      default: "esign_simple",
      allowed: ["esign_simple", "pades_advanced"],
      source: "us.md §5, §6",
    };
  }
  return {
    default: "pades_advanced",
    allowed: ["pades_advanced"],
    source: "ca.md §6; mx.md §6; SPEC §5",
  };
}

export const SIGNING_TRUST_LISTS = ["eu", "uk"] as const;

export type SigningTrustList = (typeof SIGNING_TRUST_LISTS)[number];

export function isSigningTrustList(value: unknown): value is SigningTrustList {
  return SIGNING_TRUST_LISTS.some((list) => list === value);
}

export type CountryTrustLists = {
  lists: readonly SigningTrustList[];
  source: string;
};

export function trustListsForCountry(
  country: string | null | undefined,
): CountryTrustLists {
  if (effectiveCountry(country) === "GB") {
    return {
      lists: ["uk", "eu"],
      source:
        "UK eIDAS Regulation Art. 24A (S.I. 2019/89): EU qualified status is treated as qualified in the UK",
    };
  }
  return { lists: ["eu"], source: "international.md §b" };
}

export function isSigningProfileAllowed(
  country: string | null | undefined,
  profile: SigningProfile,
): boolean {
  return signingForCountry(country).allowed.includes(profile);
}

export function resolveSigningProfile(lab: {
  country: string | null | undefined;
  signingProfile: string | null | undefined;
}): SigningProfile {
  const country = signingForCountry(lab.country);
  const stored = lab.signingProfile;
  if (isSigningProfile(stored) && country.allowed.includes(stored)) {
    return stored;
  }
  return country.default;
}

export function certificateMatchesProfile(
  certificateProfile: string | null | undefined,
  profile: SigningProfile,
): boolean {
  if (certificateProfile === null || certificateProfile === undefined) {
    return profile === "icp_brasil";
  }
  return certificateProfile === profile;
}
