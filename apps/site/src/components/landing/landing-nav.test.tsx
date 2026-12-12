// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LandingNav } from "./landing-nav";

declare global {
  // React's flag for "this environment runs act()".
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function press(target: HTMLElement, key: string) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

function pointerDown(target: Element) {
  act(() => {
    target.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });
}

describe("mobile menu", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(<LandingNav />));
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  const toggle = () => {
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-controls="menu-movel"]',
    );
    if (!button) throw new Error("no menu button");
    return button;
  };
  const menu = () => {
    const element = host.querySelector<HTMLElement>("#menu-movel");
    if (!element) throw new Error("no #menu-movel");
    return element;
  };

  it("starts closed and inert, so its links are out of the tab order", () => {
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().getAttribute("aria-label")).toBe("Abrir menu");
    expect(menu().hasAttribute("inert")).toBe(true);
  });

  it("opens on the button and stops being inert", () => {
    act(() => toggle().click());

    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(toggle().getAttribute("aria-label")).toBe("Fechar menu");
    expect(menu().hasAttribute("inert")).toBe(false);
  });

  it("closes on Escape from inside the menu and becomes inert again", () => {
    act(() => toggle().click());
    const firstLink = menu().querySelector<HTMLAnchorElement>("a");
    if (!firstLink) throw new Error("the menu has no links");

    act(() => firstLink.focus());
    expect(document.activeElement).toBe(firstLink);

    press(firstLink, "Escape");

    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(menu().hasAttribute("inert")).toBe(true);
    // Focus goes back to the button, not to <body>.
    expect(document.activeElement).toBe(toggle());
  });

  it("closes on Escape from the button, and ignores other keys", () => {
    act(() => toggle().click());

    press(toggle(), "Enter");
    expect(menu().hasAttribute("inert")).toBe(false);

    press(toggle(), "Escape");
    expect(menu().hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(toggle());
  });

  describe("closes when the reader turns to the page", () => {
    let outside: HTMLButtonElement;

    beforeEach(() => {
      outside = document.createElement("button");
      outside.textContent = "Na página";
      document.body.append(outside);
    });

    afterEach(() => outside.remove());

    it("on a tap outside the header", () => {
      act(() => toggle().click());

      pointerDown(outside);

      expect(toggle().getAttribute("aria-expanded")).toBe("false");
      expect(menu().hasAttribute("inert")).toBe(true);
    });

    it("not on a tap inside the menu", () => {
      act(() => toggle().click());
      const link = menu().querySelector("a");
      if (!link) throw new Error("the menu has no links");

      pointerDown(link);

      expect(menu().hasAttribute("inert")).toBe(false);
    });

    it("when focus moves past the menu to the page", () => {
      act(() => toggle().click());
      const links = menu().querySelectorAll<HTMLAnchorElement>("a");
      const last = links[links.length - 1];
      if (!last) throw new Error("the menu has no links");
      act(() => last.focus());

      // Tab past the last link: focus leaves the header for the page.
      act(() => outside.focus());

      expect(document.activeElement).toBe(outside);
      expect(menu().hasAttribute("inert")).toBe(true);
    });

    it("not when focus moves within the header", () => {
      act(() => toggle().click());
      const link = menu().querySelector<HTMLAnchorElement>("a");
      if (!link) throw new Error("the menu has no links");

      act(() => toggle().focus());
      act(() => link.focus());

      expect(menu().hasAttribute("inert")).toBe(false);
    });

    it("on Escape from outside the header, leaving focus where it is", () => {
      // A click does not move focus here, so it stays on the page.
      act(() => outside.focus());
      act(() => toggle().click());
      expect(menu().hasAttribute("inert")).toBe(false);

      press(outside, "Escape");

      expect(toggle().getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(outside);
    });
  });

  it("closes when a link in it is followed", () => {
    act(() => toggle().click());
    const link = menu().querySelector<HTMLAnchorElement>(
      'a[href="/#incerteza"]',
    );
    if (!link) throw new Error("no Incerteza link");

    act(() => {
      link.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    });

    expect(menu().hasAttribute("inert")).toBe(true);
  });
});
