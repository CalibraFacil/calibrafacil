import { describe, expect, it } from "vitest";
import {
  LIVE_NFSE_DOCUMENT_STATUSES,
  NFSE_DOCUMENT_STATUS,
  NFSE_DOCUMENT_STATUSES,
} from "../nfse";
import { NFSE_DOCUMENT_MACHINE } from "./nfse";

const machine = NFSE_DOCUMENT_MACHINE;

describe("NFS-e record state machine", () => {
  it("a record is born a draft (prepared here) or authorised (linked), nothing else", () => {
    expect(machine.creationStates().toSorted()).toEqual([
      "AUTHORIZED",
      "DRAFT",
    ]);
    expect(machine.targetOf(null, "prepare")).toBe("DRAFT");
    expect(machine.targetOf(null, "link")).toBe("AUTHORIZED");
    expect(machine.canTransition(null, "send")).toBe(false);
  });

  it("a draft is sent, and what is sent ends authorised or rejected", () => {
    expect(machine.targetOf("DRAFT", "send")).toBe("SENT");
    expect(machine.targetOf("SENT", "authorize")).toBe("AUTHORIZED");
    expect(machine.targetOf("SENT", "reject")).toBe("REJECTED");
    // Never authorised without having been sent, never sent twice.
    expect(machine.canTransition("DRAFT", "authorize")).toBe(false);
    expect(machine.canTransition("SENT", "send")).toBe(false);
    expect(machine.canTransition("AUTHORIZED", "send")).toBe(false);
    expect(machine.allowedFrom("send")).toEqual(["DRAFT"]);
    expect(machine.allowedFrom("authorize")).toEqual(["SENT"]);
  });

  it("only an authorised note is canceled, and the import may find it canceled or substituted", () => {
    expect(machine.allowedFrom("cancel")).toEqual(["AUTHORIZED"]);
    expect(machine.targetOf("AUTHORIZED", "cancel")).toBe("CANCELED");
    expect(machine.targetsOf("AUTHORIZED", "sync_remote").toSorted()).toEqual([
      "CANCELED",
      "SUBSTITUTED",
    ]);
    expect(machine.canTransition("SENT", "cancel")).toBe(false);
    expect(machine.canTransition("DRAFT", "cancel")).toBe(false);
  });

  it("rejected, canceled and substituted are final", () => {
    expect(machine.terminalStates().toSorted()).toEqual([
      "CANCELED",
      "REJECTED",
      "SUBSTITUTED",
    ]);
    for (const state of ["REJECTED", "CANCELED", "SUBSTITUTED"] as const) {
      expect(machine.commandsFrom(state)).toEqual([]);
    }
  });

  it("the database guard gets exactly these moves", () => {
    expect(
      machine
        .statePairs()
        .map(([from, to]) => `${from}>${to}`)
        .toSorted(),
    ).toEqual([
      "AUTHORIZED>CANCELED",
      "AUTHORIZED>SUBSTITUTED",
      "DRAFT>SENT",
      "SENT>AUTHORIZED",
      "SENT>REJECTED",
    ]);
  });

  it("every status has a label and a tone, and the live ones are those that still hold their billing lines", () => {
    for (const status of NFSE_DOCUMENT_STATUSES) {
      expect(NFSE_DOCUMENT_STATUS.label(status)).not.toBe("");
      expect(NFSE_DOCUMENT_STATUS.tone(status)).toBeTruthy();
    }
    expect(LIVE_NFSE_DOCUMENT_STATUSES).toEqual([
      "DRAFT",
      "SENT",
      "AUTHORIZED",
    ]);
    expect(
      NFSE_DOCUMENT_STATUSES.filter(
        (status) =>
          !LIVE_NFSE_DOCUMENT_STATUSES.some((live) => live === status),
      ).toSorted(),
    ).toEqual(machine.terminalStates().toSorted());
  });
});
