import {
  addDays, daysBetween, dayMinutesToTime, eachDay, formatMinutes, mondayOf, mondayOnOrAfter, timeToDayMinutes, toDay, weekday,
  weekdayLong, weekdayName, type Day,
} from './days';
import { BRANCHES, XP, type BranchKey } from './rules';
import type { Checkin, LifeData, Review, Season, Size, Target, TargetKind, WeekGoal } from './types';

// ---------- What each kind of target is ----------

export const KIND_ORDER: TargetKind[] = ['wake_by', 'meal_by', 'exercise', 'deep_work', 'money_log'];

export const KIND_INFO: Record<TargetKind, { name: string; area: string; bar: string | null }> = {
  wake_by: { name: 'Wake by', area: 'Health · sleep', bar: 'Sleep' },
  meal_by: { name: 'Last meal by', area: 'Health · food', bar: 'Food' },
  exercise: { name: 'Exercise', area: 'Health · exercise', bar: 'Exercise' },
  deep_work: { name: 'Research deep work', area: 'Research', bar: 'Research' },
  money_log: { name: 'Log money', area: 'Money', bar: null },
};

export const kindOf = (target: Target) => target.kind as TargetKind;
const isTime = (target: Target) => target.kind === 'wake_by' || target.kind === 'meal_by';
/** Targets checked day by day (exercise is counted over the week). */
export const isDaily = (target: Target) => target.kind !== 'exercise';

/** The first season's name and its warm-up rule: at least 3 warm-up days, ending on a Sunday. */
export const SEASON_ONE = 'Base Camp';
export const WAYPOINTS = 5;
export const CAMP_WEEKS = 2;
export const firstWeekFor = (startsOn: Day): Day => mondayOnOrAfter(addDays(startsOn, 3));

// ---------- Lookups, built once per data change ----------

export interface Ctx {
  data: LifeData;
  season: Season | null;
  /** The current season's targets, in display order. */
  targets: Target[];
  checkinByDay: Map<Day, Checkin>;
  moneyDays: Set<Day>;
  /** Finished deep work minutes by `${day}|${branch}`. */
  minutes: Map<string, number>;
  daysOff: Set<Day>;
  goals: Map<string, WeekGoal[]>;
  reviews: Map<Day, Review>;
}

export function buildCtx(data: LifeData): Ctx {
  const season = data.seasons.reduce<Season | null>((latest, s) => (!latest || s.number > latest.number ? s : latest), null);
  const targets = season
    ? data.targets.filter((t) => t.season_id === season.id).sort((a, b) => KIND_ORDER.indexOf(kindOf(a)) - KIND_ORDER.indexOf(kindOf(b)))
    : [];

  const moneyDays = new Set(data.transactions.filter((t) => t.kind !== 'adjustment').map((t) => t.day));
  for (const c of data.checkins) if (c.no_spend) moneyDays.add(c.day);

  const minutes = new Map<string, number>();
  for (const s of data.sessions) {
    if (s.minutes == null) continue;
    const key = `${s.day}|${s.branch}`;
    minutes.set(key, (minutes.get(key) ?? 0) + s.minutes);
  }

  const goals = new Map<string, WeekGoal[]>();
  for (const g of data.weekGoals) {
    if (!goals.has(g.target_id)) goals.set(g.target_id, []);
    goals.get(g.target_id)!.push(g);
  }
  for (const list of goals.values()) list.sort((a, b) => a.week_start.localeCompare(b.week_start));

  return {
    data, season, targets, moneyDays, minutes, goals,
    checkinByDay: new Map(data.checkins.map((c) => [c.day, c])),
    daysOff: new Set(data.daysOff.map((d) => d.day)),
    reviews: new Map(data.reviews.map((r) => [r.week_start, r])),
  };
}

// ---------- Values, goals and whether a day counts ----------

/** Times: minutes after 04:00. Deep work: hours. Exercise: sessions. Money: logged or not. */
export function dayValue(ctx: Ctx, target: Target, day: Day, extraMinutes = 0): number | boolean | null {
  const checkin = ctx.checkinByDay.get(day);
  switch (kindOf(target)) {
    case 'wake_by':
      return checkin?.wake_time ? timeToDayMinutes(checkin.wake_time) : null;
    case 'meal_by':
      return checkin?.last_meal_time ? timeToDayMinutes(checkin.last_meal_time) : null;
    case 'exercise':
      return checkin?.exercise_sessions ?? 0;
    case 'deep_work': {
      const minutes = (ctx.minutes.get(`${day}|${target.branch}`) ?? 0) + extraMinutes;
      return minutes > 0 ? minutes / 60 : null;
    }
    case 'money_log':
      return ctx.moneyDays.has(day);
  }
}

export interface Goal {
  /** Times in minutes after 04:00, deep work in hours; null for targets that only count. */
  goal: number | null;
  /** Days a week (sessions for exercise). */
  count: number;
}

/** The goal in force for a week: its own row, or the latest earlier one. Null before any is set. */
export function goalFor(ctx: Ctx, target: Target, weekStart: Day): Goal | null {
  let found: WeekGoal | null = null;
  for (const g of ctx.goals.get(target.id) ?? []) {
    if (g.week_start > weekStart) break;
    found = g;
  }
  return found ? { goal: found.goal == null ? null : Number(found.goal), count: found.count } : null;
}

export const inWarmup = (ctx: Ctx, day: Day) => !!ctx.season && day < ctx.season.first_week_on;

/** The goal on a day; null in the warm-up, when logging is what counts. */
export const goalOn = (ctx: Ctx, target: Target, day: Day): Goal | null =>
  inWarmup(ctx, day) ? null : goalFor(ctx, target, mondayOf(day));

export function seasonGoal(target: Target): Goal {
  return { goal: target.season_goal == null ? null : Number(target.season_goal), count: target.season_count };
}

/** Whether a day meets the goal. Without a goal (the warm-up), logging it counts. */
export function metOn(ctx: Ctx, target: Target, day: Day, goal: Goal | null, extraMinutes = 0): boolean {
  const value = dayValue(ctx, target, day, extraMinutes);
  switch (kindOf(target)) {
    case 'money_log':
      return value === true;
    case 'exercise':
      return typeof value === 'number' && value > 0;
    case 'wake_by':
    case 'meal_by':
      return typeof value === 'number' && (goal?.goal == null || value <= goal.goal);
    case 'deep_work':
      return typeof value === 'number' && (goal?.goal == null || value >= goal.goal - 1e-9);
  }
}

// ---------- Weeks ----------

export interface SeasonWeek {
  /** 0 is the warm-up. */
  number: number;
  start: Day;
  end: Day;
}

export function weekOf(ctx: Ctx, day: Day): SeasonWeek {
  const season = ctx.season!;
  if (day < season.first_week_on) return { number: 0, start: season.starts_on, end: addDays(season.first_week_on, -1) };
  const number = Math.floor(daysBetween(season.first_week_on, day) / 7) + 1;
  const start = addDays(season.first_week_on, (number - 1) * 7);
  return { number, start, end: addDays(start, 6) };
}

/** Days needed in a week once days off are left out: 5 of 7 with one day off becomes 4 of 6. */
export const scaledCount = (count: number, available: number) =>
  Math.min(available, Math.round((count * available) / 7));

export type CellState = 'met' | 'miss' | 'today' | 'future' | 'off' | 'none' | 'outside';
export type WeekState = 'met' | 'on_track' | 'at_risk' | 'out_of_reach' | 'no_goal';

export interface WeekStatus {
  goal: Goal | null;
  needed: number;
  hits: number;
  /** Days still open: today until it's met, and later days, leaving out days off. */
  remaining: number;
  left: number;
  available: number;
  daysOff: number;
  state: WeekState;
  cells: { day: Day; state: CellState }[];
}

/** One target over a Monday-to-Sunday week, as of `today`. */
export function weekStatus(ctx: Ctx, target: Target, weekStart: Day, today: Day, liveMinutes = 0): WeekStatus {
  const season = ctx.season!;
  const goal = goalFor(ctx, target, weekStart);
  const days = eachDay(weekStart, addDays(weekStart, 6));
  const extra = (day: Day) => (day === today ? liveMinutes : 0);

  let hits = 0;
  let remaining = 0;
  let daysOff = 0;
  const cells = days.map((day) => {
    const off = ctx.daysOff.has(day);
    if (off) daysOff++;
    const met = metOn(ctx, target, day, goal, extra(day));
    // A day off is out of the week for daily targets: a 5-day goal becomes 4 of the other 6 days,
    // so a hit on that day doesn't count either (its XP still does). Exercise sessions count on any day.
    const daily = isDaily(target);
    if (!daily) hits += Number(dayValue(ctx, target, day) ?? 0);
    else if (met && !off) hits++;

    let state: CellState;
    if (day < season.starts_on) state = 'outside';
    else if (off && daily) state = 'off';
    else if (met) state = 'met';
    else if (off) state = 'off';
    else if (day > today) state = 'future';
    else if (day === today) state = 'today';
    else state = isDaily(target) ? 'miss' : 'none';

    if (!off && (day > today || (day === today && (!met || !isDaily(target))))) remaining++;
    return { day, state };
  });

  const available = 7 - daysOff;
  const needed = goal ? Math.max(1, scaledCount(goal.count, available)) : 0;
  const left = Math.max(0, needed - hits);

  let state: WeekState;
  if (!goal) state = 'no_goal';
  else if (left === 0) state = 'met';
  else if (left > remaining) state = 'out_of_reach';
  else if (needed >= available) state = 'on_track';
  else state = remaining - left < left / 2 ? 'at_risk' : 'on_track';

  return { goal, needed, hits, remaining, left, available, daysOff, state, cells };
}

/** Day squares for the warm-up, where logging is what counts and an empty day isn't a miss. */
export function warmupCells(ctx: Ctx, target: Target, today: Day, liveMinutes = 0): { day: Day; state: CellState }[] {
  const season = ctx.season!;
  return eachDay(season.starts_on, addDays(season.first_week_on, -1)).map((day) => {
    const met = metOn(ctx, target, day, null, day === today ? liveMinutes : 0);
    const state: CellState = met ? 'met' : ctx.daysOff.has(day) ? 'off' : day > today ? 'future' : day === today ? 'today' : 'none';
    return { day, state };
  });
}

/** The focus set in the review before a week (the warm-up's review sets the first week's). */
export function focusFor(ctx: Ctx, weekStart: Day): string | null {
  const season = ctx.season!;
  if (weekStart < season.first_week_on) return null;
  const key = weekStart === season.first_week_on ? mondayOf(season.starts_on) : addDays(weekStart, -7);
  return ctx.reviews.get(key)?.focus?.trim() || null;
}

/** The four bars of a stable week (sleep, food, exercise, research), as of `today`. */
export function stabilityBars(ctx: Ctx, weekStart: Day, today: Day, liveMinutes = 0) {
  return ctx.targets
    .filter((t) => KIND_INFO[kindOf(t)].bar)
    .map((t) => {
      const s = weekStatus(ctx, t, weekStart, today, kindOf(t) === 'deep_work' ? liveMinutes : 0);
      return { name: KIND_INFO[kindOf(t)].bar!, have: Math.min(s.hits, s.needed), need: s.needed };
    });
}

export type WeekResult = 'stable' | 'slipped' | 'in_play' | 'warmup';

/** A finished week is stable when every bar (sleep, food, exercise, research) is full. */
export function isStable(ctx: Ctx, weekStart: Day): boolean {
  const end = addDays(weekStart, 6);
  const bars = ctx.targets.filter((t) => KIND_INFO[kindOf(t)].bar);
  return bars.length > 0 && bars.every((t) => {
    const s = weekStatus(ctx, t, weekStart, end);
    return s.goal != null && s.hits >= s.needed;
  });
}

/** Whether a week's goals are already at the season goals: the condition for camping. */
export function atSeasonGoals(ctx: Ctx, weekStart: Day): boolean {
  return ctx.targets.every((t) => {
    const g = goalFor(ctx, t, weekStart);
    if (!g) return false;
    const s = seasonGoal(t);
    if (g.count < s.count) return false;
    if (s.goal == null || g.goal == null) return true;
    return isTime(t) ? g.goal <= s.goal : g.goal >= s.goal;
  });
}

export interface SeasonProgress {
  phase: 'warmup' | 'climb' | 'camp' | 'complete';
  week: SeasonWeek;
  weeks: { number: number; start: Day; result: WeekResult }[];
  waypoints: number;
  campWeeks: number;
  /** Where "you" are along the trail: 0 = start, 1–5 = waypoints, 6 = goals (camp), 8 = camping done. */
  position: number;
}

export function seasonProgress(ctx: Ctx, today: Day): SeasonProgress {
  const season = ctx.season!;
  const week = weekOf(ctx, today);
  const weeks: SeasonProgress['weeks'] = [{ number: 0, start: season.starts_on, result: 'warmup' }];
  let waypoints = 0;
  let campWeeks = 0;
  for (let n = 1, start = season.first_week_on; start <= today; n++, start = addDays(start, 7)) {
    const over = addDays(start, 6) < today;
    if (!over) {
      weeks.push({ number: n, start, result: 'in_play' });
      continue;
    }
    const stable = isStable(ctx, start);
    weeks.push({ number: n, start, result: stable ? 'stable' : 'slipped' });
    if (!stable) continue;
    if (waypoints < WAYPOINTS) waypoints++;
    else if (campWeeks < CAMP_WEEKS && atSeasonGoals(ctx, start)) campWeeks++;
  }

  const phase: SeasonProgress['phase'] =
    week.number === 0 ? 'warmup' : campWeeks >= CAMP_WEEKS ? 'complete' : waypoints >= WAYPOINTS ? 'camp' : 'climb';
  const position =
    phase === 'warmup' ? 0
      : phase === 'complete' ? 8
        : phase === 'camp' ? (atSeasonGoals(ctx, week.start) ? 6 + campWeeks + 0.5 : 5.5)
          : waypoints + 0.5;
  return { phase, week, weeks, waypoints, campWeeks, position };
}

// ---------- Streaks ----------

/** Days in a row a daily target was met, back from today (or yesterday while today is open). Days off are skipped. */
export function streak(ctx: Ctx, target: Target, today: Day): number {
  if (!isDaily(target) || !ctx.season) return 0;
  const met = (day: Day) => metOn(ctx, target, day, goalOn(ctx, target, day));
  let day = met(today) ? today : addDays(today, -1);
  let count = 0;
  while (day >= ctx.season.starts_on) {
    if (met(day)) count++;
    else if (!ctx.daysOff.has(day)) break;
    day = addDays(day, -1);
  }
  return count;
}

export function bestStreak(ctx: Ctx, target: Target, today: Day): number {
  if (!isDaily(target) || !ctx.season) return 0;
  let best = 0;
  let run = 0;
  for (const day of eachDay(ctx.season.starts_on, today)) {
    if (metOn(ctx, target, day, goalOn(ctx, target, day))) best = Math.max(best, ++run);
    else if (!ctx.daysOff.has(day) && day !== today) run = 0;
  }
  return best;
}

// ---------- XP ----------

export interface XpLine {
  label: string;
  branch: string | null;
  xp: number;
}

const deepWorkXp = (minutes: number) =>
  Math.round((Math.min(minutes, XP.deepWorkHoursCap * 60) / 60) * XP.deepWorkPerHour);

/** Everything a day earned, line by line (the "Day complete" screen). */
export function dayXp(ctx: Ctx, day: Day): XpLine[] {
  const lines: XpLine[] = [];
  for (const t of ctx.targets) {
    if (kindOf(t) === 'exercise') {
      const sessions = Math.min(Number(dayValue(ctx, t, day) ?? 0), 2);
      if (sessions) lines.push({ label: sessions > 1 ? `Exercise ×${sessions}` : 'Exercise', branch: t.branch, xp: sessions * XP.exerciseSession });
    } else if (metOn(ctx, t, day, goalOn(ctx, t, day))) {
      lines.push({ label: KIND_INFO[kindOf(t)].name, branch: t.branch, xp: XP.targetDay });
    }
  }
  for (const b of BRANCHES) {
    const minutes = ctx.minutes.get(`${day}|${b.key}`) ?? 0;
    if (minutes) lines.push({ label: `${b.name} deep work, ${formatMinutes(minutes)}`, branch: b.key, xp: deepWorkXp(minutes) });
  }
  for (const log of ctx.data.freeLogs) {
    if (log.day === day) lines.push({ label: log.title, branch: log.branch, xp: XP.freeLog[log.size as Size] ?? 0 });
  }
  return lines;
}

export interface XpTotals {
  branches: Record<BranchKey, number>;
  bonus: number;
  total: number;
}

/** All XP earned up to and including a day. */
export function xpUpTo(ctx: Ctx, upTo: Day): XpTotals {
  const branches = Object.fromEntries(BRANCHES.map((b) => [b.key, 0])) as Record<BranchKey, number>;
  const add = (branch: string, amount: number) => {
    if (branch in branches) branches[branch as BranchKey] += amount;
  };

  if (ctx.season) {
    for (const day of eachDay(ctx.season.starts_on, upTo)) {
      for (const t of ctx.targets) {
        if (kindOf(t) === 'exercise') add(t.branch, Math.min(Number(dayValue(ctx, t, day) ?? 0), 2) * XP.exerciseSession);
        else if (metOn(ctx, t, day, goalOn(ctx, t, day))) add(t.branch, XP.targetDay);
      }
    }
  }
  for (const [key, minutes] of ctx.minutes) {
    const [day, branch] = key.split('|');
    if (day <= upTo) add(branch, deepWorkXp(minutes));
  }
  for (const log of ctx.data.freeLogs) if (log.day <= upTo) add(log.branch, XP.freeLog[log.size as Size] ?? 0);

  let bonus = 0;
  for (const r of ctx.data.reviews) {
    if (!r.finished_at || toDay(new Date(r.finished_at)) > upTo) continue;
    bonus += XP.review;
    if (ctx.season && r.week_start >= ctx.season.first_week_on && isStable(ctx, r.week_start)) bonus += XP.stableWeek;
  }
  return { branches, bonus, total: Object.values(branches).reduce((a, b) => a + b, 0) + bonus };
}

// ---------- Words for goals and logs ----------

const hoursText = (hours: number) => formatMinutes(hours * 60);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A week goal: "09:15 · 5 days", "2 h · 5 days", "2 sessions", "Every day". */
export function goalText(target: Target, goal: Goal | null): string {
  if (!goal) return 'Not set';
  const days = goal.count === 7 ? 'every day' : plural(goal.count, 'day');
  switch (kindOf(target)) {
    case 'wake_by':
    case 'meal_by':
      return `${dayMinutesToTime(goal.goal ?? 0)} · ${days}`;
    case 'deep_work':
      return `${hoursText(goal.goal ?? 0)} · ${days}`;
    case 'exercise':
      return plural(goal.count, 'session');
    case 'money_log':
      return goal.count === 7 ? 'Every day' : plural(goal.count, 'day');
  }
}

/** The headline value of a goal, for the review's stepper: "09:00", "2 h 30", "3 sessions". */
export function goalValueText(target: Target, goal: Goal): string {
  switch (kindOf(target)) {
    case 'wake_by':
    case 'meal_by':
      return dayMinutesToTime(goal.goal ?? 0);
    case 'deep_work':
      return hoursText(goal.goal ?? 0);
    case 'exercise':
      return plural(goal.count, 'session');
    case 'money_log':
      return goal.count === 7 ? 'Every day' : plural(goal.count, 'day');
  }
}

export function seasonGoalText(target: Target): string {
  const g = seasonGoal(target);
  switch (kindOf(target)) {
    case 'wake_by':
    case 'meal_by':
      return dayMinutesToTime(g.goal ?? 0);
    case 'deep_work':
      return `${hoursText(g.goal ?? 0)} a day`;
    case 'exercise':
      return `${g.count} a week`;
    case 'money_log':
      return g.count === 7 ? 'Every day' : `${g.count} days a week`;
  }
}

/** The title of a target row: "Wake by 09:15", "Research deep work, 2 h", "Exercise twice a week". */
export function targetTitle(target: Target, goal: Goal | null): string {
  const name = KIND_INFO[kindOf(target)].name;
  if (!goal) return name;
  switch (kindOf(target)) {
    case 'wake_by':
    case 'meal_by':
      return `${name} ${dayMinutesToTime(goal.goal ?? 0)}`;
    case 'deep_work':
      return `${name}, ${hoursText(goal.goal ?? 0)}`;
    case 'exercise':
      return `${name} ${goal.count === 1 ? 'once' : goal.count === 2 ? 'twice' : `${goal.count} times`} a week`;
    case 'money_log':
      return goal.count === 7 ? 'Log money every day' : `Log money ${goal.count} days a week`;
  }
}

/** What's still needed this week, in words. */
export function leftText(target: Target, s: WeekStatus): string {
  if (s.state === 'no_goal') return 'Set in the Sunday review';
  if (s.state === 'met') return 'Done for the week';
  if (s.state === 'out_of_reach') return s.remaining === 0 ? 'Missed this week' : 'Out of reach this week';
  if (kindOf(target) === 'exercise') return `${s.left} more ${s.left === 1 ? 'session' : 'sessions'}`;
  if (s.needed >= s.available) return `${s.left} more ${s.left === 1 ? 'day' : 'days'}`;
  return `${s.left} of the next ${plural(s.remaining, 'day')}`;
}

/** What was logged over a stretch of days: a headline and a note. */
export function loggedSummary(ctx: Ctx, target: Target, from: Day, to: Day, today: Day, liveMinutes = 0): { value: string; note: string } {
  const last = to < today ? to : today;
  const days = last >= from ? eachDay(from, last) : [];
  const extra = (day: Day) => (day === today ? liveMinutes : 0);
  const kind = kindOf(target);

  if (kind === 'exercise') {
    const sessionDays = days.filter((d) => Number(dayValue(ctx, target, d) ?? 0) > 0);
    const total = days.reduce((sum, d) => sum + Number(dayValue(ctx, target, d) ?? 0), 0);
    if (!total) return { value: 'None yet', note: 'no sessions yet' };
    const names = sessionDays.length > 2 ? sessionDays.map(weekdayName).join(', ') : sessionDays.map(weekdayLong).join(' and ');
    return { value: plural(total, 'session'), note: names };
  }
  if (kind === 'money_log') {
    const logged = days.filter((d) => ctx.moneyDays.has(d)).length;
    return { value: `${logged} of ${days.length}`, note: 'days logged' };
  }

  const values = days
    .map((d) => ({ day: d, v: dayValue(ctx, target, d, extra(d)) }))
    .filter((x): x is { day: Day; v: number } => typeof x.v === 'number');
  if (!values.length) return { value: '—', note: 'nothing logged yet' };
  const avg = values.reduce((sum, x) => sum + x.v, 0) / values.length;
  const value = kind === 'deep_work' ? hoursText(avg) : dayMinutesToTime(avg);
  const warmup = inWarmup(ctx, from);
  if (warmup) return { value, note: `average · ${plural(values.length, 'day')} logged` };
  const met = values.filter((x) => metOn(ctx, target, x.day, goalOn(ctx, target, x.day), extra(x.day))).length;
  return { value, note: `average · ${met} of ${plural(values.length, 'day')} ${kind === 'deep_work' ? 'on goal' : 'on time'}` };
}

// ---------- The Sunday review ----------

export interface ReviewWeeks {
  /** The week looked back on (a Monday; the warm-up's first day for the warm-up). */
  reviewed: Day;
  reviewedIsWarmup: boolean;
  /** The Monday whose goals the review sets. */
  next: Day;
}

/**
 * On Sunday, review this week and set next week's goals. Until Wednesday, a missed review of last week
 * can still set this week's goals. In the warm-up, the review sets the first week's goals.
 */
export function reviewWeeks(ctx: Ctx, today: Day): ReviewWeeks {
  const season = ctx.season!;
  const thisWeek = mondayOf(today);
  const warmup = { reviewed: season.starts_on, reviewedIsWarmup: true };
  const finished = (week: Day) => !!ctx.reviews.get(reviewKey(week))?.finished_at;
  const anyGoals = ctx.targets.some((t) => (ctx.goals.get(t.id) ?? []).length > 0);

  if (today < season.first_week_on) return { ...warmup, next: season.first_week_on };
  if (weekday(today) === 6) return { reviewed: thisWeek, reviewedIsWarmup: false, next: addDays(thisWeek, 7) };
  const lastWeek = addDays(thisWeek, -7);
  const lastWasWarmup = lastWeek < season.first_week_on;
  const lastReviewKey = lastWasWarmup ? season.starts_on : lastWeek;
  if (!anyGoals || (weekday(today) <= 2 && !finished(lastReviewKey))) {
    return lastWasWarmup ? { ...warmup, next: thisWeek } : { reviewed: lastWeek, reviewedIsWarmup: false, next: thisWeek };
  }
  return { reviewed: thisWeek, reviewedIsWarmup: false, next: addDays(thisWeek, 7) };
}

/** The review row for a reviewed week; the warm-up's is stored under its first day's Monday. */
export const reviewKey = (reviewed: Day) => mondayOf(reviewed);

/** One step harder (+1) or easier (−1): 15 min for times, 30 min of deep work, one session or day for counts. */
export function stepGoal(target: Target, goal: Goal, direction: 1 | -1): Goal {
  const season = seasonGoal(target);
  switch (kindOf(target)) {
    case 'wake_by':
    case 'meal_by': {
      const current = goal.goal ?? 0;
      const next = current - 15 * direction;
      if (direction === 1) return { ...goal, goal: Math.max(next, Math.min(current, season.goal ?? 0)) };
      return { ...goal, goal: Math.min(next, 1425) };
    }
    case 'deep_work': {
      const current = goal.goal ?? 0;
      const next = current + 0.5 * direction;
      if (direction === 1) return { ...goal, goal: Math.min(next, Math.max(current, season.goal ?? 0)) };
      return { ...goal, goal: Math.max(next, 0.5) };
    }
    case 'exercise':
    case 'money_log': {
      const next = goal.count + direction;
      return { ...goal, count: direction === 1 ? Math.min(next, Math.max(goal.count, season.count)) : Math.max(next, 1) };
    }
  }
}

export const sameGoal = (a: Goal, b: Goal) => a.count === b.count && (a.goal ?? -1) === (b.goal ?? -1);

/** The first goals, from the warm-up's averages; never harder than the season goal. */
export function initialGoal(ctx: Ctx, target: Target): Goal {
  const season = ctx.season!;
  const s = seasonGoal(target);
  const days = eachDay(season.starts_on, addDays(season.first_week_on, -1));
  const count = Math.min(5, s.count);
  const values = days.map((d) => dayValue(ctx, target, d)).filter((v): v is number => typeof v === 'number' && v > 0);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

  switch (kindOf(target)) {
    case 'wake_by':
    case 'meal_by': {
      const start = avg == null ? (s.goal ?? 0) + 60 : Math.round(avg / 15) * 15;
      return { goal: Math.min(Math.max(start, s.goal ?? 0), 1425), count };
    }
    case 'deep_work': {
      const start = avg == null ? (s.goal ?? 1) / 2 : avg;
      return { goal: Math.min(Math.max(Math.round(start * 2) / 2, 0.5), Math.max(s.goal ?? 0.5, 0.5)), count };
    }
    case 'exercise': {
      const total = days.reduce((sum, d) => sum + Number(dayValue(ctx, target, d) ?? 0), 0);
      return { goal: null, count: Math.min(Math.max(Math.round((total * 7) / days.length), 1), s.count) };
    }
    case 'money_log':
      return { goal: null, count: s.count };
  }
}

/** The suggested goal for next week: one step on after a stable week, otherwise hold. */
export function suggestedGoal(ctx: Ctx, target: Target, current: Goal | null, stable: boolean): Goal {
  if (!current) return initialGoal(ctx, target);
  if (!stable) return current;
  const harder = stepGoal(target, current, 1);
  if (!sameGoal(harder, current)) return harder;
  // The value is at the season goal: step the days instead.
  const s = seasonGoal(target);
  return current.count < s.count ? { ...current, count: current.count + 1 } : current;
}
