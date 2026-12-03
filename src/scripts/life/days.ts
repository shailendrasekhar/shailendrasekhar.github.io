/** A calendar day as 'YYYY-MM-DD'. The game's day starts at 04:00 local time, not midnight. */
export type Day = string;

/** Before this hour, activity still counts towards the previous day (a 02:00 meal is "last night"). */
export const DAY_START_HOUR = 4;
const MINUTES_PER_DAY = 24 * 60;
const MS_PER_DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

function parts(day: Day): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}

function utc(day: Day): number {
  const [y, m, d] = parts(day);
  return Date.UTC(y, m - 1, d);
}

/** The game day a moment belongs to. */
export function toDay(moment: Date): Day {
  const shifted = new Date(moment.getTime() - DAY_START_HOUR * 3_600_000);
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

export const today = (): Day => toDay(new Date());

export function addDays(day: Day, n: number): Day {
  return new Date(utc(day) + n * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export const daysBetween = (from: Day, to: Day): number => Math.round((utc(to) - utc(from)) / MS_PER_DAY);

/** 0 = Monday … 6 = Sunday. */
export const weekday = (day: Day): number => (new Date(utc(day)).getUTCDay() + 6) % 7;

export const mondayOf = (day: Day): Day => addDays(day, -weekday(day));

export function mondayOnOrAfter(day: Day): Day {
  const w = weekday(day);
  return w === 0 ? day : addDays(day, 7 - w);
}

/** Every day from `from` to `to`, inclusive. */
export function eachDay(from: Day, to: Day): Day[] {
  const days: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
  new Date(utc(day)).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });

/** "Wed 2 Dec" */
export const formatDay = (day: Day): string => format(day, { weekday: 'short', day: 'numeric', month: 'short' });
/** "Wed" */
export const weekdayName = (day: Day): string => format(day, { weekday: 'short' });
/** "Wednesday" */
export const weekdayLong = (day: Day): string => format(day, { weekday: 'long' });
/** "2 Dec" */
export const formatDate = (day: Day): string => format(day, { day: 'numeric', month: 'short' });

/** "Mon 21 to Sun 27 Dec", leaving out the first month when both share it. */
export function formatRange(from: Day, to: Day): string {
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  const start = sameMonth ? `${weekdayName(from)} ${Number(from.slice(8))}` : formatDay(from);
  return `${start} to ${formatDay(to)}`;
}

/** A wall-clock time ('HH:MM' or 'HH:MM:SS') as minutes after the game day starts: 09:45 → 345, 01:00 → 1260. */
export function timeToDayMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h * 60 + m - DAY_START_HOUR * 60 + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/** The inverse of timeToDayMinutes, as 'HH:MM'. */
export function dayMinutesToTime(minutes: number): string {
  const wall = ((Math.round(minutes) + DAY_START_HOUR * 60) % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${pad(Math.floor(wall / 60))}:${pad(wall % 60)}`;
}

/** A moment as minutes after its game day started. */
export const momentDayMinutes = (moment: Date): number =>
  timeToDayMinutes(`${moment.getHours()}:${moment.getMinutes()}`);

/** 'HH:MM' for a moment. */
export const clockTime = (moment: Date): string => `${pad(moment.getHours())}:${pad(moment.getMinutes())}`;

/** "1 h 20", "45 min", "2 h" */
export function formatMinutes(total: number): string {
  const minutes = Math.max(0, Math.round(total));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${pad(m)}`;
}

/** "1:20:14" for a running timer. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

export function greeting(moment: Date): string {
  const h = moment.getHours();
  if (h >= DAY_START_HOUR && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 22) return 'Good evening';
  return 'Late night';
}
