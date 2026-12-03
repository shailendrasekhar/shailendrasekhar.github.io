import type { Tables } from '../database.types';

export type Season = Tables<'life_seasons'>;
export type Target = Tables<'life_targets'>;
export type WeekGoal = Tables<'life_week_goals'>;
export type Review = Tables<'life_week_reviews'>;
export type DayOff = Tables<'life_days_off'>;
export type Checkin = Tables<'daily_checkins'>;
export type Session = Tables<'deep_work_sessions'>;
export type FreeLog = Tables<'game_free_logs'>;
export type LifeNote = Tables<'life_notes'>;
export type Account = Tables<'money_accounts'>;
export type Transaction = Tables<'money_transactions'>;

export type TargetKind = 'wake_by' | 'meal_by' | 'exercise' | 'deep_work' | 'money_log';
export type Size = 's' | 'm' | 'l';
export type NoteKind = 'plan' | 'idea' | 'note';
export type TransactionKind = 'expense' | 'income' | 'transfer' | 'adjustment';

/** Everything the app shows, loaded in one go after sign-in. */
export interface LifeData {
  seasons: Season[];
  targets: Target[];
  weekGoals: WeekGoal[];
  reviews: Review[];
  daysOff: DayOff[];
  checkins: Checkin[];
  sessions: Session[];
  freeLogs: FreeLog[];
  notes: LifeNote[];
  accounts: Account[];
  transactions: Transaction[];
}
