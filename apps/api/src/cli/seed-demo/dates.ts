import type { Rng } from "./prng";

const LAB_UTC_OFFSET_HOURS = -3;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const OFFSET_MS = LAB_UTC_OFFSET_HOURS * HOUR_MS;

const WORK_START_HOUR = 8.5;
const WORK_END_HOUR = 17.5;

function labClock(date: Date): Date {
  return new Date(date.getTime() + OFFSET_MS);
}

function fromLabClock(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Date {
  return new Date(Date.UTC(year, month, day, hour, minute) - OFFSET_MS);
}

function labDayStart(date: Date): Date {
  const clock = labClock(date);
  return fromLabClock(
    clock.getUTCFullYear(),
    clock.getUTCMonth(),
    clock.getUTCDate(),
  );
}

export function isLabWeekday(date: Date): boolean {
  const day = labClock(date).getUTCDay();
  return day >= 1 && day <= 5;
}

export function labMonthStart(now: Date): Date {
  const clock = labClock(now);
  return fromLabClock(clock.getUTCFullYear(), clock.getUTCMonth(), 1);
}

function workTime(dayStart: Date, hour: number): Date {
  return new Date(dayStart.getTime() + hour * HOUR_MS);
}

export function toWorkingTime(date: Date): Date {
  let current = date;
  for (let guard = 0; guard < 10; guard += 1) {
    const clock = labClock(current);
    const hour = clock.getUTCHours() + clock.getUTCMinutes() / 60;
    const dayStart = labDayStart(current);
    if (!isLabWeekday(current)) {
      current = workTime(new Date(dayStart.getTime() - DAY_MS), 16.2);
      continue;
    }
    if (hour < WORK_START_HOUR) {
      current = workTime(new Date(dayStart.getTime() - DAY_MS), 16.4);
      continue;
    }
    if (hour > WORK_END_HOUR) return workTime(dayStart, 17.2);
    return current;
  }
  return current;
}

type Day = { start: Date; weight: number; latest: Date };

function workingDays(
  from: Date,
  now: Date,
  rng: Rng,
  recencyBoost: boolean,
): Day[] {
  const days: Day[] = [];
  const latestAllowed = new Date(now.getTime() - 10 * 60_000);
  for (
    let start = labDayStart(from);
    start.getTime() <= now.getTime();
    start = new Date(start.getTime() + DAY_MS)
  ) {
    if (!isLabWeekday(start)) continue;
    const dayEnd = workTime(start, WORK_END_HOUR);
    const latest =
      dayEnd.getTime() < latestAllowed.getTime() ? dayEnd : latestAllowed;
    const earliest = workTime(start, WORK_START_HOUR);
    if (latest.getTime() <= earliest.getTime() + 20 * 60_000) continue;
    const open =
      (latest.getTime() - earliest.getTime()) /
      ((WORK_END_HOUR - WORK_START_HOUR) * HOUR_MS);
    const volume = Math.exp(rng.normal(0, 0.35));
    const age = (now.getTime() - start.getTime()) / DAY_MS;
    const recency = recencyBoost ? 1 + Math.max(0, 30 - age) / 60 : 1;
    days.push({ start, weight: volume * recency * Math.min(1, open), latest });
  }
  return days;
}

function instantOn(day: Day, rng: Rng): Date {
  const earliest = workTime(day.start, WORK_START_HOUR);
  const span = day.latest.getTime() - earliest.getTime();
  return new Date(earliest.getTime() + Math.floor(rng.next() * span));
}

function drawFrom(days: readonly Day[], count: number, rng: Rng): Date[] {
  if (days.length === 0 || count <= 0) return [];
  const weights = days.map((day) => day.weight);
  return Array.from({ length: count }, () =>
    instantOn(rng.weighted(days, weights), rng),
  );
}

export type ApprovalSpread = {
  total: number;
  inLast30Days: number;
  minThisMonth: number;
  windowDays: number;
};

export function spreadApprovals(
  now: Date,
  spec: ApprovalSpread,
  rng: Rng,
): Date[] {
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
  const windowStart = new Date(now.getTime() - spec.windowDays * DAY_MS);
  const monthStart = labMonthStart(now);

  const recentDays = workingDays(thirtyDaysAgo, now, rng, true);
  const olderDays = workingDays(
    windowStart,
    new Date(thirtyDaysAgo.getTime() - DAY_MS),
    rng,
    false,
  );
  const recent = drawFrom(recentDays, spec.inLast30Days, rng);
  const older = drawFrom(olderDays, spec.total - spec.inLast30Days, rng);

  const all = [...older, ...recent];
  const monthDays = workingDays(monthStart, now, rng, true);
  const inMonth = all.filter(
    (date) => date.getTime() >= monthStart.getTime(),
  ).length;
  const shortfall = spec.minThisMonth - inMonth;
  if (shortfall > 0) {
    all.sort((a, b) => a.getTime() - b.getTime());
    if (monthDays.length > 0) {
      const moved = drawFrom(monthDays, shortfall, rng);
      all.splice(0, moved.length, ...moved);
    } else {
      const span = Math.max(
        now.getTime() - 10 * 60_000 - monthStart.getTime(),
        60_000,
      );
      const moved = Array.from(
        { length: shortfall },
        () => new Date(monthStart.getTime() + Math.floor(rng.next() * span)),
      );
      all.splice(0, moved.length, ...moved);
    }
  }
  return all.toSorted((a, b) => a.getTime() - b.getTime());
}

export function spreadRejections(now: Date, rng: Rng): Date[] {
  const monthStart = labMonthStart(now);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
  const monthDays = workingDays(monthStart, now, rng, false);
  const earlierEnd = new Date(
    Math.min(monthStart.getTime(), now.getTime()) - DAY_MS,
  );
  const earlierDays = workingDays(thirtyDaysAgo, earlierEnd, rng, false);
  const inMonth = drawFrom(
    monthDays.length > 0 ? monthDays : earlierDays,
    2,
    rng,
  );
  const earlier = drawFrom(
    earlierDays.length > 0 ? earlierDays : monthDays,
    1,
    rng,
  );
  return [...earlier, ...inMonth].toSorted((a, b) => a.getTime() - b.getTime());
}

export function labTimeOnDay(now: Date, dayOffset: number, hour: number): Date {
  const clock = labClock(new Date(now.getTime() + dayOffset * DAY_MS));
  return fromLabClock(
    clock.getUTCFullYear(),
    clock.getUTCMonth(),
    clock.getUTCDate(),
    Math.floor(hour),
    Math.round((hour % 1) * 60),
  );
}

export function calendarDay(date: Date): string {
  return labClock(date).toISOString().slice(0, 10);
}
