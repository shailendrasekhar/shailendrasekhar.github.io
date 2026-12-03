import { useState } from 'preact/hooks';
import { addDays, clockTime, dayMinutesToTime, formatDay, formatMinutes, mondayOf, type Day } from '../days';
import { BRANCHES, branchName, formatSigned, levelTitle, netOn, parseMinutes } from '../rules';
import {
  KIND_INFO, bestStreak, dayXp, goalOn, inWarmup, isDaily, kindOf, stabilityBars, streak, weekOf,
} from '../season';
import { Icon, Stability } from './bits';
import { Dialog } from './Dialog';
import { attempt, useGame } from './game';

const ENERGY = [
  { value: 1, label: 'Drained' },
  { value: 2, label: 'Low' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Great' },
];

/** 'HH:MM:SS' from the database → 'HH:MM' for a time input. */
const short = (time: string | null | undefined) => (time ? time.slice(0, 5) : '');
const minutesAgo = (minutes: number) => clockTime(new Date(Date.now() - minutes * 60_000));

function Sessions({ day }: { day: Day }) {
  const { data, running, actions } = useGame();
  const [adding, setAdding] = useState(false);
  const [length, setLength] = useState('');
  const [branch, setBranch] = useState('research');
  const sessions = data.sessions.filter((s) => s.day === day && s.minutes != null);

  const add = async (event: Event) => {
    event.preventDefault();
    const minutes = parseMinutes(length) ?? Number(length);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 960) return;
    if (await attempt(() => actions.addSession(day, branch, Math.round(minutes)))) {
      setLength('');
      setAdding(false);
    }
  };

  return (
    <div class="hud-close-field">
      <span class="hud-close-label">Deep work</span>
      <div class="hud-close-value">
        {sessions.length === 0 && !running && <span class="hud-muted">No sessions logged.</span>}
        <ul class="hud-mini-list">
          {sessions.map((s) => (
            <li key={s.id}>
              <span>{branchName(s.branch)}</span>
              <strong>{formatMinutes(s.minutes ?? 0)}</strong>
              <button type="button" class="hud-icon-btn is-small" aria-label={`Remove ${branchName(s.branch)} session of ${formatMinutes(s.minutes ?? 0)}`}
                onClick={() => void attempt(() => actions.deleteSession(s.id))}>
                <Icon name="close" size={14} stroke={2.2} />
              </button>
            </li>
          ))}
        </ul>
        {running && running.day === day && (
          <p class="hud-close-hint">
            A {branchName(running.branch)} timer is still running.{' '}
            <button type="button" class="hud-link" onClick={() => void attempt(() => actions.stopTimer())}>Stop it now</button>
          </p>
        )}
        {adding ? (
          <form class="hud-inline" onSubmit={(e) => void add(e)}>
            <input class="hud-input is-small" aria-label="How long" placeholder="1 h 30" required autoFocus value={length} onInput={(e) => setLength(e.currentTarget.value)} />
            <select class="hud-select" aria-label="Branch" value={branch} onChange={(e) => setBranch(e.currentTarget.value)}>
              {BRANCHES.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
            </select>
            <button type="submit" class="hud-btn is-small">Add</button>
            <button type="button" class="hud-link" onClick={() => setAdding(false)}>Cancel</button>
          </form>
        ) : (
          <button type="button" class="hud-link" onClick={() => setAdding(true)}>Add a session</button>
        )}
      </div>
    </div>
  );
}

function Complete({ day, onClose }: { day: Day; onClose: () => void }) {
  const { ctx, level, xp, today } = useGame();
  const lines = dayXp(ctx, day);
  const total = lines.reduce((sum, l) => sum + l.xp, 0);
  const streaks = ctx.targets
    .filter(isDaily)
    .map((t) => ({ t, run: streak(ctx, t, day), best: bestStreak(ctx, t, today) }))
    .filter((s) => s.run >= 2);
  const week = weekOf(ctx, day);
  const bars = week.number === 0 ? [] : stabilityBars(ctx, mondayOf(day), day);
  const tomorrow = addDays(day, 1);
  const wake = ctx.targets.find((t) => kindOf(t) === 'wake_by');
  const wakeGoal = wake ? goalOn(ctx, wake, tomorrow) : null;

  return (
    <>
      <div class="hud-dialog-head">
        <p class="hud-eyebrow is-lime">Day complete · {formatDay(day)}</p>
        <h2 id="close-h" class="hud-xp-total">+{total} XP</h2>
      </div>
      <div class="hud-dialog-main">
        {lines.length ? (
          <ul class="hud-xp-lines">
            {lines.map((l, i) => (
              <li key={i}>
                <span>{l.label}{l.branch && <span class="hud-chip-branch">{branchName(l.branch)}</span>}</span>
                <strong>+{l.xp}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p class="hud-muted">Nothing earned today. Tomorrow is a fresh start.</p>
        )}

        {streaks.length > 0 && (
          <div class="hud-streaks">
            {streaks.map(({ t, run, best }) => (
              <span class="hud-streak-chip" key={t.id}>
                <Icon name="flame" size={15} stroke={2} />
                {KIND_INFO[kindOf(t)].name} · {run} days{run >= 3 && run >= best ? ', your best yet' : ''}
              </span>
            ))}
          </div>
        )}

        <div class="hud-close-level">
          <div class="hud-level-line">
            <span class="hud-level-title">Level {level.level} · {levelTitle(level.level)}</span>
            <span>{Math.round(level.into)} / {level.span} XP to level {level.level + 1}</span>
          </div>
          <div class="hud-meter" aria-hidden="true"><span style={{ width: `${(level.into / level.span) * 100}%` }} /></div>
          <span class="hud-muted">{xp.total} XP in all</span>
        </div>

        {bars.length > 0 && (
          <div class="hud-close-week">
            <span class="hud-eyebrow">Week {week.number}</span>
            <Stability bars={bars} />
          </div>
        )}
      </div>
      <div class="hud-dialog-foot">
        <span class="hud-muted">
          {wakeGoal?.goal != null ? `Tomorrow: wake by ${dayMinutesToTime(wakeGoal.goal)}. Good night.` : 'Good night.'}
        </span>
        <button type="button" class="hud-btn is-primary" onClick={onClose}>Done</button>
      </div>
    </>
  );
}

export function CloseDay({ day, onClose }: { day: Day; onClose: () => void }) {
  const { ctx, data, today, actions, openLog } = useGame();
  const checkin = ctx.checkinByDay.get(day);
  const [step, setStep] = useState<'review' | 'done'>('review');
  const [wake, setWake] = useState(short(checkin?.wake_time));
  const [meal, setMeal] = useState(short(checkin?.last_meal_time));
  const [exercise, setExercise] = useState(checkin?.exercise_sessions ?? 0);
  const [noSpend, setNoSpend] = useState(checkin?.no_spend ?? false);
  const [energy, setEnergy] = useState<number | null>(checkin?.energy ?? null);
  const [note, setNote] = useState(checkin?.note ?? '');
  const [busy, setBusy] = useState(false);

  const entries = data.transactions.filter((t) => t.day === day && t.kind !== 'adjustment');
  const isToday = day === today;

  const finish = async (event: Event) => {
    event.preventDefault();
    setBusy(true);
    const ok = await attempt(() =>
      actions.saveCheckin(day, {
        wake_time: wake || null,
        last_meal_time: meal || null,
        exercise_sessions: exercise,
        no_spend: entries.length ? false : noSpend,
        energy,
        note: note.trim() || null,
        closed_at: new Date().toISOString(),
      }),
    );
    setBusy(false);
    if (ok) setStep('done');
  };

  return (
    <Dialog labelledBy="close-h" onClose={onClose}>
      {step === 'done' ? (
        <Complete day={day} onClose={onClose} />
      ) : (
        <form onSubmit={(e) => void finish(e)}>
          <div class="hud-dialog-head">
            <p class="hud-eyebrow is-lime">Close the day · {formatDay(day)}{inWarmup(ctx, day) ? ' · warm-up' : ''}</p>
            <h2 id="close-h" class="hud-dialog-title">How did today go?</h2>
          </div>
          <div class="hud-dialog-main">
            <label class="hud-close-field">
              <span class="hud-close-label">Woke up</span>
              <span class="hud-close-value">
                <input type="time" class="hud-input is-small" value={wake} onInput={(e) => setWake(e.currentTarget.value)} />
                <span class="hud-close-hint">{checkin?.wake_time ? 'From your tap' : "You didn't tap I'm up"}</span>
              </span>
            </label>

            <div class="hud-close-field">
              <label class="hud-close-label" for="close-meal">Last meal</label>
              <span class="hud-close-value">
                <input id="close-meal" type="time" class="hud-input is-small" value={meal} onInput={(e) => setMeal(e.currentTarget.value)} />
                {isToday && (
                  <span class="hud-chips">
                    <button type="button" class="hud-chip is-btn" onClick={() => setMeal(minutesAgo(0))}>Just now</button>
                    <button type="button" class="hud-chip is-btn" onClick={() => setMeal(minutesAgo(30))}>30 min ago</button>
                    <button type="button" class="hud-chip is-btn" onClick={() => setMeal(minutesAgo(60))}>1 h ago</button>
                  </span>
                )}
                {!checkin?.last_meal_time && <span class="hud-close-hint">You didn't tap Done eating</span>}
              </span>
            </div>

            <Sessions day={day} />

            <div class="hud-close-field">
              <span class="hud-close-label">Exercise</span>
              <span class="hud-close-value">
                <button type="button" class={`hud-toggle${exercise > 0 ? ' is-on' : ''}`} aria-pressed={exercise > 0} onClick={() => setExercise(exercise > 0 ? 0 : 1)}>
                  {exercise > 0 && <Icon name="check" size={16} stroke={2.6} />} I did one
                </button>
                {exercise > 0 && (
                  <span class="hud-stepper is-small">
                    <button type="button" aria-label="One fewer session" onClick={() => setExercise(Math.max(0, exercise - 1))}>−</button>
                    <span>{exercise} {exercise === 1 ? 'session' : 'sessions'}</span>
                    <button type="button" aria-label="One more session" onClick={() => setExercise(Math.min(5, exercise + 1))}>+</button>
                  </span>
                )}
              </span>
            </div>

            <div class="hud-close-field">
              <span class="hud-close-label">Money</span>
              <span class="hud-close-value">
                {entries.length ? (
                  <span>{entries.length} {entries.length === 1 ? 'entry' : 'entries'}, {formatSigned(netOn(data, day))}</span>
                ) : (
                  <label class="hud-check">
                    <input type="checkbox" checked={noSpend} onChange={(e) => setNoSpend(e.currentTarget.checked)} />
                    <span>No spending {isToday ? 'today' : 'that day'}</span>
                  </label>
                )}
                <button type="button" class="hud-link" onClick={() => openLog('spent')}>Log spending</button>
              </span>
            </div>

            <div class="hud-close-field">
              <span class="hud-close-label" id="energy-label">Energy</span>
              <div class="hud-energy" role="radiogroup" aria-labelledby="energy-label">
                {ENERGY.map((e) => (
                  <button type="button" role="radio" key={e.value} aria-checked={energy === e.value}
                    class={energy === e.value ? 'is-on' : ''} onClick={() => setEnergy(energy === e.value ? null : e.value)}>
                    <strong>{e.value}</strong>
                    <span>{e.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <label class="hud-close-field is-stacked">
              <span class="hud-close-label">One line about today</span>
              <input type="text" class="hud-input" maxLength={500} placeholder="What happened, how it felt…" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
            </label>
          </div>
          <div class="hud-dialog-foot">
            <button type="button" class="hud-btn is-ghost" onClick={onClose}>Later</button>
            <button type="submit" class="hud-btn is-primary" disabled={busy}>Finish day</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
