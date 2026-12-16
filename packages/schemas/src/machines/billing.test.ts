import { describe, expect, it } from "vitest";
import { BILLING_DOCUMENT_MACHINE } from "./billing";

const machine = BILLING_DOCUMENT_MACHINE;

describe("billing document state machine", () => {
  it("a draft leaves only by being issued or voided, so it never reaches an issued state without a number", () => {
    expect(machine.commandsFrom("DRAFT").toSorted()).toEqual(["issue", "void"]);
    expect(machine.targetOf("DRAFT", "issue")).toBe("ISSUED");
    expect(machine.targetOf("DRAFT", "void")).toBe("VOID");
    expect(machine.canTransition("DRAFT", "record_payment")).toBe(false);
    expect(machine.canTransition("DRAFT", "sync_remote")).toBe(false);
  });

  it("only an issued document records a payment or mirrors its ERP", () => {
    expect(machine.allowedFrom("record_payment").toSorted()).toEqual([
      "ISSUED",
      "OVERDUE",
      "PAID",
    ]);
    expect(machine.allowedFrom("sync_remote").toSorted()).toEqual([
      "ISSUED",
      "OVERDUE",
      "PAID",
    ]);
    expect(machine.allowedFrom("issue")).toEqual(["DRAFT"]);
  });
});
