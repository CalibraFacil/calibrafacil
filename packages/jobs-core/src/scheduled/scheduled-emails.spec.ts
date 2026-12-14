import { describe, expect, it } from "vitest";
import {
  dueScheduledEmails,
  SCHEDULED_EMAIL_RECIPES,
} from "./scheduled-emails";

const HOUR_MS = 60 * 60 * 1000;

type Send = { recipe: string; localDay: string; at: string };

function tick(
  timeZone: string,
  from: string,
  hours: number,
  recipes: ReadonlyArray<{
    recipe: string;
    localHour: number;
  }> = SCHEDULED_EMAIL_RECIPES,
  skip: (at: Date) => boolean = () => false,
): Send[] {
  const claimed = new Set<string>();
  const sends: Send[] = [];
  const start = new Date(from).getTime();
  for (let hour = 0; hour < hours; hour += 1) {
    const now = new Date(start + hour * HOUR_MS);
    if (skip(now)) continue;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      for (const { recipe, localDay } of dueScheduledEmails(
        now,
        timeZone,
        recipes,
      )) {
        const key = `${recipe}|${localDay}`;
        if (claimed.has(key)) continue;
        claimed.add(key);
        sends.push({ recipe, localDay, at: now.toISOString() });
      }
    }
  }
  return sends;
}

function onePerLocalDay(sends: Send[]) {
  const keys = sends.map((send) => `${send.recipe}|${send.localDay}`);
  expect(new Set(keys).size).toBe(keys.length);
}

describe("scheduled e-mails at each laboratory's local hour", () => {
  it("REQ-SCHED-1: in São Paulo the recipes go out at 08:00 and 09:00 UTC, the times they always had", () => {
    const sends = tick("America/Sao_Paulo", "2026-06-01T03:00:00Z", 72);
    expect(sends).toEqual([
      {
        recipe: "compliance-reminders",
        localDay: "2026-06-01",
        at: "2026-06-01T08:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-06-01",
        at: "2026-06-01T09:00:00.000Z",
      },
      {
        recipe: "compliance-reminders",
        localDay: "2026-06-02",
        at: "2026-06-02T08:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-06-02",
        at: "2026-06-02T09:00:00.000Z",
      },
      {
        recipe: "compliance-reminders",
        localDay: "2026-06-03",
        at: "2026-06-03T08:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-06-03",
        at: "2026-06-03T09:00:00.000Z",
      },
    ]);
  });

  it("REQ-SCHED-2: in Montreal the recipes follow the local clock across both DST changes", () => {
    const spring = tick("America/Montreal", "2026-03-07T05:00:00Z", 72);
    onePerLocalDay(spring);
    expect(
      spring.filter((send) => send.recipe === "compliance-reminders"),
    ).toEqual([
      {
        recipe: "compliance-reminders",
        localDay: "2026-03-07",
        at: "2026-03-07T10:00:00.000Z",
      },
      {
        recipe: "compliance-reminders",
        localDay: "2026-03-08",
        at: "2026-03-08T09:00:00.000Z",
      },
      {
        recipe: "compliance-reminders",
        localDay: "2026-03-09",
        at: "2026-03-09T09:00:00.000Z",
      },
    ]);

    const autumn = tick("America/Montreal", "2026-10-31T04:00:00Z", 72);
    onePerLocalDay(autumn);
    expect(autumn.filter((send) => send.recipe === "portal-digest")).toEqual([
      {
        recipe: "portal-digest",
        localDay: "2026-10-31",
        at: "2026-10-31T10:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-11-01",
        at: "2026-11-01T11:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-11-02",
        at: "2026-11-02T11:00:00.000Z",
      },
    ]);
  });

  it("REQ-SCHED-3: a local hour the clock skips sends once, at the first tick after it", () => {
    const recipes = [{ recipe: "at-two", localHour: 2 }];
    expect(
      tick("America/Montreal", "2026-03-08T05:00:00Z", 24, recipes),
    ).toEqual([
      {
        recipe: "at-two",
        localDay: "2026-03-08",
        at: "2026-03-08T07:00:00.000Z",
      },
    ]);
    expect(
      tick("Pacific/Auckland", "2026-09-26T12:00:00Z", 24, recipes),
    ).toEqual([
      {
        recipe: "at-two",
        localDay: "2026-09-27",
        at: "2026-09-26T14:00:00.000Z",
      },
    ]);
  });

  it("REQ-SCHED-4: a local hour the clock repeats sends once, at its first occurrence", () => {
    const recipes = [{ recipe: "at-one", localHour: 1 }];
    expect(
      tick("America/Montreal", "2026-11-01T04:00:00Z", 24, recipes),
    ).toEqual([
      {
        recipe: "at-one",
        localDay: "2026-11-01",
        at: "2026-11-01T05:00:00.000Z",
      },
    ]);
    const twice = [{ recipe: "at-two", localHour: 2 }];
    expect(tick("Pacific/Auckland", "2026-04-04T11:00:00Z", 24, twice)).toEqual(
      [
        {
          recipe: "at-two",
          localDay: "2026-04-05",
          at: "2026-04-04T13:00:00.000Z",
        },
      ],
    );
  });

  it("REQ-SCHED-5: in Kolkata the tick at the top of the UTC hour is half past the local hour", () => {
    const sends = tick("Asia/Kolkata", "2026-05-31T19:00:00Z", 48);
    onePerLocalDay(sends);
    expect(sends).toEqual([
      {
        recipe: "compliance-reminders",
        localDay: "2026-06-01",
        at: "2026-06-01T00:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-06-01",
        at: "2026-06-01T01:00:00.000Z",
      },
      {
        recipe: "compliance-reminders",
        localDay: "2026-06-02",
        at: "2026-06-02T00:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-06-02",
        at: "2026-06-02T01:00:00.000Z",
      },
    ]);
  });

  it("REQ-SCHED-6: in Auckland the recipes go out at the local hour on both sides of each DST change", () => {
    const april = tick("Pacific/Auckland", "2026-04-03T11:00:00Z", 72);
    onePerLocalDay(april);
    expect(
      april.filter((send) => send.recipe === "compliance-reminders"),
    ).toEqual([
      {
        recipe: "compliance-reminders",
        localDay: "2026-04-04",
        at: "2026-04-03T16:00:00.000Z",
      },
      {
        recipe: "compliance-reminders",
        localDay: "2026-04-05",
        at: "2026-04-04T17:00:00.000Z",
      },
      {
        recipe: "compliance-reminders",
        localDay: "2026-04-06",
        at: "2026-04-05T17:00:00.000Z",
      },
    ]);
    const september = tick("Pacific/Auckland", "2026-09-25T12:00:00Z", 72);
    onePerLocalDay(september);
    expect(september.filter((send) => send.recipe === "portal-digest")).toEqual(
      [
        {
          recipe: "portal-digest",
          localDay: "2026-09-26",
          at: "2026-09-25T18:00:00.000Z",
        },
        {
          recipe: "portal-digest",
          localDay: "2026-09-27",
          at: "2026-09-26T17:00:00.000Z",
        },
        {
          recipe: "portal-digest",
          localDay: "2026-09-28",
          at: "2026-09-27T17:00:00.000Z",
        },
      ],
    );
  });

  it("REQ-SCHED-7: a missed tick catches up later the same local day, and a missed day is not sent the next day", () => {
    const missedMorning = tick(
      "America/Sao_Paulo",
      "2026-06-01T03:00:00Z",
      24,
      SCHEDULED_EMAIL_RECIPES,
      (at) => at.getUTCHours() >= 8 && at.getUTCHours() < 20,
    );
    expect(missedMorning).toEqual([
      {
        recipe: "compliance-reminders",
        localDay: "2026-06-01",
        at: "2026-06-01T20:00:00.000Z",
      },
      {
        recipe: "portal-digest",
        localDay: "2026-06-01",
        at: "2026-06-01T20:00:00.000Z",
      },
    ]);

    const missedDay = tick(
      "America/Sao_Paulo",
      "2026-06-01T03:00:00Z",
      48,
      SCHEDULED_EMAIL_RECIPES,
      (at) => at.getTime() < Date.parse("2026-06-02T03:00:00Z"),
    );
    expect(missedDay.map((send) => send.localDay)).toEqual([
      "2026-06-02",
      "2026-06-02",
    ]);
  });
});
