import { describe, expect, it } from "vitest";

import { UpdateOrganizationProfileSchema } from "./organization-profile";

describe("UpdateOrganizationProfileSchema", () => {
  it("trims text, keeps absent fields absent and clears on null or empty", () => {
    const parsed = UpdateOrganizationProfileSchema.parse({
      postalCode: "  80010-000 ",
      complement: "",
      website: null,
      confirmCountry: true,
    });

    expect(parsed.postalCode).toBe("80010-000");
    expect(parsed.complement).toBeNull();
    expect(parsed.website).toBeNull();
    expect(parsed.confirmCountry).toBe(true);
    expect(parsed.street).toBeUndefined();
  });

  it("does not carry fields it does not own (status, id, slug and the accreditation are not profile fields)", () => {
    const parsed = UpdateOrganizationProfileSchema.parse({
      status: "SUSPENDED",
      id: "other-org",
      slug: "x",
      cnpj: "11222333000181",
      accreditationActive: true,
      accreditationNumber: "0123",
    });
    expect(Object.keys(parsed)).not.toContain("status");
    expect(Object.keys(parsed)).not.toContain("cnpj");
    expect(Object.keys(parsed)).not.toContain("id");
    expect(Object.keys(parsed)).not.toContain("slug");
    expect(Object.keys(parsed)).not.toContain("accreditationActive");
    expect(Object.keys(parsed)).not.toContain("accreditationNumber");
  });

  it("refuses text beyond its bound and a boolean that is not one", () => {
    expect(
      UpdateOrganizationProfileSchema.safeParse({
        subdivision: "BR-SP-TOO-LONG-CODE",
      }).success,
    ).toBe(false);
    expect(
      UpdateOrganizationProfileSchema.safeParse({
        confirmCountry: "yes",
      }).success,
    ).toBe(false);
  });

  it("validates the email and website", () => {
    for (const email of ["contato@lab.com.br", "", null]) {
      expect(
        UpdateOrganizationProfileSchema.safeParse({ email }).success,
        String(email),
      ).toBe(true);
    }
    for (const email of ["contato", "a@b", "@lab.com"]) {
      expect(
        UpdateOrganizationProfileSchema.safeParse({ email }).success,
        email,
      ).toBe(false);
    }
    for (const website of [
      "https://lab.com.br",
      "http://lab.com.br/x",
      "www.lab.com.br",
      "",
    ]) {
      expect(
        UpdateOrganizationProfileSchema.safeParse({ website }).success,
        website,
      ).toBe(true);
    }
    for (const website of [
      "javascript:alert(1)",
      "ftp://lab.com.br",
      "lab",
      "not a site",
    ]) {
      expect(
        UpdateOrganizationProfileSchema.safeParse({ website }).success,
        website,
      ).toBe(false);
    }
  });
});
