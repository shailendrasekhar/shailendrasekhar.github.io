import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { Database, TablesInsert, TablesUpdate } from '../database.types';
import type { Day } from './days';
import type {
  Account, Checkin, DayOff, FreeLog, LifeData, LifeNote, Review, Season, Session, Size, Target, Transaction, WeekGoal,
} from './types';

export type Db = SupabaseClient<Database>;

const PAGE_SIZE = 1000;

function fail(error: PostgrestError): never {
  throw new Error(error.message);
}

/** Every row a paged query returns. Pages until one comes back empty, since the API may cap page size. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) fail(error);
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

export async function loadAll(db: Db): Promise<LifeData> {
  const [seasons, targets, weekGoals, reviews, daysOff, checkins, sessions, freeLogs, notes, accounts, transactions] = await Promise.all([
    all((a, b) => db.from('life_seasons').select('*').order('number').range(a, b)),
    all((a, b) => db.from('life_targets').select('*').order('sort').order('id').range(a, b)),
    all((a, b) => db.from('life_week_goals').select('*').order('target_id').order('week_start').range(a, b)),
    all((a, b) => db.from('life_week_reviews').select('*').order('week_start').range(a, b)),
    all((a, b) => db.from('life_days_off').select('*').order('day').range(a, b)),
    all((a, b) => db.from('daily_checkins').select('*').order('day').range(a, b)),
    all((a, b) => db.from('deep_work_sessions').select('*').order('started_at').order('id').range(a, b)),
    all((a, b) => db.from('game_free_logs').select('*').order('created_at').order('id').range(a, b)),
    all((a, b) => db.from('life_notes').select('*').order('created_at').order('id').range(a, b)),
    all((a, b) => db.from('money_accounts').select('*').order('sort').order('created_at').range(a, b)),
    all((a, b) => db.from('money_transactions').select('*').order('day').order('created_at').order('id').range(a, b)),
  ]);
  return { seasons, targets, weekGoals, reviews, daysOff, checkins, sessions, freeLogs, notes, accounts, transactions };
}

// ---------- Season setup ----------

export interface SeasonSetup {
  name: string;
  startsOn: Day;
  firstWeekOn: Day;
  targets: Omit<TablesInsert<'life_targets'>, 'user_id' | 'season_id'>[];
  accounts: { name: string; balance: number }[];
}

export async function setupSeason(db: Db, userId: string, setup: SeasonSetup) {
  const { data: season, error } = await db
    .from('life_seasons')
    .insert({ user_id: userId, number: 1, name: setup.name, starts_on: setup.startsOn, first_week_on: setup.firstWeekOn })
    .select()
    .single();
  if (error) fail(error);

  const { data: targets, error: targetError } = await db
    .from('life_targets')
    .insert(setup.targets.map((t) => ({ ...t, user_id: userId, season_id: season.id })))
    .select();
  if (targetError) {
    // A season without targets would be stuck; remove it so setup can run again.
    await db.from('life_seasons').delete().eq('id', season.id);
    fail(targetError);
  }

  const accounts: Account[] = [];
  const transactions: Transaction[] = [];
  for (const [i, a] of setup.accounts.entries()) {
    const account = await addAccount(db, userId, a.name, i);
    accounts.push(account);
    if (a.balance) {
      transactions.push(await addTransaction(db, userId, {
        day: setup.startsOn, kind: 'adjustment', amount: a.balance, account_id: account.id, note: 'Opening balance',
      }));
    }
  }
  return { season: season as Season, targets: targets as Target[], accounts, transactions };
}

export async function updateTarget(db: Db, id: string, patch: Pick<TablesUpdate<'life_targets'>, 'season_goal' | 'season_count'>): Promise<Target> {
  const { data, error } = await db.from('life_targets').update(patch).eq('id', id).select().single();
  if (error) fail(error);
  return data;
}

export async function saveWeekGoals(db: Db, rows: TablesInsert<'life_week_goals'>[]): Promise<WeekGoal[]> {
  if (!rows.length) return [];
  const stamped = rows.map((r) => ({ ...r, updated_at: new Date().toISOString() }));
  const { data, error } = await db.from('life_week_goals').upsert(stamped, { onConflict: 'target_id,week_start' }).select();
  if (error) fail(error);
  return data;
}

export async function saveReview(db: Db, row: TablesInsert<'life_week_reviews'>): Promise<Review> {
  const { data, error } = await db
    .from('life_week_reviews')
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'user_id,week_start' })
    .select()
    .single();
  if (error) fail(error);
  return data;
}

export async function addDaysOff(db: Db, userId: string, days: Day[]): Promise<DayOff[]> {
  if (!days.length) return [];
  const { data, error } = await db
    .from('life_days_off')
    .upsert(days.map((day) => ({ user_id: userId, day })), { onConflict: 'user_id,day', ignoreDuplicates: true })
    .select();
  if (error) fail(error);
  return data;
}

export async function removeDaysOff(db: Db, days: Day[]): Promise<void> {
  if (!days.length) return;
  const { error } = await db.from('life_days_off').delete().in('day', days);
  if (error) fail(error);
}

// ---------- The day ----------

export type CheckinPatch = Omit<TablesUpdate<'daily_checkins'>, 'user_id' | 'day' | 'updated_at'>;

export async function saveCheckin(db: Db, userId: string, day: Day, patch: CheckinPatch): Promise<Checkin> {
  const { data, error } = await db
    .from('daily_checkins')
    .upsert({ ...patch, user_id: userId, day, updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' })
    .select()
    .single();
  if (error) fail(error);
  return data;
}

export async function startSession(db: Db, userId: string, day: Day, branch: string): Promise<Session> {
  const { data, error } = await db.from('deep_work_sessions').insert({ user_id: userId, day, branch }).select().single();
  if (error) fail(error);
  return data;
}

export async function updateSession(db: Db, id: string, patch: Pick<TablesUpdate<'deep_work_sessions'>, 'branch' | 'ended_at' | 'minutes'>): Promise<Session> {
  const { data, error } = await db.from('deep_work_sessions').update(patch).eq('id', id).select().single();
  if (error) fail(error);
  return data;
}

/** A session added afterwards: it has a length but no real start time. */
export async function addSession(db: Db, userId: string, day: Day, branch: string, minutes: number): Promise<Session> {
  const now = new Date().toISOString();
  const { data, error } = await db
    .from('deep_work_sessions')
    .insert({ user_id: userId, day, branch, started_at: now, ended_at: now, minutes })
    .select()
    .single();
  if (error) fail(error);
  return data;
}

export async function deleteSession(db: Db, id: string): Promise<void> {
  const { error } = await db.from('deep_work_sessions').delete().eq('id', id);
  if (error) fail(error);
}

export async function addFreeLog(db: Db, userId: string, day: Day, branch: string, size: Size, title: string): Promise<FreeLog> {
  const { data, error } = await db.from('game_free_logs').insert({ user_id: userId, day, branch, size, title }).select().single();
  if (error) fail(error);
  return data;
}

export async function deleteFreeLog(db: Db, id: string): Promise<void> {
  const { error } = await db.from('game_free_logs').delete().eq('id', id);
  if (error) fail(error);
}

export type NewNote = Pick<TablesInsert<'life_notes'>, 'kind' | 'title' | 'starts_on' | 'ends_on'>;

export async function addNote(db: Db, userId: string, note: NewNote): Promise<LifeNote> {
  const { data, error } = await db.from('life_notes').insert({ ...note, user_id: userId }).select().single();
  if (error) fail(error);
  return data;
}

export async function deleteNote(db: Db, id: string): Promise<void> {
  const { error } = await db.from('life_notes').delete().eq('id', id);
  if (error) fail(error);
}

// ---------- Money ----------

export async function addAccount(db: Db, userId: string, name: string, sort: number): Promise<Account> {
  const { data, error } = await db.from('money_accounts').insert({ user_id: userId, name, sort }).select().single();
  if (error) fail(error);
  return data;
}

export type NewTransaction = Omit<TablesInsert<'money_transactions'>, 'id' | 'user_id' | 'created_at'>;

export async function addTransaction(db: Db, userId: string, tx: NewTransaction): Promise<Transaction> {
  const { data, error } = await db.from('money_transactions').insert({ ...tx, user_id: userId }).select().single();
  if (error) fail(error);
  return data;
}

export async function deleteTransaction(db: Db, id: string): Promise<void> {
  const { error } = await db.from('money_transactions').delete().eq('id', id);
  if (error) fail(error);
}
