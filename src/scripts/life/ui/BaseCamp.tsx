import { useState } from 'preact/hooks';
import {
  addDays, clockTime, dayMinutesToTime, formatDay, formatElapsed, formatMinutes, formatRange, greeting, momentDayMinutes, mondayOf,
  weekday, weekdayName, type Day,
} from '../days';
import { useNow } from '../hooks';
import { BRANCHES, XP, branchName, formatSigned, netOn, parseMinutes } from '../rules';
import {
  KIND_INFO, dayValue, focusFor, goalFor, goalOn, goalText, isDaily, kindOf, leftText, loggedSummary, metOn, reviewKey, reviewWeeks,
  seasonGoalText, stabilityBars, streak, targetTitle, warmupCells, weekStatus, type WeekState,
} from '../season';
import type { Size, Target } from '../types';
import { DaySquares, Icon, Kbd, SectionHead, Stability, branchIcon } from './bits';
import { attempt, useGame } from './game';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
const STATE_TONE: Record<WeekState, string> = { met: 'is-good', on_track: 'is-good', at_risk: 'is-risk', out_of_reach: 'is-bad', no_goal: 'is-muted' };

/** Minutes of the running timer that count towards a target today. */
function useLiveMinutes(target: Target | undefined, tickMs: number): number {
  const { running, today } = useGame();
  const now = useNow(running ? tickMs : 3_600_000);
  if (!running || !target || running.branch !== target.branch || running.day !== today) return 0;
  return Math.max(0, (now.getTime() - new Date(running.started_at).getTime()) / 60_000);
}

function diffText(goal: number, value: number): string {
  const d = goal - value;
  if (d === 0) return 'right on time';
  return d > 0 ? `${formatMinutes(d)} early` : `${formatMinutes(-d)} late`;
}

function TimeEdit({ value, onSave, onCancel, label }: { value: string; onSave: (time: string) => Promise<void>; onCancel: () => void; label: string }) {
  const [time, setTime] = useState(value);
  return (
    <form class="hud-inline" onSubmit={(e) => { e.preventDefault(); if (time) void attempt(() => onSave(time)).then((ok) => ok && onCancel()); }}>
      <input type="time" class="hud-input is-small" aria-label={label} value={time} required autoFocus onInput={(e) => setTime(e.currentTarget.value)} />
      <button type="submit" class="hud-btn is-small">Save</button>
      <button type="button" class="hud-link" onClick={onCancel}>Cancel</button>
    </form>
  );
}

// ---------- Today's cards ----------

function TimeCard({ target, title, action }: { target: Target; title: string; action: string }) {
  const { ctx, today, actions } = useGame();
  const now = useNow(30_000);
  const [editing, setEditing] = useState(false);
  const goal = goalOn(ctx, target, today);
  const value = dayValue(ctx, target, today) as number | null;
  const met = metOn(ctx, target, today, goal);
  const field = kindOf(target) === 'wake_by' ? 'wake_time' : 'last_meal_time';
  const save = (time: string | null) => actions.saveCheckin(today, { [field]: time });
  const nowMinutes = momentDayMinutes(now);

  let big: string;
  let note: string;
  if (value != null) {
    big = dayMinutesToTime(value);
    note = goal?.goal != null ? `Target ${dayMinutesToTime(goal.goal)} · ${diffText(goal.goal, value)}` : 'Warm-up: logging is what counts';
  } else if (goal?.goal != null) {
    big = `by ${dayMinutesToTime(goal.goal)}`;
    const d = goal.goal - nowMinutes;
    note = d >= 0 ? `${formatMinutes(d)} left` : `${formatMinutes(-d)} past the target`;
  } else {
    big = '—';
    note = 'Warm-up: just log the time';
  }

  return (
    <article class={`hud-task${met ? ' is-done' : value != null ? ' is-late' : ''}`} aria-label={`${title}, ${value != null ? (met ? 'done' : 'late') : 'not yet'}`}>
      <div class="hud-task-head">
        <h3>{title}</h3>
        <span class={`hud-xp${met ? ' is-earned' : ''}`}>+{XP.targetDay} XP</span>
      </div>
      <div class={`hud-task-value${value == null ? ' is-pending' : ''}`}>
        {met && <Icon name="check" size={26} stroke={2.6} />}
        <span>{big}</span>
      </div>
      <p class="hud-task-note">{note}</p>
      <div class="hud-task-foot">
        {editing ? (
          <TimeEdit value={value != null ? dayMinutesToTime(value) : clockTime(new Date())} label={`${title} time`} onSave={save} onCancel={() => setEditing(false)} />
        ) : value != null ? (
          <button type="button" class="hud-link" onClick={() => setEditing(true)}>Change time</button>
        ) : (
          <>
            <button type="button" class="hud-btn is-outline is-wide" onClick={() => void attempt(() => save(clockTime(new Date())))}>{action}</button>
            <button type="button" class="hud-link" onClick={() => setEditing(true)}>Enter a time</button>
          </>
        )}
      </div>
    </article>
  );
}

function DeepWorkCard({ target }: { target: Target }) {
  const { ctx, today, running, actions } = useGame();
  const now = useNow(1000);
  const [branch, setBranch] = useState(target.branch);
  const [adding, setAdding] = useState(false);
  const [length, setLength] = useState('');
  const [addBranch, setAddBranch] = useState(target.branch);
  const [busy, setBusy] = useState(false);

  const elapsed = running ? now.getTime() - new Date(running.started_at).getTime() : 0;
  const live = running && running.branch === target.branch && running.day === today ? elapsed / 60_000 : 0;
  const hours = (dayValue(ctx, target, today, live) as number | null) ?? 0;
  const goal = goalOn(ctx, target, today);
  const share = goal?.goal ? Math.min(hours / goal.goal, 1) : null;
  const met = metOn(ctx, target, today, goal);
  const name = branchName(target.branch);

  const toggle = async () => {
    setBusy(true);
    await attempt(() => (running ? actions.stopTimer() : actions.startTimer(branch)));
    setBusy(false);
  };
  const addPast = async (event: Event) => {
    event.preventDefault();
    const minutes = parseMinutes(length) ?? Number(length);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 960) return;
    if (await attempt(() => actions.addSession(today, addBranch, Math.round(minutes)))) {
      setLength('');
      setAdding(false);
    }
  };

  return (
    <article class={`hud-task is-wide${running ? ' is-running' : met ? ' is-done' : ''}`} aria-label={`Deep work${running ? ', timer running' : ''}`}>
      <div class="hud-task-head">
        <h3>Deep work</h3>
        <label class="hud-select-wrap">
          <span class="hud-sr">Branch</span>
          <select
            class="hud-select" value={running ? running.branch : branch}
            onChange={(e) => {
              const next = e.currentTarget.value;
              if (running) void attempt(() => actions.setTimerBranch(next));
              else setBranch(next);
            }}
          >
            {BRANCHES.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
          </select>
        </label>
      </div>
      <div class="hud-task-value">
        {!running && met && <Icon name="check" size={26} stroke={2.6} />}
        <span>{running ? formatElapsed(elapsed) : formatMinutes(hours * 60)}</span>
      </div>
      <div class="hud-task-progress">
        {share != null && <div class="hud-meter is-thin" aria-hidden="true"><span style={{ width: `${share * 100}%` }} /></div>}
        <span class="hud-task-note">
          {name} today {formatMinutes(hours * 60)}{goal?.goal ? ` of ${formatMinutes(goal.goal * 60)}` : ''}
          {running && running.branch !== target.branch ? ` · timing ${branchName(running.branch)}` : ''}
        </span>
      </div>
      <div class="hud-task-foot">
        {adding ? (
          <form class="hud-inline" onSubmit={(e) => void addPast(e)}>
            <input class="hud-input is-small" aria-label="How long" placeholder="1 h 30" required value={length} autoFocus onInput={(e) => setLength(e.currentTarget.value)} />
            <select class="hud-select" aria-label="Branch" value={addBranch} onChange={(e) => setAddBranch(e.currentTarget.value)}>
              {BRANCHES.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
            </select>
            <button type="submit" class="hud-btn is-small">Add</button>
            <button type="button" class="hud-link" onClick={() => setAdding(false)}>Cancel</button>
          </form>
        ) : (
          <>
            <button type="button" class={`hud-btn${running ? ' is-primary' : ' is-outline'}`} disabled={busy} onClick={() => void toggle()}>
              {running ? 'Stop' : 'Start'}
            </button>
            <button type="button" class="hud-link" onClick={() => setAdding(true)}>Add a past session</button>
          </>
        )}
      </div>
    </article>
  );
}

function ExerciseCard({ target }: { target: Target }) {
  const { ctx, today, progress, actions } = useGame();
  const sessionsToday = Number(dayValue(ctx, target, today) ?? 0);
  const warmup = progress.week.number === 0;
  const from = warmup ? ctx.season!.starts_on : mondayOf(today);
  let total = 0;
  let last: Day | null = null;
  for (let d = from; d <= today; d = addDays(d, 1)) {
    const n = Number(dayValue(ctx, target, d) ?? 0);
    total += n;
    if (n) last = d;
  }
  const s = warmup ? null : weekStatus(ctx, target, mondayOf(today), today);
  const set = (n: number) => attempt(() => actions.saveCheckin(today, { exercise_sessions: Math.max(0, Math.min(5, n)) }));

  return (
    <article class={`hud-task${s?.state === 'met' ? ' is-done' : ''}`} aria-label={`Exercise, ${total} this week`}>
      <div class="hud-task-head">
        <h3>Exercise</h3>
        <span class={`hud-xp${sessionsToday ? ' is-earned' : ''}`}>+{XP.exerciseSession} XP</span>
      </div>
      <div class="hud-task-value">
        {s?.state === 'met' && <Icon name="check" size={26} stroke={2.6} />}
        <span>{s ? `${s.hits} / ${s.needed}` : total}</span>
      </div>
      <p class="hud-task-note">
        {warmup ? 'Warm-up sessions' : 'This week'} · {last ? `last session ${last === today ? 'today' : weekdayName(last)}` : 'none yet'}
      </p>
      <div class="hud-task-foot">
        <button type="button" class="hud-btn is-outline is-wide is-quiet" onClick={() => void set(sessionsToday + 1)}>Session done</button>
        {sessionsToday > 0 && <button type="button" class="hud-link" onClick={() => void set(sessionsToday - 1)}>Undo</button>}
      </div>
    </article>
  );
}

function MoneyCard() {
  const { ctx, data, today, actions, openLog } = useGame();
  const entries = data.transactions.filter((t) => t.day === today && t.kind !== 'adjustment');
  const noSpend = ctx.checkinByDay.get(today)?.no_spend ?? false;
  const logged = ctx.moneyDays.has(today);
  const net = netOn(data, today);

  return (
    <article class={`hud-task${logged ? ' is-done' : ''}`} aria-label={`Money, ${logged ? 'logged' : 'not logged yet'}`}>
      <div class="hud-task-head">
        <h3>Money</h3>
        <span class={`hud-xp${logged ? ' is-earned' : ''}`}>+{XP.targetDay} XP</span>
      </div>
      <div class={`hud-task-value${logged ? '' : ' is-pending'}`}>
        {logged && <Icon name="check" size={26} stroke={2.6} />}
        <span>{logged ? (entries.length ? 'Logged' : 'No spend') : 'Not yet'}</span>
      </div>
      <p class="hud-task-note">
        {entries.length ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} · ${formatSigned(net)} today` : noSpend ? 'Nothing spent today' : 'Log what you spent, or mark a no-spend day'}
      </p>
      <div class="hud-task-foot">
        <button type="button" class={`hud-btn${logged ? ' is-ghost' : ' is-outline'}`} onClick={() => openLog('spent')}>
          {entries.length ? 'Log another' : 'Log spending'} <Kbd>L</Kbd>
        </button>
        {!entries.length && (
          <button type="button" class="hud-link" onClick={() => void attempt(() => actions.saveCheckin(today, { no_spend: !noSpend }))}>
            {noSpend ? 'Undo no-spend' : 'No spending today'}
          </button>
        )}
      </div>
    </article>
  );
}

function AlsoToday() {
  const { ctx, data, today, openLog } = useGame();
  const targetBranches = new Set(ctx.targets.filter((t) => kindOf(t) === 'deep_work').map((t) => t.branch));
  const logs = data.freeLogs.filter((l) => l.day === today);
  const sessions = BRANCHES
    .filter((b) => !targetBranches.has(b.key))
    .map((b) => ({ branch: b.key, minutes: ctx.minutes.get(`${today}|${b.key}`) ?? 0 }))
    .filter((s) => s.minutes > 0);

  return (
    <div class="hud-also">
      <span class="hud-eyebrow">Also today</span>
      {logs.length === 0 && sessions.length === 0 && <span class="hud-muted">Guitar, a book, startup work: anything else you do earns XP too.</span>}
      {sessions.map((s) => (
        <span class="hud-chip" key={`s${s.branch}`}>
          <Icon name={branchIcon(s.branch)} size={15} />
          {branchName(s.branch)} deep work, {formatMinutes(s.minutes)}
          <span class="hud-chip-xp">+{Math.round((Math.min(s.minutes, XP.deepWorkHoursCap * 60) / 60) * XP.deepWorkPerHour)}</span>
        </span>
      ))}
      {logs.map((l) => (
        <span class="hud-chip" key={l.id}>
          <Icon name={branchIcon(l.branch)} size={15} />
          {l.title}
          <span class="hud-chip-branch">{branchName(l.branch)}</span>
          <span class="hud-chip-xp">+{XP.freeLog[l.size as Size]}</span>
        </span>
      ))}
      <button type="button" class="hud-btn is-ghost is-push" onClick={() => openLog('did')}>
        + Log something <span class="hud-muted">(L)</span>
      </button>
    </div>
  );
}

// ---------- The page ----------

function Banners() {
  const { ctx, today, progress, go, openCloseDay } = useGame();
  const season = ctx.season!;
  const yesterday = addDays(today, -1);
  const yesterdayOpen = yesterday >= season.starts_on && !ctx.checkinByDay.get(yesterday)?.closed_at;
  const weeks = reviewWeeks(ctx, today);
  const reviewDone = !!ctx.reviews.get(reviewKey(weeks.reviewed))?.finished_at;
  // Due on Sunday, and until Wednesday when a missed review would set this week's goals.
  const reviewDue = !reviewDone && (weekday(today) === 6 || (today >= season.first_week_on && weeks.next === mondayOf(today)));
  const focus = focusFor(ctx, progress.week.start);

  return (
    <>
      {reviewDue && (
        <div class="hud-banner is-lime">
          <span>
            {weekday(today) === 6
              ? weeks.reviewedIsWarmup ? 'Warm-up done. Review it and set your first week goals.' : "It's Sunday. Review the week and set next week's goals."
              : weeks.reviewedIsWarmup ? 'Your first week goals are waiting to be set.' : "Last week's review is waiting. It sets this week's goals."}
          </span>
          <button type="button" class="hud-btn is-primary is-small" onClick={() => go('review')}>Start the review</button>
        </div>
      )}
      {yesterdayOpen && (
        <div class="hud-banner">
          <span>{formatDay(yesterday)} isn't closed yet. Fill any gaps and see what it earned.</span>
          <button type="button" class="hud-btn is-outline is-small" onClick={() => openCloseDay(yesterday)}>Close {weekdayName(yesterday)}</button>
        </div>
      )}
      {progress.week.number === 0 && (
        <div class="hud-banner is-quiet">
          <span>
            <strong>Warm-up.</strong>{' '}
            {reviewDone
              ? `Your week 1 goals are set and start on ${formatDay(season.first_week_on)}. Keep logging until then.`
              : `Just log, no targets yet. On ${formatDay(addDays(season.first_week_on, -1))}, the review sets your first week goals from these days.`}
          </span>
        </div>
      )}
      {focus && (
        <div class="hud-banner is-quiet">
          <span><strong>This week's focus:</strong> {focus}</span>
        </div>
      )}
    </>
  );
}

function todayStatus(target: Target, game: ReturnType<typeof useGame>, live: number): { text: string; tone: string } {
  const { ctx, today, progress } = game;
  const goal = goalOn(ctx, target, today);
  const met = metOn(ctx, target, today, goal, live);
  const value = dayValue(ctx, target, today, live);
  switch (kindOf(target)) {
    case 'wake_by':
    case 'meal_by':
      return typeof value === 'number'
        ? { text: dayMinutesToTime(value), tone: met ? 'is-met' : 'is-bad' }
        : { text: kindOf(target) === 'meal_by' ? 'Tonight' : 'Not yet', tone: 'is-pending' };
    case 'deep_work':
      return { text: formatMinutes((typeof value === 'number' ? value : 0) * 60), tone: met ? 'is-met' : 'is-pending' };
    case 'exercise': {
      if (progress.week.number === 0) return { text: `${Number(value ?? 0)} today`, tone: value ? 'is-met' : 'is-pending' };
      const s = weekStatus(ctx, target, mondayOf(today), today);
      return { text: `${s.hits} of ${s.needed}`, tone: s.state === 'met' ? 'is-met' : 'is-progress' };
    }
    case 'money_log':
      return { text: met ? 'Logged' : 'Not yet', tone: met ? 'is-met' : 'is-pending' };
  }
}

function ThisWeek() {
  const game = useGame();
  const { ctx, today, progress } = game;
  const season = ctx.season!;
  const deep = ctx.targets.find((t) => kindOf(t) === 'deep_work');
  const live = useLiveMinutes(deep, 30_000);
  const warmup = progress.week.number === 0;
  const range = warmup ? formatRange(season.starts_on, addDays(season.first_week_on, -1)) : formatRange(progress.week.start, progress.week.end);
  const bars = warmup ? [] : stabilityBars(ctx, progress.week.start, today, live);
  const liveFor = (t: Target) => (t === deep ? live : 0);

  return (
    <section aria-labelledby="week-h" class="hud-section">
      <SectionHead
        id="week-h"
        title={warmup ? `Warm-up · ${range}` : `This week · ${range}`}
        aside={warmup ? 'Just log. Your first goals come from these days.' : progress.phase === 'climb' ? `Fill all four bars by Sunday to reach waypoint ${progress.waypoints + 1}` : 'Fill all four bars by Sunday'}
      />
      <div class="hud-card hud-week">
        {bars.length > 0 && <Stability bars={bars} />}
        <ul class="hud-rows">
          {ctx.targets.map((t) => {
            const goal = warmup ? null : goalFor(ctx, t, progress.week.start);
            const cells = warmup ? warmupCells(ctx, t, today, liveFor(t)) : weekStatus(ctx, t, progress.week.start, today, liveFor(t)).cells;
            const status = todayStatus(t, game, liveFor(t));
            const run = streak(ctx, t, today);
            return (
              <li class="hud-row" key={t.id}>
                <div class="hud-row-name">
                  <span class="hud-row-icon"><Icon name={branchIcon(t.branch)} size={18} stroke={1.8} /></span>
                  <div>
                    <span class="hud-row-title">{targetTitle(t, goal)}</span>
                    <span class="hud-row-area">{KIND_INFO[kindOf(t)].area}</span>
                  </div>
                </div>
                <DaySquares cells={cells} />
                <span class={`hud-row-status ${status.tone}`}>{status.text}</span>
                <span class="hud-row-streak">
                  {run >= 2 && <><Icon name="flame" size={14} stroke={2} /> {run} days</>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Goals() {
  const { ctx, today, progress, go } = useGame();
  const deep = ctx.targets.find((t) => kindOf(t) === 'deep_work');
  const live = useLiveMinutes(deep, 30_000);
  const season = ctx.season!;
  const warmup = progress.week.number === 0;
  const from = warmup ? season.starts_on : progress.week.start;
  const to = warmup ? addDays(season.first_week_on, -1) : progress.week.end;

  return (
    <section aria-labelledby="goals-h" class="hud-section">
      <SectionHead
        id="goals-h"
        title="Goals · this week and the season"
        aside={<>Week goals are set in the Sunday review · <button type="button" class="hud-link" onClick={() => go('review')}>Open the review</button></>}
      />
      <div class="hud-card hud-table" role="table" aria-label="Goals this week and for the season">
        <div class="hud-table-row is-head" role="row">
          <span role="columnheader">Target</span>
          <span role="columnheader">{warmup ? 'Logged in the warm-up' : 'Logged this week'}</span>
          <span role="columnheader">{warmup ? 'Week 1 goal' : `Week ${progress.week.number} goal`}</span>
          <span role="columnheader">Season goal</span>
          <span role="columnheader">Left this week</span>
        </div>
        {ctx.targets.map((t) => {
          const l = t === deep ? live : 0;
          const s = warmup ? null : weekStatus(ctx, t, progress.week.start, today, l);
          const tone = s ? STATE_TONE[s.state] : 'is-muted';
          const logged = loggedSummary(ctx, t, from, to, today, l);
          // In the warm-up, an early review may already have set week 1's goals.
          const firstGoal = warmup ? goalFor(ctx, t, season.first_week_on) : null;
          return (
            <div class="hud-table-row" role="row" key={t.id}>
              <span role="cell" class="hud-cell-name">
                <span class="hud-row-title">{KIND_INFO[kindOf(t)].name}</span>
                <span class="hud-row-area">{KIND_INFO[kindOf(t)].area}</span>
              </span>
              <span role="cell" class="hud-cell-logged">
                <span class={`hud-cell-big ${warmup ? '' : tone}`}>{logged.value}</span>
                <span class="hud-cell-note">{logged.note}</span>
              </span>
              <span role="cell" class="hud-cell-mid">
                {!warmup ? goalText(t, s?.goal ?? null) : firstGoal ? goalText(t, firstGoal) : `Set on ${formatDay(addDays(season.first_week_on, -1))}`}
              </span>
              <span role="cell" class="hud-cell-mid is-season">{seasonGoalText(t)}</span>
              <span role="cell" class={`hud-cell-left ${tone}`}>{warmup ? 'Just log it' : leftText(t, s!)}</span>
            </div>
          );
        })}
        {!warmup && (
          <p class="hud-table-legend">
            <span><i class="hud-dot is-good" />On track for the week goal</span>
            <span><i class="hud-dot is-risk" />At risk: needs most of the days left</span>
            <span><i class="hud-dot is-bad" />Out of reach this week</span>
          </p>
        )}
      </div>
    </section>
  );
}

export function BaseCamp() {
  const { ctx, today, openCloseDay } = useGame();
  const now = useNow(60_000);
  const deep = ctx.targets.find((t) => kindOf(t) === 'deep_work');
  const live = useLiveMinutes(deep, 30_000);
  const daily = ctx.targets.filter(isDaily);
  const done = daily.filter((t) => metOn(ctx, t, today, goalOn(ctx, t, today), t === deep ? live : 0)).length;
  const left = daily.length - done;
  const evening = now.getHours() >= 17 || now.getHours() < 4;
  const closed = !!ctx.checkinByDay.get(today)?.closed_at;
  const byKind = (kind: string) => ctx.targets.find((t) => t.kind === kind);
  const wake = byKind('wake_by');
  const meal = byKind('meal_by');
  const exercise = byKind('exercise');

  return (
    <main class="hud-main">
      <Banners />
      <section aria-labelledby="today-h" class="hud-section">
        <div class="hud-today-head">
          <div>
            <p class="hud-eyebrow is-lime">Base Camp · Today</p>
            <h1 id="today-h" class="hud-h1">
              {greeting(now)}. {left === 0 ? 'All done for today.' : `${WORDS[left] ?? left} left${evening ? ' tonight' : ' today'}.`}
            </h1>
          </div>
          <div class="hud-today-side">
            <span class="hud-big">{done} / {daily.length} <span class="hud-big-unit">DONE</span></span>
            <button type="button" class={`hud-btn is-lg${closed ? ' is-outline' : ' is-primary'}`} onClick={() => openCloseDay(today)}>
              {closed ? 'Day closed · review' : 'Close the day'}
            </button>
          </div>
        </div>

        <div class="hud-tasks">
          {wake && <TimeCard target={wake} title="Wake" action="I'm up" />}
          {deep && <DeepWorkCard target={deep} />}
          {meal && <TimeCard target={meal} title="Last meal" action="Done eating" />}
          {exercise && <ExerciseCard target={exercise} />}
          {byKind('money_log') && <MoneyCard />}
        </div>

        <AlsoToday />
      </section>

      <ThisWeek />
      <Goals />
    </main>
  );
}
