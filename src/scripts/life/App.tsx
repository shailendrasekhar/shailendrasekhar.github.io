import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as api from './db';
import { eachDay, toDay, type Day } from './days';
import { useNow, useRoute, useShortcut, type Route } from './hooks';
import { moneySummary, overallLevel } from './rules';
import { buildCtx, seasonProgress, xpUpTo } from './season';
import type { LifeData } from './types';
import { BaseCamp } from './ui/BaseCamp';
import { CloseDay } from './ui/CloseDay';
import { GameContext, type AccountActions, type Actions, type Game, type LogTab } from './ui/game';
import { Home } from './ui/Home';
import { Hud, type Crumb } from './ui/Hud';
import { LogPanel } from './ui/LogPanel';
import { MoneyPage } from './ui/Money';
import { Review } from './ui/Review';
import { Setup } from './ui/Setup';

const message = (error: unknown) => (error instanceof Error ? error.message : 'Unknown error');

/** Replace the row with the same key, or add it. */
function upsertBy<T>(rows: T[], row: T, key: (r: T) => string): T[] {
  const k = key(row);
  return rows.some((r) => key(r) === k) ? rows.map((r) => (key(r) === k ? row : r)) : [...rows, row];
}

const CRUMBS: Record<Route, Crumb[]> = {
  home: [],
  'base-camp': [{ label: 'Base Camp' }],
  review: [{ label: 'Base Camp', route: 'base-camp' }, { label: 'Sunday review' }],
  money: [{ label: 'Money' }],
};

export function App({ db, userId, account }: { db: api.Db; userId: string; account: AccountActions }) {
  const [data, setData] = useState<LifeData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [log, setLog] = useState<LogTab | null>(null);
  const [closeDay, setCloseDay] = useState<Day | null>(null);
  const [route, go] = useRoute();
  const scroller = useRef<HTMLDivElement>(null);

  // The game day turns over at 04:00; the whole app follows it if the page stays open.
  const today = toDay(useNow(30_000));

  const load = useCallback(async () => {
    try {
      setData(await api.loadAll(db));
      setLoadError(null);
    } catch (error) {
      setLoadError(message(error));
    }
  }, [db]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [route]);

  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const ctx = useMemo(() => (data ? buildCtx(data) : null), [data]);
  const ready = !!ctx?.season;
  const progress = useMemo(() => (ctx?.season ? seasonProgress(ctx, today) : null), [ctx, today]);
  const xp = useMemo(() => (ctx?.season ? xpUpTo(ctx, today) : null), [ctx, today]);
  const money = useMemo(() => (data ? moneySummary(data, today) : null), [data, today]);

  const openLog = useCallback((tab: LogTab = 'did') => setLog(tab), []);
  useShortcut('l', useCallback(() => ready && setLog('did'), [ready]));

  const update = (change: (d: LifeData) => LifeData) => setData((d) => (d ? change(d) : d));
  const notify = (text: string) => setNotice({ text, error: false });

  /** Runs a save; on failure, shows why and rethrows so forms keep what was typed. */
  const run = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      setNotice({ text: `Couldn't save: ${message(error)}`, error: true });
      throw error;
    }
  };

  const running = data?.sessions.find((s) => s.ended_at == null) ?? null;

  const actions: Actions = {
    setupSeason: (setup) =>
      run(async () => {
        const r = await api.setupSeason(db, userId, setup);
        update((d) => ({
          ...d,
          seasons: [...d.seasons, r.season],
          targets: [...d.targets, ...r.targets],
          accounts: [...d.accounts, ...r.accounts],
          transactions: [...d.transactions, ...r.transactions],
        }));
        go('base-camp');
        notify('The warm-up has started. Log as you go today.');
      }),
    saveCheckin: (day, patch) =>
      run(async () => {
        const row = await api.saveCheckin(db, userId, day, patch);
        update((d) => ({ ...d, checkins: upsertBy(d.checkins, row, (c) => c.day) }));
      }),
    startTimer: (branch) =>
      run(async () => {
        const row = await api.startSession(db, userId, today, branch);
        update((d) => ({ ...d, sessions: [...d.sessions, row] }));
      }),
    stopTimer: () =>
      run(async () => {
        if (!running) return;
        const minutes = Math.round((Date.now() - new Date(running.started_at).getTime()) / 60_000);
        if (minutes < 1) {
          await api.deleteSession(db, running.id);
          update((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== running.id) }));
          notify("That was under a minute, so it wasn't saved.");
          return;
        }
        const row = await api.updateSession(db, running.id, { ended_at: new Date().toISOString(), minutes: Math.min(minutes, 960) });
        update((d) => ({ ...d, sessions: upsertBy(d.sessions, row, (s) => s.id) }));
        if (minutes > 960) notify('Capped at 16 hours. Was the timer left running? Fix it in Close the day.');
      }),
    setTimerBranch: (branch) =>
      run(async () => {
        if (!running) return;
        const row = await api.updateSession(db, running.id, { branch });
        update((d) => ({ ...d, sessions: upsertBy(d.sessions, row, (s) => s.id) }));
      }),
    addSession: (day, branch, minutes) =>
      run(async () => {
        const row = await api.addSession(db, userId, day, branch, minutes);
        update((d) => ({ ...d, sessions: [...d.sessions, row] }));
      }),
    deleteSession: (id) =>
      run(async () => {
        await api.deleteSession(db, id);
        update((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }));
      }),
    addFreeLog: (day, branch, size, title) =>
      run(async () => {
        const row = await api.addFreeLog(db, userId, day, branch, size, title);
        update((d) => ({ ...d, freeLogs: [...d.freeLogs, row] }));
      }),
    deleteFreeLog: (id) =>
      run(async () => {
        await api.deleteFreeLog(db, id);
        update((d) => ({ ...d, freeLogs: d.freeLogs.filter((l) => l.id !== id) }));
      }),
    addTransaction: (tx) =>
      run(async () => {
        const row = await api.addTransaction(db, userId, tx);
        update((d) => ({ ...d, transactions: [...d.transactions, row] }));
      }),
    deleteTransaction: (id) =>
      run(async () => {
        await api.deleteTransaction(db, id);
        update((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) }));
      }),
    addAccount: (name, balance) =>
      run(async () => {
        const created = await api.addAccount(db, userId, name, data?.accounts.length ?? 0);
        const opening = balance
          ? [await api.addTransaction(db, userId, { day: today, kind: 'adjustment', amount: balance, account_id: created.id, note: 'Opening balance' })]
          : [];
        update((d) => ({ ...d, accounts: [...d.accounts, created], transactions: [...d.transactions, ...opening] }));
      }),
    matchBank: (accountId, actual) =>
      run(async () => {
        const difference = Math.round((actual - (money?.balances.get(accountId) ?? 0)) * 100) / 100;
        if (difference === 0) {
          notify('Already matches your bank.');
          return;
        }
        const row = await api.addTransaction(db, userId, { day: today, kind: 'adjustment', amount: difference, account_id: accountId, note: 'Matched to bank' });
        update((d) => ({ ...d, transactions: [...d.transactions, row] }));
      }),
    addNote: (note, daysOff) =>
      run(async () => {
        const row = await api.addNote(db, userId, note);
        const off = daysOff && note.starts_on ? await api.addDaysOff(db, userId, eachDay(note.starts_on, note.ends_on ?? note.starts_on)) : [];
        update((d) => ({ ...d, notes: [...d.notes, row], daysOff: [...d.daysOff, ...off] }));
      }),
    deleteNote: (id) =>
      run(async () => {
        await api.deleteNote(db, id);
        update((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
      }),
    setDayOff: (day, off) =>
      run(async () => {
        if (off) {
          const rows = await api.addDaysOff(db, userId, [day]);
          update((d) => ({ ...d, daysOff: [...d.daysOff.filter((x) => x.day !== day), ...rows] }));
        } else {
          await api.removeDaysOff(db, [day]);
          update((d) => ({ ...d, daysOff: d.daysOff.filter((x) => x.day !== day) }));
        }
      }),
    updateSeasonGoal: (targetId, patch) =>
      run(async () => {
        const row = await api.updateTarget(db, targetId, patch);
        update((d) => ({ ...d, targets: upsertBy(d.targets, row, (t) => t.id) }));
      }),
    saveReview: (input) =>
      run(async () => {
        const existing = data?.reviews.find((r) => r.week_start === input.week);
        // Goals first, so a review only counts as finished once next week's goals are saved.
        const goals = await api.saveWeekGoals(db, input.goals.map((g) => ({ ...g, user_id: userId })));
        const row = await api.saveReview(db, {
          user_id: userId,
          week_start: input.week,
          went_well: input.went_well,
          got_in_way: input.got_in_way,
          focus: input.focus,
          finished_at: existing?.finished_at ?? (input.finish ? new Date().toISOString() : null),
        });
        update((d) => ({
          ...d,
          reviews: upsertBy(d.reviews, row, (r) => r.week_start),
          weekGoals: goals.reduce((rows, g) => upsertBy(rows, g, (x) => `${x.target_id}|${x.week_start}`), d.weekGoals),
        }));
      }),
  };

  const toast = notice && (
    <p class={`hud-toast${notice.error ? ' is-error' : ''}`} role={notice.error ? 'alert' : 'status'}>
      {notice.text}
      <button type="button" class="hud-link" onClick={() => setNotice(null)}>Dismiss</button>
    </p>
  );

  if (loadError) {
    return (
      <div class="hud" ref={scroller}>
        <main class="hud-main is-narrow">
          <div class="hud-banner is-bad" role="alert">
            <span>Couldn't load your game: {loadError}</span>
            <button type="button" class="hud-btn is-outline is-small" onClick={() => void load()}>Try again</button>
          </div>
        </main>
      </div>
    );
  }
  if (!data || !ctx || !money) {
    return (
      <div class="hud" ref={scroller}>
        <main class="hud-main is-narrow"><p class="hud-muted" role="status">Loading your game…</p></main>
      </div>
    );
  }
  if (!ctx.season || !progress || !xp) {
    return (
      <div class="hud" ref={scroller}>
        {toast}
        <Setup today={today} onStart={actions.setupSeason} />
      </div>
    );
  }

  const game: Game = {
    data, ctx, today, progress, xp, money, running, actions, account, go, openLog, notify,
    level: overallLevel(xp.total),
    openCloseDay: setCloseDay,
  };

  return (
    <GameContext.Provider value={game}>
      <div class="hud" ref={scroller}>
        <Hud crumbs={CRUMBS[route]} />
        {toast}
        {route === 'home' && <Home />}
        {route === 'base-camp' && <BaseCamp />}
        {route === 'review' && <Review key={today} />}
        {route === 'money' && <MoneyPage />}
        {closeDay && <CloseDay key={closeDay} day={closeDay} onClose={() => setCloseDay(null)} />}
        {log && <LogPanel initialTab={log} onClose={() => setLog(null)} />}
      </div>
    </GameContext.Provider>
  );
}
