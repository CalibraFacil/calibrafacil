import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import type { VisitStatus } from "@calibra-facil/db/schema";

interface DbState {
  queue: Array<unknown>;
  setSpy: Mock<(args: unknown) => void>;
  rescheduleSpy: Mock<(args: unknown) => void>;
}

const dbState = vi.hoisted(
  (): DbState => ({ queue: [], setSpy: vi.fn(), rescheduleSpy: vi.fn() }),
);

vi.mock("@calibra-facil/db", async () => {
  const { visitRescheduleRequest } = await import("@calibra-facil/db/schema");
  const selectBuilder: Record<string, unknown> = {};
  for (const method of ["select", "from", "where", "limit"]) {
    selectBuilder[method] = () => selectBuilder;
  }
  // oxlint-disable-next-line unicorn/no-thenable
  selectBuilder["then"] = (
    resolve: (value: unknown) => unknown,
    reject: (reason: unknown) => unknown,
  ) =>
    Promise.resolve(dbState.queue.length > 0 ? dbState.queue.shift() : []).then(
      resolve,
      reject,
    );

  const thenableVoid: Record<string, unknown> = {};
  // oxlint-disable-next-line unicorn/no-thenable
  thenableVoid["then"] = (
    resolve: (value: unknown) => unknown,
    reject: (reason: unknown) => unknown,
  ) => Promise.resolve(undefined).then(resolve, reject);
  thenableVoid["returning"] = () => Promise.resolve([{ id: 1 }]);

  const whereBuilder: Record<string, unknown> = {
    where: () => thenableVoid,
  };

  const setBuilder: Record<string, unknown> = {
    set: (args: unknown) => {
      dbState.setSpy(args);
      return whereBuilder;
    },
  };

  return {
    db: {
      select: () => selectBuilder,
      update: (table: unknown) =>
        table === visitRescheduleRequest
          ? {
              set: (args: unknown) => {
                dbState.rescheduleSpy(args);
                return whereBuilder;
              },
            }
          : setBuilder,
    },
  };
});

import { db } from "@calibra-facil/db";
import { syncVisitStatusFromJobs } from "../visit-status-sync";

function pushVisit(status: VisitStatus): void {
  dbState.queue.push([{ status }]);
}

function pushMissingVisit(): void {
  dbState.queue.push([]);
}

function pushJobs(statuses: string[]): void {
  dbState.queue.push(statuses.map((s) => ({ status: s })));
}

beforeEach(() => {
  dbState.queue.length = 0;
});

describe("REQ-VISIT-001: null/undefined visitId", () => {
  it("REQ-VISIT-001: returns immediately for null visitId without any DB query", async () => {
    await syncVisitStatusFromJobs(null, db);
    expect(dbState.queue).toHaveLength(0);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });

  it("REQ-VISIT-001: returns immediately for undefined visitId without any DB query", async () => {
    await syncVisitStatusFromJobs(undefined, db);
    expect(dbState.queue).toHaveLength(0);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });
});

describe("REQ-VISIT-002: missing visit row", () => {
  it("REQ-VISIT-002: returns without updating when the visit does not exist", async () => {
    pushMissingVisit();
    await syncVisitStatusFromJobs(42, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });
});

describe("REQ-VISIT-003: terminal visit statuses", () => {
  it("REQ-VISIT-003: CANCELLED visit is never updated regardless of jobs", async () => {
    pushVisit("CANCELLED");
    pushJobs(["APPROVED"]);
    await syncVisitStatusFromJobs(7, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });

  it("REQ-VISIT-003: COMPLETED visit is never updated (no downgrade)", async () => {
    pushVisit("COMPLETED");
    pushJobs(["DRAFT"]);
    await syncVisitStatusFromJobs(7, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });
});

describe("REQ-VISIT-004: zero child jobs", () => {
  it("REQ-VISIT-004: PROPOSED visit with no jobs produces no update", async () => {
    pushVisit("PROPOSED");
    pushJobs([]);
    await syncVisitStatusFromJobs(5, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });

  it("REQ-VISIT-004: CONFIRMED visit with no jobs produces no update", async () => {
    pushVisit("CONFIRMED");
    pushJobs([]);
    await syncVisitStatusFromJobs(5, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });
});

describe("REQ-VISIT-005: all settled with at least one approved", () => {
  it("REQ-VISIT-005: all APPROVED → sets status to COMPLETED", async () => {
    pushVisit("IN_PROGRESS");
    pushJobs(["APPROVED", "APPROVED"]);
    await syncVisitStatusFromJobs(10, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "COMPLETED" });
    expect(dbState.rescheduleSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: "SUPERSEDED" }),
    );
  });

  it("REQ-VISIT-005: mix of APPROVED and CANCELED (all settled, one approved) → COMPLETED", async () => {
    pushVisit("IN_PROGRESS");
    pushJobs(["APPROVED", "CANCELED"]);
    await syncVisitStatusFromJobs(11, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "COMPLETED" });
  });

  it("REQ-VISIT-005: SUPERSEDED counts as approved — all settled with one SUPERSEDED → COMPLETED", async () => {
    pushVisit("IN_PROGRESS");
    pushJobs(["SUPERSEDED", "CANCELED"]);
    await syncVisitStatusFromJobs(12, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "COMPLETED" });
  });

  it("REQ-VISIT-005: all SUPERSEDED → sets status to COMPLETED", async () => {
    pushVisit("IN_PROGRESS");
    pushJobs(["SUPERSEDED", "SUPERSEDED"]);
    await syncVisitStatusFromJobs(13, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "COMPLETED" });
  });
});

describe("REQ-VISIT-006: all settled but all CANCELED", () => {
  it("REQ-VISIT-006: all CANCELED jobs do NOT trigger COMPLETED", async () => {
    pushVisit("IN_PROGRESS");
    pushJobs(["CANCELED", "CANCELED"]);
    await syncVisitStatusFromJobs(20, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });

  it("REQ-VISIT-006: single CANCELED job from PROPOSED → IN_PROGRESS not COMPLETED (anyStarted drives IN_PROGRESS)", async () => {
    pushVisit("PROPOSED");
    pushJobs(["CANCELED"]);
    await syncVisitStatusFromJobs(21, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "IN_PROGRESS" });
    expect(dbState.rescheduleSpy).not.toHaveBeenCalled();
  });
});

describe("REQ-VISIT-007: at least one non-DRAFT job advances PROPOSED/CONFIRMED to IN_PROGRESS", () => {
  it("REQ-VISIT-007: PROPOSED with one IN_PROGRESS job → IN_PROGRESS", async () => {
    pushVisit("PROPOSED");
    pushJobs(["IN_PROGRESS", "DRAFT"]);
    await syncVisitStatusFromJobs(30, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "IN_PROGRESS" });
  });

  it("REQ-VISIT-007: CONFIRMED with one APPROVED + one DRAFT (not all settled) → IN_PROGRESS", async () => {
    pushVisit("CONFIRMED");
    pushJobs(["APPROVED", "DRAFT"]);
    await syncVisitStatusFromJobs(31, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "IN_PROGRESS" });
  });

  it("REQ-VISIT-007: PROPOSED with one CANCELED job but not all approved → IN_PROGRESS (anyStarted)", async () => {
    pushVisit("PROPOSED");
    pushJobs(["CANCELED", "DRAFT"]);
    await syncVisitStatusFromJobs(32, db);
    expect(dbState.setSpy).toHaveBeenCalledOnce();
    expect(dbState.setSpy).toHaveBeenCalledWith({ status: "IN_PROGRESS" });
  });
});

describe("REQ-VISIT-008: all DRAFT jobs → no update to PROPOSED/CONFIRMED", () => {
  it("REQ-VISIT-008: PROPOSED visit + all DRAFT jobs → no update", async () => {
    pushVisit("PROPOSED");
    pushJobs(["DRAFT", "DRAFT"]);
    await syncVisitStatusFromJobs(40, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });

  it("REQ-VISIT-008: CONFIRMED visit + all DRAFT jobs → no update", async () => {
    pushVisit("CONFIRMED");
    pushJobs(["DRAFT"]);
    await syncVisitStatusFromJobs(41, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });

  it("REQ-VISIT-008: IN_PROGRESS visit + all DRAFT jobs → no update (IN_PROGRESS not in PROPOSED/CONFIRMED guard)", async () => {
    pushVisit("IN_PROGRESS");
    pushJobs(["DRAFT"]);
    await syncVisitStatusFromJobs(42, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });
});

describe("REQ-VISIT-009: next status equals current → no update", () => {
  it("REQ-VISIT-009: IN_PROGRESS visit with mixed jobs that would compute IN_PROGRESS → no update", async () => {
    pushVisit("IN_PROGRESS");
    pushJobs(["IN_PROGRESS", "DRAFT"]);
    await syncVisitStatusFromJobs(50, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });

  it("REQ-VISIT-009: PROPOSED with only DRAFT jobs → nextStatus=PROPOSED == current → no update", async () => {
    pushVisit("PROPOSED");
    pushJobs(["DRAFT"]);
    await syncVisitStatusFromJobs(51, db);
    expect(dbState.setSpy).not.toHaveBeenCalled();
  });
});
