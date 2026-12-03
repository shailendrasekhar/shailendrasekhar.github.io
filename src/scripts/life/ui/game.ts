import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { CheckinPatch, NewNote, NewTransaction, SeasonSetup } from '../db';
import type { Day } from '../days';
import type { Route } from '../hooks';
import type { Level, MoneySummary } from '../rules';
import type { Ctx, SeasonProgress, XpTotals } from '../season';
import type { LifeData, Session, Size } from '../types';

export type LogTab = 'did' | 'spent' | 'received' | 'note';

/** Sign-out and backup live in the page around the app; the HUD menu calls them. */
export interface AccountActions {
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  /** Downloads a backup and returns a status line. */
  backup: () => Promise<string>;
  lastBackup: () => string;
}

export interface ReviewInput {
  /** The review's key: the reviewed week's Monday. */
  week: Day;
  went_well: string | null;
  got_in_way: string | null;
  focus: string | null;
  finish: boolean;
  goals: { target_id: string; week_start: Day; goal: number | null; count: number }[];
}

/** Every write the app makes. Each one updates the screen once the database has accepted it. */
export interface Actions {
  setupSeason: (setup: SeasonSetup) => Promise<void>;
  saveCheckin: (day: Day, patch: CheckinPatch) => Promise<void>;
  startTimer: (branch: string) => Promise<void>;
  stopTimer: () => Promise<void>;
  setTimerBranch: (branch: string) => Promise<void>;
  addSession: (day: Day, branch: string, minutes: number) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  addFreeLog: (day: Day, branch: string, size: Size, title: string) => Promise<void>;
  deleteFreeLog: (id: string) => Promise<void>;
  addTransaction: (tx: NewTransaction) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  addAccount: (name: string, balance: number) => Promise<void>;
  matchBank: (accountId: string, actual: number) => Promise<void>;
  addNote: (note: NewNote, daysOff: boolean) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  setDayOff: (day: Day, off: boolean) => Promise<void>;
  updateSeasonGoal: (targetId: string, patch: { season_goal?: number | null; season_count?: number }) => Promise<void>;
  saveReview: (input: ReviewInput) => Promise<void>;
}

export interface Game {
  data: LifeData;
  ctx: Ctx;
  today: Day;
  progress: SeasonProgress;
  xp: XpTotals;
  money: MoneySummary;
  level: Level;
  running: Session | null;
  actions: Actions;
  account: AccountActions;
  go: (route: Route) => void;
  openLog: (tab?: LogTab) => void;
  openCloseDay: (day: Day) => void;
  notify: (text: string) => void;
}

export const GameContext = createContext<Game | null>(null);

export function useGame(): Game {
  const game = useContext(GameContext);
  if (!game) throw new Error('The game context is missing.');
  return game;
}

/** Runs a save from a form; the app has already shown the error, so the form just keeps its input. */
export async function attempt(work: () => Promise<void>): Promise<boolean> {
  try {
    await work();
    return true;
  } catch {
    return false;
  }
}
