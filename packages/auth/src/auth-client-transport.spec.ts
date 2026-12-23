import { afterEach, describe, expect, it, vi } from "vitest";
import { getApiBaseURL } from "./auth-client-transport";

function stubWindow(userAgent: string, origin: string) {
  vi.stubGlobal("window", { navigator: { userAgent }, location: { origin } });
}

describe("the auth client's base URL", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("falls back on the desktop when the build's addresses are set but empty, as an unset CI variable leaves them", () => {
    stubWindow("Electron/42", "app://calibra-facil");
    vi.stubEnv("VITE_DESKTOP_AUTH_API_URL", "");
    vi.stubEnv("VITE_API_URL", "");
    expect(getApiBaseURL()).toBe("http://localhost:3000");
  });

  it("uses the desktop build's address when there is one", () => {
    stubWindow("Electron/42", "app://calibra-facil");
    vi.stubEnv("VITE_DESKTOP_AUTH_API_URL", "https://api.example.com");
    expect(getApiBaseURL()).toBe("https://api.example.com");
  });

  it("uses the page's own origin in a browser", () => {
    stubWindow("Mozilla/5.0", "https://app.example.com");
    vi.stubEnv("VITE_API_URL", "");
    expect(getApiBaseURL()).toBe("https://app.example.com");
  });
});
