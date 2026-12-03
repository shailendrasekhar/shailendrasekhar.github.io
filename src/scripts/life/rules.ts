import { addDays, daysBetween, type Day } from './days';
import type { LifeData, Size } from './types';

export const BRANCHES = [
  { key: 'research', name: 'Research' },
  { key: 'startup', name: 'Startup' },
  { key: 'learning', name: 'Learning' },
  { key: 'health', name: 'Health' },
  { key: 'money', name: 'Money' },
  { key: 'people', name: 'People' },
  { key: 'play', name: 'Life & play' },
] as const;
export type BranchKey = (typeof BRANCHES)[number]['key'];
export const branchName = (key: string) => BRANCHES.find((b) => b.key === key)?.name ?? key;

/** XP values. Changing one recalculates all history, since XP is never stored. */
export const XP = {
  targetDay: 10,
  exerciseSession: 10,
  deepWorkPerHour: 10,
  /** Deep work past this many hours a day (per branch) earns nothing more. */
  deepWorkHoursCap: 6,
  freeLog: { s: 10, m: 25, l: 60 } satisfies Record<Size, number>,
  review: 20,
  stableWeek: 50,
};

export const SIZES: { key: Size; label: string; desc: string }[] = [
  { key: 's', label: 'Small', desc: 'Quick: under 30 min, or a small step' },
  { key: 'm', label: 'Medium', desc: 'A proper session: 30 min to 2 h' },
  { key: 'l', label: 'Large', desc: 'Big: half a day, or a milestone' },
];

// ---------- Levels ----------

export interface Level {
  level: number;
  /** XP earned inside this level, and the XP the whole level spans. */
  into: number;
  span: number;
  /** level + progress through it, e.g. 4.4 */
  value: number;
}

function levelOn(xp: number, threshold: (level: number) => number): Level {
  let level = 1;
  while (threshold(level + 1) <= xp) level++;
  const floor = threshold(level);
  const span = threshold(level + 1) - floor;
  const into = Math.max(0, xp - floor);
  return { level, into, span, value: level + into / span };
}

/** The overall level from all XP: reaching level L takes 150 × (L−1)^1.5 XP. */
export const overallThreshold = (level: number) => Math.round(150 * Math.pow(level - 1, 1.5));
export const overallLevel = (xp: number) => levelOn(xp, overallThreshold);

/** A branch's level: reaching level L takes 100 × (L−1)^1.5 XP in that branch. */
export const branchLevel = (xp: number) => levelOn(xp, (level) => Math.round(100 * Math.pow(level - 1, 1.5)));

const TITLES = ['Newcomer', 'Hiker', 'Camper', 'Trekker', 'Climber', 'Scout', 'Ranger', 'Pathfinder', 'Mountaineer', 'Summiteer'];
export const levelTitle = (level: number) => TITLES[Math.min(level, TITLES.length) - 1];

// ---------- + Log suggestions ----------

const BRANCH_WORDS: [BranchKey, RegExp][] = [
  ['play', /\b(guitar|piano|music|song|sing|drum|game|gaming|movie|film|series|travel|trip|hike|trek|art|draw|sketch|paint|photo|cook|bake|garden|dance)/i],
  ['people', /\b(call|called|friend|friends|family|mom|mum|dad|parents|sister|brother|date|dinner with|lunch with|party|birthday|wedding|met |meet|visit)/i],
  ['startup', /\b(startup|pitch|deck|customer|users?\b|product|mvp|investor|cofounder|co-founder|launch|landing page|prototype|demo)/i],
  ['research', /\b(paper|thesis|experiment|research|lab\b|advisor|supervisor|conference|dataset|literature|related work|ablation)/i],
  ['learning', /\b(read|book|pages|course|learn|tutorial|lecture|study|language|lesson|chapter|podcast|class)/i],
  ['health', /\b(run|ran|gym|walk|yoga|workout|swim|cycle|cycling|stretch|meditat|doctor|dentist|sport|football|cricket|badminton|tennis)/i],
  ['money', /\b(budget|invest|tax|bank|saving|bills?|insurance|expenses)/i],
];

export function suggestBranch(text: string): BranchKey | null {
  for (const [branch, words] of BRANCH_WORDS) if (words.test(text)) return branch;
  return null;
}

/** Minutes mentioned in free text: "45 min", "1.5 h", "2 hours", "1h30". */
export function parseMinutes(text: string): number | null {
  const hours = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b\s*(\d{1,2})?/i.exec(text);
  const mins = /(\d+)\s*(?:m|min|mins|minute|minutes)\b/i.exec(text);
  let total = 0;
  if (hours) total += Number(hours[1]) * 60 + (hours[2] ? Number(hours[2]) : 0);
  if (mins && (!hours || mins.index > hours.index + hours[0].length - 1)) total += Number(mins[1]);
  return total > 0 ? Math.round(total) : null;
}

export const sizeForMinutes = (minutes: number): Size => (minutes < 30 ? 's' : minutes <= 120 ? 'm' : 'l');

// ---------- Money ----------

const RUNWAY_WINDOW_DAYS = 30;
export const RUNWAY_MIN_DAYS = 7;

export interface MoneySummary {
  balances: Map<string, number>;
  inHand: number;
  /** Days the money lasts at the recent average spend; null while there's under a week of tracking. */
  runwayDays: number | null;
  avgDailySpend: number;
}

export function moneySummary(data: LifeData, today: Day): MoneySummary {
  const balances = new Map(data.accounts.map((a) => [a.id, 0]));
  const move = (account: string | null, amount: number) => {
    if (account && balances.has(account)) balances.set(account, balances.get(account)! + amount);
  };
  for (const t of data.transactions) {
    const amount = Number(t.amount);
    if (t.kind === 'expense') move(t.account_id, -amount);
    else if (t.kind === 'income' || t.kind === 'adjustment') move(t.account_id, amount);
    else if (t.kind === 'transfer') {
      move(t.account_id, -amount);
      move(t.to_account_id, amount);
    }
  }
  const inHand = data.accounts.filter((a) => !a.archived).reduce((sum, a) => sum + (balances.get(a.id) ?? 0), 0);

  const activityDays = [...data.transactions.map((t) => t.day), ...data.checkins.filter((c) => c.no_spend).map((c) => c.day)];
  const firstDay = activityDays.length ? activityDays.reduce((a, b) => (a < b ? a : b)) : today;
  const windowStart = [firstDay, addDays(today, -(RUNWAY_WINDOW_DAYS - 1))].reduce((a, b) => (a > b ? a : b));
  const trackedDays = daysBetween(windowStart, today) + 1;
  const spent = data.transactions
    .filter((t) => t.kind === 'expense' && t.day >= windowStart && t.day <= today)
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const avgDailySpend = spent / trackedDays;
  const runwayDays =
    trackedDays < RUNWAY_MIN_DAYS ? null : avgDailySpend > 0 ? Math.max(0, Math.floor(inHand / avgDailySpend)) : Infinity;

  return { balances, inHand, runwayDays, avgDailySpend };
}

/** Money in minus money out on a day (expenses and income only). */
export function netOn(data: LifeData, day: Day): number {
  return data.transactions
    .filter((t) => t.day === day && (t.kind === 'expense' || t.kind === 'income'))
    .reduce((sum, t) => sum + (t.kind === 'expense' ? -1 : 1) * Number(t.amount), 0);
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrExact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "₹1,240". With `exact`, paise show only when there are some: "₹240", "₹240.50". */
export const formatInr = (amount: number, exact = false) => (exact && !Number.isInteger(amount) ? inrExact : inr).format(amount);

/** "−₹180", "+₹2,000", "₹0" */
export function formatSigned(amount: number): string {
  if (Math.round(amount) === 0) return formatInr(0);
  return `${amount < 0 ? '−' : '+'}${formatInr(Math.abs(amount))}`;
}

export const parseAmount = (raw: string) => {
  const value = Number(raw.replace(/[,₹\s]/g, ''));
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : NaN;
};
