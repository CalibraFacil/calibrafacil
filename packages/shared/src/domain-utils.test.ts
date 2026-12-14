import { describe, expect, it } from "vitest";
import { isLocalHostname, normalizeHostname } from "./domain-utils";

describe("normalizeHostname — protocol and path stripping", () => {
  it("REQ-DOM-001: strips HTTPS protocol and path, lowercases the host", () => {
    expect(normalizeHostname("HTTPS://Lab.Example.com/x")).toBe(
      "lab.example.com",
    );
  });

  it("REQ-DOM-001: strips http protocol and path, lowercases", () => {
    expect(normalizeHostname("http://API.Internal.io/v1/ping")).toBe(
      "api.internal.io",
    );
  });
});

describe("normalizeHostname — trailing dot removal", () => {
  it("REQ-DOM-002: strips trailing dot from a plain FQDN", () => {
    expect(normalizeHostname("example.com.")).toBe("example.com");
  });

  it("REQ-DOM-002: strips trailing dot even after lowercasing", () => {
    expect(normalizeHostname("LAB.Example.COM.")).toBe("lab.example.com");
  });
});

describe("normalizeHostname — empty input", () => {
  it("REQ-DOM-003: returns null for an empty string", () => {
    expect(normalizeHostname("")).toBeNull();
  });

  it("REQ-DOM-003: returns null for a whitespace-only string", () => {
    expect(normalizeHostname("   ")).toBeNull();
  });

  it("REQ-DOM-003: returns null for a tab-only string", () => {
    expect(normalizeHostname("\t")).toBeNull();
  });
});

describe("normalizeHostname — port rejection", () => {
  it("REQ-DOM-004: returns null when the host includes a port", () => {
    expect(normalizeHostname("example.com:8080")).toBeNull();
  });

  it("REQ-DOM-004: returns null for localhost:3000", () => {
    expect(normalizeHostname("localhost:3000")).toBeNull();
  });
});

describe("normalizeHostname — invalid character rejection", () => {
  it("REQ-DOM-005: returns null for hostname with underscore", () => {
    expect(normalizeHostname("my_host.example.com")).toBeNull();
  });

  it("REQ-DOM-005: returns null for hostname with unicode character", () => {
    expect(normalizeHostname("café.example.com")).toBeNull();
  });

  it("REQ-DOM-005: returns null for hostname with space inside", () => {
    expect(normalizeHostname("my host.com")).toBeNull();
  });

  it("REQ-DOM-005: returns null for hostname with @ character", () => {
    expect(normalizeHostname("user@example.com")).toBeNull();
  });
});

describe("normalizeHostname — leading/trailing dot rejection", () => {
  it("REQ-DOM-006: returns null when host starts with a dot", () => {
    expect(normalizeHostname(".example.com")).toBeNull();
  });

  it("REQ-DOM-006: returns null when host ends with dot after normalization strips protocol", () => {
    expect(normalizeHostname(".host")).toBeNull();
  });
});

describe("isLocalHostname — local host detection", () => {
  it("REQ-DOM-009: returns true for 'localhost'", () => {
    expect(isLocalHostname("localhost")).toBe(true);
  });

  it("REQ-DOM-009: returns true for a *.local hostname", () => {
    expect(isLocalHostname("mylab.local")).toBe(true);
  });

  it("REQ-DOM-009: returns true for a bare .local hostname", () => {
    expect(isLocalHostname("printer.local")).toBe(true);
  });

  it("REQ-DOM-009: returns true for a dotted-quad IPv4 (127.0.0.1)", () => {
    expect(isLocalHostname("127.0.0.1")).toBe(true);
  });

  it("REQ-DOM-009: returns true for a generic dotted-quad IPv4 (192.168.1.1)", () => {
    expect(isLocalHostname("192.168.1.1")).toBe(true);
  });

  it("REQ-DOM-009: returns true for another dotted-quad IPv4 (10.0.0.1)", () => {
    expect(isLocalHostname("10.0.0.1")).toBe(true);
  });
});

describe("isLocalHostname — public host rejection", () => {
  it("REQ-DOM-010: returns false for a normal public domain", () => {
    expect(isLocalHostname("example.com")).toBe(false);
  });

  it("REQ-DOM-010: returns false for a subdomain of a public domain", () => {
    expect(isLocalHostname("api.calibrafacil.com")).toBe(false);
  });

  it("REQ-DOM-010: returns false for a domain that merely contains 'local' as a substring", () => {
    expect(isLocalHostname("localhosting.com")).toBe(false);
  });
});
