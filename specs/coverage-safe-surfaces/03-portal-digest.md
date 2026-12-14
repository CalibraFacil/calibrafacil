# Mini-spec: portal-digest frequency coverage

Target: `packages/shared/src/portal-digest.ts`
Test file: `packages/shared/src/portal-digest.test.ts` (Vitest)

## Context

`portalDigestFrequenciesFor(date, timeZone)` decides which digest frequencies fire on a
given run for a laboratory. WEEKLY only on the laboratory's Monday. Pure date logic; easy
to get the day-of-week boundary wrong. Use fixed UTC instants.

## Acceptance Criteria

- REQ-DIG-001: WHEN the instant is a Monday in the given zone (UTC in these cases), the
  function SHALL return `["DAILY", "WEEKLY"]` (both, in that order).
- REQ-DIG-002: WHEN the instant is any other day in the given zone, the function SHALL
  return `["DAILY"]` only.
- REQ-DIG-003: The function SHALL key off the laboratory's day: an instant that is
  Monday in the laboratory's zone but Sunday in UTC (and vice-versa) SHALL be
  classified by the laboratory's day.
