import { orgDb } from "../../../lib/org-db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  AUTOMATIC_SEND_MILESTONES,
  AUTOMATIC_SEND_MILESTONE_FIRES,
  type AutomaticSendMilestone,
} from "@calibra-facil/shared";

const mocks = vi.hoisted(
  (): {
    ruleRows: Array<{
      id: number;
      milestone: AutomaticSendMilestone;
      customerId: number | null;
      commercialAgreementId: number | null;
      serviceCategory: string | null;
      priority: number;
    }>;
  } => ({
    ruleRows: [],
  }),
);

vi.mock("@calibra-facil/db", () => {
  // `orgDb(...).transaction(...)` runs its callback on this same double (the
  // organization setting is a statement that needs no canned result).
  const database = {
    select: () => ({
      from: () => ({
        where: async () => mocks.ruleRows,
      }),
    }),
    execute: async () => [],
    transaction: async (run: (tx: unknown) => unknown) => run(database),
  };
  return { db: database };
});

import { evaluateMilestone, resolveAutomaticSendRule } from "../automatic-send";

beforeEach(() => {
  mocks.ruleRows = [];
});

describe("evaluateMilestone", () => {
  it("skips manual_only regardless of event", () => {
    expect(
      evaluateMilestone({
        event: "certificate_approved",
        ruleMilestone: "manual_only",
        serviceOrderAlreadySent: false,
        serviceOrderBlocked: false,
      }),
    ).toEqual({ shouldSend: false, outcome: "skipped_manual_only" });
  });

  it("skips when event does not match the rule milestone", () => {
    expect(
      evaluateMilestone({
        event: "service_order_delivered",
        ruleMilestone: "certificate_approved",
        serviceOrderAlreadySent: false,
        serviceOrderBlocked: false,
      }),
    ).toEqual({
      shouldSend: false,
      outcome: "skipped_milestone_not_matched",
    });
  });

  it("skips when the service order has already been sent", () => {
    expect(
      evaluateMilestone({
        event: "certificate_approved",
        ruleMilestone: "certificate_approved",
        serviceOrderAlreadySent: true,
        serviceOrderBlocked: false,
      }),
    ).toEqual({ shouldSend: false, outcome: "skipped_already_sent" });
  });

  it("skips when the service order is blocked", () => {
    expect(
      evaluateMilestone({
        event: "certificate_approved",
        ruleMilestone: "certificate_approved",
        serviceOrderAlreadySent: false,
        serviceOrderBlocked: true,
      }),
    ).toEqual({ shouldSend: false, outcome: "skipped_blocked" });
  });

  it("sends when event matches and the SO is neither sent nor blocked", () => {
    expect(
      evaluateMilestone({
        event: "certificate_approved",
        ruleMilestone: "certificate_approved",
        serviceOrderAlreadySent: false,
        serviceOrderBlocked: false,
      }),
    ).toEqual({ shouldSend: true, outcome: "sent" });
  });
});

describe("resolveAutomaticSendRule", () => {
  it("returns the fallback when no rules exist", async () => {
    mocks.ruleRows = [];
    const result = await orgDb("org-1").transaction((o) =>
      resolveAutomaticSendRule(
        {
          organizationId: "org-1",
          customerId: 10,
          commercialAgreementId: null,
          serviceName: null,
        },
        o,
      ),
    );
    expect(result).toEqual({
      id: null,
      milestone: "manual_only",
      scope: "fallback",
    });
  });

  it("prefers a customer-scoped override over the org default", async () => {
    mocks.ruleRows = [
      {
        id: 1,
        milestone: "manual_only",
        customerId: null,
        commercialAgreementId: null,
        serviceCategory: null,
        priority: 0,
      },
      {
        id: 2,
        milestone: "certificate_approved",
        customerId: 10,
        commercialAgreementId: null,
        serviceCategory: null,
        priority: 0,
      },
    ];
    const result = await orgDb("org-1").transaction((o) =>
      resolveAutomaticSendRule(
        {
          organizationId: "org-1",
          customerId: 10,
          commercialAgreementId: null,
          serviceName: null,
        },
        o,
      ),
    );
    expect(result.id).toBe(2);
    expect(result.scope).toBe("customer");
    expect(result.milestone).toBe("certificate_approved");
  });

  it("falls back to the org default when no override matches", async () => {
    mocks.ruleRows = [
      {
        id: 1,
        milestone: "service_order_delivered",
        customerId: null,
        commercialAgreementId: null,
        serviceCategory: null,
        priority: 0,
      },
      {
        id: 2,
        milestone: "certificate_approved",
        customerId: 999,
        commercialAgreementId: null,
        serviceCategory: null,
        priority: 0,
      },
    ];
    const result = await orgDb("org-1").transaction((o) =>
      resolveAutomaticSendRule(
        {
          organizationId: "org-1",
          customerId: 10,
          commercialAgreementId: null,
          serviceName: null,
        },
        o,
      ),
    );
    expect(result.id).toBe(1);
    expect(result.scope).toBe("organization");
    expect(result.milestone).toBe("service_order_delivered");
  });

  it("breaks ties by higher priority then higher id", async () => {
    mocks.ruleRows = [
      {
        id: 5,
        milestone: "manual_only",
        customerId: 10,
        commercialAgreementId: null,
        serviceCategory: null,
        priority: 0,
      },
      {
        id: 7,
        milestone: "certificate_approved",
        customerId: 10,
        commercialAgreementId: null,
        serviceCategory: null,
        priority: 10,
      },
      {
        id: 8,
        milestone: "service_order_delivered",
        customerId: 10,
        commercialAgreementId: null,
        serviceCategory: null,
        priority: 0,
      },
    ];
    const result = await orgDb("org-1").transaction((o) =>
      resolveAutomaticSendRule(
        {
          organizationId: "org-1",
          customerId: 10,
          commercialAgreementId: null,
          serviceName: null,
        },
        o,
      ),
    );
    expect(result.id).toBe(7);
    expect(result.scope).toBe("customer");
  });
});

// The settings page tells the lab which milestones send on their own, from
// AUTOMATIC_SEND_MILESTONE_FIRES. A milestone fires only if some code raises it
// through triggerAutomaticSendForMilestone, so the map is checked against the
// call sites themselves: adding a trigger (or removing one) without updating
// the map, and with it the copy, fails here.
describe("AUTOMATIC_SEND_MILESTONE_FIRES", () => {
  const repoRoot = resolve(__dirname, "../../../../../..");

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      if (name === "node_modules" || name === "dist") return [];
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sourceFiles(path);
      return /\.tsx?$/.test(name) && !/\.(spec|test)\./.test(name)
        ? [path]
        : [];
    });
  }

  const TRIGGER = "triggerAutomaticSendForMilestone";

  /** The source with comments, imports/re-exports and the definition removed. */
  function codeOnly(text: string): string {
    return text
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1")
      .replace(
        /\b(?:import|export)\s+(?:type\s+)?\{[^}]*\}\s*from\s*["'][^"']+["']/g,
        "",
      )
      .replace(new RegExp(`function\\s+${TRIGGER}\\b`, "g"), "");
  }

  /**
   * The milestones raised by a literal `triggerAutomaticSendForMilestone({
   * event: "...", serviceOrderId ... })`, plus how many times the function is
   * referenced at all. A call the literal scan cannot read (an aliased or
   * variable event, a spread, a wrapper, a reordered key) makes the two counts
   * differ, so it fails the test instead of silently not being seen.
   */
  function firedEvents(): {
    events: Set<string>;
    references: number;
    parsed: number;
  } {
    const events = new Set<string>();
    let references = 0;
    let parsed = 0;
    for (const root of [
      "apps/api/src",
      "apps/worker/src",
      "packages/jobs-core/src",
    ]) {
      let files: string[] = [];
      try {
        files = sourceFiles(join(repoRoot, root));
      } catch {
        continue;
      }
      for (const file of files) {
        const text = codeOnly(readFileSync(file, "utf8"));
        references += text.split(TRIGGER).length - 1;
        let from = text.indexOf(`${TRIGGER}({`);
        while (from !== -1) {
          const call = text.slice(from, from + 400);
          const match = /event:\s*"([a-z_]+)"\s*,\s*serviceOrderId/.exec(call);
          if (match?.[1]) {
            events.add(match[1]);
            parsed += 1;
          }
          from = text.indexOf(`${TRIGGER}({`, from + 1);
        }
      }
    }
    return { events, references, parsed };
  }

  it("lists every milestone", () => {
    expect(Object.keys(AUTOMATIC_SEND_MILESTONE_FIRES).sort()).toEqual(
      [...AUTOMATIC_SEND_MILESTONES].sort(),
    );
  });

  it("is true exactly for the milestones some call site raises", () => {
    const { events: fired } = firedEvents();
    expect(fired.size).toBeGreaterThan(0);
    for (const milestone of AUTOMATIC_SEND_MILESTONES) {
      expect(fired.has(milestone), milestone).toBe(
        AUTOMATIC_SEND_MILESTONE_FIRES[milestone],
      );
    }
  });

  it("reads every call site: none is aliased, spread, wrapped or reordered", () => {
    const { references, parsed } = firedEvents();
    expect(parsed).toBeGreaterThan(0);
    // Every non-import, non-definition mention must be a literal call the scan
    // understood; a variable, alias or reordered key would leave a mention
    // behind that no event was parsed from.
    expect(references).toBe(parsed);
  });

  it("never sends for a rule on a milestone that does not fire, as for manual_only", () => {
    for (const milestone of AUTOMATIC_SEND_MILESTONES) {
      if (AUTOMATIC_SEND_MILESTONE_FIRES[milestone]) continue;
      // The only event raised today is certificate_approved: it matches
      // neither a non-firing rule nor manual_only.
      const result = evaluateMilestone({
        event: "certificate_approved",
        ruleMilestone: milestone,
        serviceOrderAlreadySent: false,
        serviceOrderBlocked: false,
      });
      expect(result.shouldSend, milestone).toBe(false);
    }
  });
});
