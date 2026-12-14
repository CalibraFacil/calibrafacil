import { describe, expect, it, vi } from "vitest";

vi.mock("@calibra-facil/auth", () => ({
  createLabAuth: vi.fn(),
  provisionOrganization: vi.fn(),
}));
vi.mock("@calibra-facil/db", () => ({ db: {} }));

const { labCountryDefaults } = await import("../lab-provisioning");

describe("labCountryDefaults", () => {
  it("adds nothing for a lab provisioned without a country", () => {
    expect(labCountryDefaults({ name: "Lab" })).toEqual({});
    expect(
      labCountryDefaults({ name: "Lab", currency: "USD", timeZone: "UTC" }),
    ).toEqual({ currency: "USD", timeZone: "UTC" });
  });

  it("takes currency and time zone from the registry when only the country is given", () => {
    expect(labCountryDefaults({ name: "Lab", country: "FR" })).toEqual({
      country: "FR",
      currency: "EUR",
      timeZone: "Europe/Paris",
    });
    expect(labCountryDefaults({ name: "Lab", country: "CA" })).toMatchObject({
      country: "CA",
      currency: "CAD",
    });
  });

  it("keeps a currency or time zone given alongside the country", () => {
    expect(
      labCountryDefaults({
        name: "Lab",
        country: "CA",
        currency: "USD",
        timeZone: "America/Toronto",
      }),
    ).toEqual({
      country: "CA",
      currency: "USD",
      timeZone: "America/Toronto",
    });
  });
});
