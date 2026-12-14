// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PORTAL_ORG_KEY } from "@calibra-facil/shared/client-storage-keys";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendMagicLink = vi.hoisted(() =>
  vi.fn(async () => ({ data: { status: true }, error: null })),
);

vi.mock("@calibra-facil/auth/portal-client", () => ({
  portalAuthClient: { signIn: { magicLink: sendMagicLink } },
}));
vi.mock("@/features/branding/brand", () => ({
  BrandLockup: () => null,
}));
vi.mock("./language-select", () => ({
  LanguageSelect: () => null,
}));

import { SignInPage } from "./sign-in-page";

const LINK_NOTICE = "Este link expirou ou já foi usado";
const UPDATE_NOTICE = "Atualizamos o acesso ao portal";

describe("SignInPage notices", () => {
  beforeEach(() => {
    localStorage.removeItem(PORTAL_ORG_KEY);
    sendMagicLink.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it.each(["magic-link", "INVALID_TOKEN", "EXPIRED_TOKEN", "anything"])(
    "an error=%s return says the link expired or was used, with the e-mail form right there",
    (error) => {
      render(<SignInPage magicLinkError={error} />);

      expect(screen.getByText(LINK_NOTICE)).toBeTruthy();
      expect(screen.getByLabelText("E-mail")).toBeTruthy();
    },
  );

  it("the link notice goes away once a new link is sent", async () => {
    render(<SignInPage magicLinkError="magic-link" />);

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "ana@cliente.test" },
    });
    fireEvent.submit(
      screen.getByLabelText("E-mail").closest("form") ?? document,
    );

    expect(await screen.findByText("Confira seu e-mail")).toBeTruthy();
    expect(screen.queryByText(LINK_NOTICE)).toBeNull();
  });

  it("a browser that used the old portal sign-in sees the one-time update note", () => {
    localStorage.setItem(PORTAL_ORG_KEY, "aZ3kP9xQ2mLr");

    render(<SignInPage />);

    expect(screen.getByText(UPDATE_NOTICE)).toBeTruthy();
  });

  it("a browser already on the new sign-in, or with nothing stored, sees no update note", () => {
    render(<SignInPage />);
    expect(screen.queryByText(UPDATE_NOTICE)).toBeNull();
    cleanup();

    localStorage.setItem(PORTAL_ORG_KEY, "42");
    render(<SignInPage />);
    expect(screen.queryByText(UPDATE_NOTICE)).toBeNull();
  });

  it("renders without the note when storage cannot be read", () => {
    const getItem = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });

    render(<SignInPage />);

    expect(screen.queryByText(UPDATE_NOTICE)).toBeNull();
    expect(screen.getByLabelText("E-mail")).toBeTruthy();
    getItem.mockRestore();
  });
});
