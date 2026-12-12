// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import axe from "axe-core";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
  BlockedStageNote,
  type StageTab,
  StageTabsList,
  StageTabTrigger,
  useBlockedStageNote,
} from "./stage-tabs";
import { Tabs, TabsContent } from "./tabs";

const STAGES: StageTab[] = [
  {
    value: "execution",
    label: "Execução",
    state: "done",
    caption: "Concluída",
    current: false,
  },
  {
    value: "review",
    label: "Revisão",
    state: "current",
    caption: "Atual",
    current: true,
  },
  {
    value: "certificate",
    label: "Certificado",
    state: "blocked",
    caption: "Bloqueada",
    current: false,
    reason: "Disponível após a aprovação.",
  },
];

function Harness({ initial = "review" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  const blocked = useBlockedStageNote(STAGES);
  return (
    <Tabs
      onValueChange={(next) => {
        if (blocked.intercept(String(next))) return;
        setValue(String(next));
      }}
      value={value}
    >
      <StageTabsList activeValue={value} aria-label="Etapas">
        {STAGES.map((stage) => (
          <StageTabTrigger key={stage.value} stage={stage} />
        ))}
      </StageTabsList>
      <BlockedStageNote stage={blocked.note} />
      {STAGES.map((stage) => (
        <TabsContent key={stage.value} value={stage.value}>
          Painel {stage.label}
        </TabsContent>
      ))}
    </Tabs>
  );
}

afterEach(cleanup);

describe("StageTabs", () => {
  it("marks the current stage as aria-current=step and reads each caption", () => {
    render(<Harness />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[1]?.getAttribute("aria-current")).toBe("step");
    expect(tabs.filter((tab) => tab.hasAttribute("aria-current"))).toHaveLength(
      1,
    );
    expect(tabs[0]?.textContent).toContain("Concluída");
    expect(tabs[0]?.getAttribute("data-stage-state")).toBe("done");
  });

  it("keeps a blocked stage focusable, aria-disabled, with its reason in the name", () => {
    render(<Harness />);
    const blocked = screen.getByRole("tab", { name: /Certificado/ });
    expect(blocked.getAttribute("aria-disabled")).toBe("true");
    expect(blocked.textContent).toContain("Disponível após a aprovação.");
    expect(blocked.hasAttribute("disabled")).toBe(false);
    // The tooltip trigger does not rename the tab's slot.
    expect(blocked.getAttribute("data-slot")).toBe("tabs-tab");
  });

  it("does not open a blocked stage and says why under the list; an open stage clears it", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("tab", { name: /Certificado/ }));
    expect(screen.getByText("Painel Revisão")).toBeTruthy();
    const note = screen.getByRole("status");
    expect(note.textContent).toContain("Certificado");
    expect(note.textContent).toContain("ainda não está disponível");
    expect(note.textContent).toContain("Disponível após a aprovação.");

    fireEvent.click(screen.getByRole("tab", { name: /Execução/ }));
    expect(screen.getByText("Painel Execução")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("fades the edge that hides more tabs and scrolls the open tab into view", async () => {
    render(<Harness initial="certificate" />);
    const list = document.querySelector<HTMLElement>(
      '[data-slot="stage-tabs-list"]',
    );
    expect(list).toBeTruthy();
    if (!list) return;
    // jsdom has no layout: give the list a phone-sized box and the tabs
    // positions, then let the list measure itself.
    Object.defineProperty(list, "clientWidth", { value: 200 });
    Object.defineProperty(list, "scrollWidth", { value: 600 });
    const active = screen.getByRole("tab", { name: /Revisão/ });
    Object.defineProperty(active, "offsetLeft", { value: 380 });
    Object.defineProperty(active, "offsetWidth", { value: 120 });

    fireEvent.scroll(list);
    expect(list.hasAttribute("data-fade-end")).toBe(true);
    expect(list.hasAttribute("data-fade-start")).toBe(false);

    // Opening another stage scrolls it into view (on the next frame).
    fireEvent.click(active);
    await act(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(0))),
    );
    expect(list.scrollLeft).toBe(380 - (200 - 120) / 2);
    fireEvent.scroll(list);
    expect(list.hasAttribute("data-fade-start")).toBe(true);
  });

  it("wraps a caption to a second line on a phone instead of cutting it", () => {
    render(<Harness />);
    const captions = document.querySelectorAll<HTMLElement>(
      '[data-slot="stage-tab-caption"]',
    );
    expect(captions).toHaveLength(3);
    for (const caption of captions) {
      // The tab trigger is `whitespace-nowrap`; below `sm` the caption is
      // not, and it never truncates (no ellipsis, no overflow clip).
      expect(caption.className).toContain("max-sm:whitespace-normal");
      expect(caption.className).not.toMatch(/truncate|text-ellipsis/);
    }
    expect(captions[1]?.textContent).toContain("Atual");
  });

  it("draws no caption line for an empty caption (the check speaks)", () => {
    const stages: StageTab[] = [
      {
        value: "execution",
        label: "Execução",
        state: "done",
        caption: "",
        current: false,
      },
      {
        value: "review",
        label: "Revisão",
        state: "done",
        caption: "Encerrada em 09/12/2026",
        current: true,
      },
    ];
    render(
      <Tabs value="review">
        <StageTabsList aria-label="Etapas" activeValue="review">
          {stages.map((stage) => (
            <StageTabTrigger key={stage.value} stage={stage} />
          ))}
        </StageTabsList>
      </Tabs>,
    );
    const captions = document.querySelectorAll(
      '[data-slot="stage-tab-caption"]',
    );
    expect(captions).toHaveLength(1);
    expect(captions[0]?.textContent).toContain("Encerrada em 09/12/2026");
  });

  it("shows a chevron cue only while more tabs wait past the end edge", () => {
    render(<Harness />);
    const list = document.querySelector<HTMLElement>(
      '[data-slot="stage-tabs-list"]',
    );
    if (!list) throw new Error("no list");
    expect(document.querySelector('[data-slot="stage-tabs-more"]')).toBeNull();
    Object.defineProperty(list, "scrollWidth", {
      configurable: true,
      value: 600,
    });
    Object.defineProperty(list, "clientWidth", {
      configurable: true,
      value: 300,
    });
    fireEvent.scroll(list);
    expect(
      document.querySelector('[data-slot="stage-tabs-more"]'),
    ).not.toBeNull();
    // Scrolled to the end: nothing left to hint at.
    list.scrollLeft = 300;
    fireEvent.scroll(list);
    expect(document.querySelector('[data-slot="stage-tabs-more"]')).toBeNull();
  });

  it("draws no fade when every tab fits", () => {
    render(<Harness />);
    const list = document.querySelector<HTMLElement>(
      '[data-slot="stage-tabs-list"]',
    );
    expect(list?.hasAttribute("data-fade-end")).toBe(false);
  });

  it("passes axe", async () => {
    const { container } = render(<Harness />);
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
