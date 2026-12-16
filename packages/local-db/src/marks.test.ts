import os from "node:os";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import type { JobMarksDto } from "@calibra-facil/contracts";
import { openLocalDatabase } from "./database";
import {
  cacheJobMarksPack,
  getLocalJobMarks,
  LocalMarkNotInHandError,
  recordLocalMarkEntries,
  settleLocalMarkEntries,
} from "./marks";
import { migration0030MarkCapture } from "./migrations/0030_mark_capture";
import { sqliteMarkGuardsSql } from "./state-machines";

const tempDirectories: string[] = [];

function openDatabase() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "calibra-marks-"));
  tempDirectories.push(directory);
  return openLocalDatabase({
    filePath: path.join(directory, "calibra.sqlite"),
  });
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

const PACK: JobMarksDto = {
  applicable: true,
  notApplicableReason: null,
  allowedActions: ["removed", "applied"],
  job: { kind: "calibration_job", id: 7, publicId: "job-7", label: "CAL-7" },
  authorization: {
    id: 1,
    kind: "BR_PERMISSIONARIA",
    number: "60001234",
    authority: null,
    validUntil: null,
    markSupply: {},
  },
  markTypes: ["BR_REPAIR_MARK", "BR_SEALING_SEAL"],
  assetId: 3,
  modelKey: "text:toledo|prix 3",
  modelLabel: "Toledo Prix 3",
  sealingPoints: [],
  catalogPoints: [],
  catalogPlan: null,
  pointSuggestions: [],
  entries: [],
  heldMarks: [
    {
      id: 11,
      markType: "BR_REPAIR_MARK",
      number: "123456782",
      displayNumber: "12.345.678-2",
    },
    {
      id: 12,
      markType: "BR_SEALING_SEAL",
      number: "C12345676",
      displayNumber: "C1234567-6",
    },
  ],
  noSealRemovedDeclared: false,
  servicePerformed: true,
  accountability: null,
  notices: [],
  deliveryWarnings: [],
};

function entry(overrides: Record<string, unknown>) {
  return {
    clientEntryId: `local-${Math.random().toString(36).slice(2, 12)}`,
    action: "applied" as const,
    markType: "BR_REPAIR_MARK" as const,
    numberText: null,
    numberMissingReason: null,
    sealingPointId: null,
    sealingPointText: null,
    foundCondition: null,
    irregularitySuspected: false,
    controlStubOn: null,
    pendingSupply: false,
    performedByUserId: null,
    performedAt: null,
    photoAttachmentId: null,
    ...overrides,
  };
}

const CONTEXT = {
  organizationId: "org-1",
  actorUserId: "tech-1",
  deviceId: "device-1",
};

describe("offline capture of marks", () => {
  it("migration 0030 carries the held-mark guard generated from the mark machine", () => {
    expect(migration0030MarkCapture.sql).toContain(
      sqliteMarkGuardsSql().trim(),
    );
  });

  it("applies a held mark offline, queues the entries and keeps them on the job until they sync", () => {
    const database = openDatabase();
    cacheJobMarksPack(database, {
      jobKey: "calibration_job:7",
      organizationId: "org-1",
      userId: "tech-1",
      pack: PACK,
    });
    recordLocalMarkEntries(database, {
      ...CONTEXT,
      command: {
        serviceOrderId: null,
        calibrationJobId: 7,
        noSealRemovedDeclared: null,
        serviceNotPerformed: null,
        entries: [
          entry({ numberText: "12.345.678-2" }),
          entry({
            action: "removed",
            markType: "BR_SEALING_SEAL",
            numberText: "4417722",
            foundCondition: "broken",
          }),
        ],
      },
    });
    const view = getLocalJobMarks(database, {
      jobKey: "calibration_job:7",
      organizationId: "org-1",
      userId: "tech-1",
    });
    expect(view?.entries.map((e) => e.action)).toEqual(["applied", "removed"]);
    expect(view?.heldMarks.map((m) => m.id)).toEqual([12]);
    const outbox = database.prepare("SELECT operation FROM outbox").all();
    expect(outbox).toEqual([{ operation: "record_local_mark_entries" }]);
  });

  it("refuses offline a number that is not in the technician's hands", () => {
    const database = openDatabase();
    cacheJobMarksPack(database, {
      jobKey: "calibration_job:7",
      organizationId: "org-1",
      userId: "tech-1",
      pack: PACK,
    });
    expect(() =>
      recordLocalMarkEntries(database, {
        ...CONTEXT,
        command: {
          serviceOrderId: null,
          calibrationJobId: 7,
          noSealRemovedDeclared: null,
          serviceNotPerformed: null,
          entries: [entry({ numberText: "12.345.679-0" })],
        },
      }),
    ).toThrow(LocalMarkNotInHandError);
    expect(database.prepare("SELECT count(*) AS n FROM outbox").get()).toEqual({
      n: 0,
    });
  });

  it("the guard refuses a held mark created applied or moved by an illegal transition", () => {
    const database = openDatabase();
    expect(() =>
      database
        .prepare(
          "INSERT INTO held_marks (id, organization_id, holder_user_id, mark_type, number, display_number, status, updated_at) VALUES (1, 'o', 'u', 'BR_REPAIR_MARK', 'n', 'n', 'applied', 'now')",
        )
        .run(),
    ).toThrow(/illegal mark creation status/);
    database
      .prepare(
        "INSERT INTO held_marks (id, organization_id, holder_user_id, mark_type, number, display_number, status, updated_at) VALUES (1, 'o', 'u', 'BR_REPAIR_MARK', 'n', 'n', 'with_technician', 'now')",
      )
      .run();
    expect(() =>
      database
        .prepare("UPDATE held_marks SET status = 'removed' WHERE id = 1")
        .run(),
    ).toThrow(/illegal mark transition/);
  });

  it("a push that kept an entry as own_unlisted opens a conflict for a manager", () => {
    const database = openDatabase();
    settleLocalMarkEntries(database, {
      eventId: "event:1",
      jobKey: "calibration_job:7",
      conflicts: [
        {
          clientEntryId: "local-1",
          numberText: "12.345.678-2",
          reason: "mark_held_by_other",
        },
      ],
    });
    expect(
      database
        .prepare(
          "SELECT conflict_type, status, entity_type FROM sync_conflicts",
        )
        .all(),
    ).toEqual([
      {
        conflict_type: "mark_not_in_hand",
        status: "open",
        entity_type: "mark_entry",
      },
    ]);
  });
});
