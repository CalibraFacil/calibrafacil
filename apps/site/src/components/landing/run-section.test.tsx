// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REPOSITORY_URL } from "@/lib/site";

import { RunSection } from "./run-section";

declare global {
  // React's flag for "this environment runs act()".
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

describe("command blocks", () => {
  let host: HTMLDivElement;
  let root: Root;
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(<RunSection />));
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  async function copy(subject: string): Promise<string | undefined> {
    const button = host.querySelector<HTMLButtonElement>(
      `button[aria-label="Copiar ${subject}"]`,
    );
    if (!button) throw new Error(`no copy button for "${subject}"`);
    await act(async () => button.click());
    return writeText.mock.calls.at(-1)?.[0];
  }

  /** The text a block shows, by the copy button next to it. */
  function shown(subject: string): string {
    const button = host.querySelector(`button[aria-label="Copiar ${subject}"]`);
    return button?.parentElement?.querySelector("code")?.textContent ?? "";
  }

  it("shows a long command wrapped but copies it as one line", async () => {
    expect(shown("os comandos de clonar o repositório")).toBe(
      `git clone \\\n  ${REPOSITORY_URL}.git\ncd calibrafacil`,
    );
    expect(await copy("os comandos de clonar o repositório")).toBe(
      `git clone ${REPOSITORY_URL}.git\ncd calibrafacil`,
    );
    expect(await copy("o comando de criar o laboratório")).toBe(
      'docker compose exec api bun src/cli/create-lab.ts --name "Meu Laboratório" --email voce@example.com',
    );
  });

  it("copies a command without continuations as written", async () => {
    expect(await copy("os comandos de instalação")).toBe(
      "pnpm install\npnpm setup:dev",
    );
  });

  it("leaves no line continuation in anything it copies", async () => {
    const buttons = [
      ...host.querySelectorAll<HTMLButtonElement>(
        'button[aria-label^="Copiar "]',
      ),
    ];
    expect(buttons.length).toBeGreaterThan(5);
    await act(async () => {
      for (const button of buttons) button.click();
    });
    const copied = writeText.mock.calls.map(([text]) => text);
    expect(copied).toHaveLength(buttons.length);
    expect(copied.filter((text) => text.includes("\\"))).toEqual([]);
  });
});
