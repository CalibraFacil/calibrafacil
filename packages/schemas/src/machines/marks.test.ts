import { describe, expect, it } from "vitest";
import {
  MARK_ACCOUNTABILITY_MACHINE,
  MARK_MACHINE,
  MARK_NOTICE_MACHINE,
} from "./marks";

describe("mark machine", () => {
  it("applies a mark only after it is distributed", () => {
    expect(MARK_MACHINE.canTransition("available", "apply")).toBe(false);
    expect(MARK_MACHINE.canTransition("with_technician", "apply")).toBe(true);
  });

  it("removes or finds broken only an applied mark", () => {
    expect(MARK_MACHINE.allowedFrom("remove")).toEqual(["applied"]);
    expect(MARK_MACHINE.allowedFrom("find_broken")).toEqual(["applied"]);
  });

  it("closes only marks still in hand", () => {
    for (const command of [
      "spoil",
      "lose",
      "report_stolen",
      "return_to_authority",
      "cancel",
    ] as const) {
      expect(MARK_MACHINE.allowedFrom(command)).toEqual([
        "available",
        "with_technician",
      ]);
    }
  });

  it("creates marks available", () => {
    expect(MARK_MACHINE.creationStates()).toEqual(["available"]);
  });
});

describe("accountability and notice machines", () => {
  it("lets a report be reopened after it was lançada", () => {
    expect(
      MARK_ACCOUNTABILITY_MACHINE.canTransition("reported", "reopen"),
    ).toBe(true);
    expect(
      MARK_ACCOUNTABILITY_MACHINE.canTransition("reported", "mark_reported"),
    ).toBe(false);
  });

  it("communicates a notice only once until reopened", () => {
    expect(
      MARK_NOTICE_MACHINE.canTransition("communicated", "mark_communicated"),
    ).toBe(false);
    expect(MARK_NOTICE_MACHINE.canTransition("communicated", "reopen")).toBe(
      true,
    );
  });
});
