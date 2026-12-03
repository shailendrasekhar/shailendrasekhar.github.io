import { useMemo, useState } from 'preact/hooks';
import {
  addDays, dayMinutesToTime, daysBetween, eachDay, formatDate, formatDay, formatRange, timeToDayMinutes, weekdayName,
} from '../days';
import { BRANCHES, XP, branchName, overallThreshold } from '../rules';
import {
  KIND_INFO, WAYPOINTS, bestStreak, dayXp, goalFor, goalValueText, isDaily, kindOf, loggedSummary, reviewKey, reviewWeeks, sameGoal,
  scaledCount, seasonGoal, stabilityBars, stepGoal, streak, suggestedGoal, type Goal,
} from '../season';
import type { Size, Target } from '../types';
import { Icon, SectionHead, Stability } from './bits';
import { attempt, useGame } from './game';

function SeasonGoalInput({ target }: { target: Target }) {
  const { actions } = useGame();
  const kind = kindOf(target);
  const s = seasonGoal(target);
  const label = `Season goal for ${KIND_INFO[kind].name}`;
  const save = (patch: { season_goal?: number | null; season_count?: number }) => void attempt(() => actions.updateSeasonGoal(target.id, patch));

  if (kind === 'wake_by' || kind === 'meal_by') {
    return (
      <label class="hud-season-input">
        <span class="hud-sr">{label}</span>
        <input type="time" value={dayMinutesToTime(s.goal ?? 0)} required
          onChange={(e) => e.currentTarget.value && save({ season_goal: timeToDayMinutes(e.currentTarget.value) })} />
        <Icon name="pencil" size={15} />
      </label>
    );
  }
  if (kind === 'deep_work') {
    return (
      <label class="hud-season-input">
        <span class="hud-sr">{label}, hours a day</span>
        <input type="number" min={0.5} max={12} step={0.5} value={s.goal ?? 0}
          onChange={(e) => {
            const v = Number(e.currentTarget.value);
            if (v >= 0.5 && v <= 12) save({ season_goal: v });
          }} />
        <span class="hud-season-unit">h a day</span>
      </label>
    );
  }
  return (
    <label class="hud-season-input">
      <span class="hud-sr">{label}, {kind === 'exercise' ? 'sessions' : 'days'} a week</span>
      <input type="number" min={1} max={7} step={1} value={s.count}
        onChange={(e) => {
          const v = Math.round(Number(e.currentTarget.value));
          if (v >= 1 && v <= 7) save({ season_count: v });
        }} />
      <span class="hud-season-unit">{kind === 'exercise' ? 'a week' : 'days a week'}</span>
    </label>
  );
}

export function Review() {
  const game = useGame();
  const { ctx, data, today, progress, level, xp, actions, account, go, openLog, notify } = game;
  const season = ctx.season!;
  const weeks = reviewWeeks(ctx, today);
  const key = reviewKey(weeks.reviewed);
  const existing = ctx.reviews.get(key);
  const warmup = weeks.reviewedIsWarmup;
  const from = warmup ? season.starts_on : weeks.reviewed;
  const to = warmup ? addDays(season.first_week_on, -1) : addDays(weeks.reviewed, 6);
  const asOf = to < today ? to : today;
  const weekOver = to < today;
  const weekNumber = warmup ? 0 : Math.floor(daysBetween(season.first_week_on, weeks.reviewed) / 7) + 1;
  const nextNumber = warmup ? 1 : weekNumber + 1;

  // ---------- 1. How the week went ----------
  const bars = warmup ? [] : stabilityBars(ctx, weeks.reviewed, asOf);
  const stable = !warmup && bars.length > 0 && bars.every((b) => b.have >= b.need);
  const waypointNow = Math.min(WAYPOINTS, progress.waypoints + (stable && !weekOver ? 1 : 0));
  const weekXp = eachDay(from, asOf).reduce((sum, d) => sum + dayXp(ctx, d).reduce((s, l) => s + l.xp, 0), 0);
  const topStreak = ctx.targets
    .filter(isDaily)
    .map((t) => ({ t, run: streak(ctx, t, asOf), best: bestStreak(ctx, t, asOf) }))
    .sort((a, b) => b.run - a.run)[0];

  // ---------- 2. Beyond Base Camp ----------
  const targetBranches = new Set(ctx.targets.filter((t) => kindOf(t) === 'deep_work').map((t) => t.branch));
  const beyond = BRANCHES.map((b) => {
    let total = 0;
    for (const day of eachDay(from, asOf)) {
      if (!targetBranches.has(b.key)) {
        const minutes = ctx.minutes.get(`${day}|${b.key}`) ?? 0;
        total += Math.round((Math.min(minutes, XP.deepWorkHoursCap * 60) / 60) * XP.deepWorkPerHour);
      }
    }
    for (const l of data.freeLogs) if (l.branch === b.key && l.day >= from && l.day <= asOf) total += XP.freeLog[l.size as Size] ?? 0;
    return { key: b.key, name: b.name, xp: total };
  }).filter((b) => b.xp > 0).sort((a, b) => b.xp - a.xp);
  const topXp = beyond[0]?.xp ?? 1;
  const top = useMemo(() => {
    const counts = new Map<string, { text: string; branch: string; count: number }>();
    for (const l of data.freeLogs) {
      if (l.day < from || l.day > asOf) continue;
      const k = l.title.trim().toLowerCase();
      const entry = counts.get(k) ?? { text: l.title.trim(), branch: l.branch, count: 0 };
      entry.count++;
      counts.set(k, entry);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 4);
  }, [data.freeLogs, from, asOf]);

  // ---------- 3. Reflect ----------
  const [wentWell, setWentWell] = useState(existing?.went_well ?? '');
  const [gotInWay, setGotInWay] = useState(existing?.got_in_way ?? '');
  const [focus, setFocus] = useState(existing?.focus ?? '');

  // ---------- 4. Days off next week ----------
  const nextDays = eachDay(weeks.next, addDays(weeks.next, 6));
  const offCount = nextDays.filter((d) => ctx.daysOff.has(d)).length;
  const available = 7 - offCount;
  const plans = data.notes
    .filter((n) => n.kind === 'plan' && !n.done_at && n.starts_on && (n.ends_on ?? n.starts_on) >= today)
    .sort((a, b) => (a.starts_on ?? '').localeCompare(b.starts_on ?? ''));

  // ---------- 5. Next week's goals ----------
  const current = (t: Target): Goal | null => (warmup ? null : goalFor(ctx, t, weeks.reviewed));
  const suggestions = useMemo(
    () => Object.fromEntries(ctx.targets.map((t) => [t.id, suggestedGoal(ctx, t, current(t), stable)])) as Record<string, Goal>,
    [ctx, weeks.reviewed, stable],
  );
  const holds = Object.fromEntries(ctx.targets.map((t) => [t.id, current(t) ?? suggestions[t.id]])) as Record<string, Goal>;
  const [goals, setGoals] = useState<Record<string, Goal>>(() =>
    Object.fromEntries(ctx.targets.map((t) => {
      const saved = (ctx.goals.get(t.id) ?? []).find((g) => g.week_start === weeks.next);
      return [t.id, saved ? { goal: saved.goal == null ? null : Number(saved.goal), count: saved.count } : suggestions[t.id]];
    })),
  );
  const allSuggested = ctx.targets.every((t) => sameGoal(goals[t.id], suggestions[t.id]));
  const allHeld = ctx.targets.every((t) => sameGoal(goals[t.id], holds[t.id]));
  const setGoal = (id: string, goal: Goal) => setGoals({ ...goals, [id]: goal });

  // ---------- Finish ----------
  const [busy, setBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState(account.lastBackup());
  const bonus = XP.review + (stable ? XP.stableWeek : 0);
  const levelsUp = !existing?.finished_at && xp.total + bonus >= overallThreshold(level.level + 1);

  const save = async (finish: boolean) => {
    setBusy(true);
    const ok = await attempt(() => actions.saveReview({
      week: key,
      went_well: wentWell.trim() || null,
      got_in_way: gotInWay.trim() || null,
      focus: focus.trim() || null,
      finish,
      goals: finish ? ctx.targets.map((t) => ({ target_id: t.id, week_start: weeks.next, goal: goals[t.id].goal, count: goals[t.id].count })) : [],
    }));
    setBusy(false);
    if (!ok) return;
    notify(finish ? `Review finished${existing?.finished_at ? '' : ` · +${bonus} XP`}. Week ${nextNumber} goals are set.` : 'Saved. Finish the review any time before Wednesday.');
    go('base-camp');
  };

  const backup = async () => {
    setBackupStatus('Preparing the backup…');
    try {
      setBackupStatus(await account.backup());
    } catch (error) {
      setBackupStatus(`Backup failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  };

  const heading = warmup
    ? 'Warm-up done. Time to set your first goals.'
    : stable
      ? `A stable week. Waypoint ${waypointNow} reached.`
      : weekOver || today === to
        ? 'Not a stable week this time.'
        : `Week ${weekNumber} so far.`;
  const sub = warmup
    ? 'Your first week goals start from what you logged. About five minutes.'
    : stable
      ? 'Look back, then set next week\'s goals. About five minutes.'
      : 'No XP lost. The suggestion is to hold your goals and go again.';

  return (
    <main class="hud-main is-narrow">
      <section class="hud-review-hero" aria-labelledby="review-h">
        <div>
          <p class="hud-eyebrow is-lime">Sunday review · {warmup ? 'Warm-up' : `Week ${weekNumber}`} of {season.name}</p>
          <h1 id="review-h" class="hud-h1 is-xl">{heading}</h1>
          <p class="hud-lead">{sub}</p>
        </div>
        {stable && (
          <span class="hud-bonus"><strong>+{XP.stableWeek} XP</strong><span>stable-week<br />bonus</span></span>
        )}
      </section>

      <section class="hud-section" aria-labelledby="r1-h">
        <SectionHead id="r1-h" num={1} title={warmup ? 'What the warm-up showed' : 'How the week went'} aside={formatRange(from, to)} />
        <div class="hud-card hud-review-card is-split">
          {warmup ? (
            <ul class="hud-warmup-list">
              {ctx.targets.map((t) => {
                const s = loggedSummary(ctx, t, from, to, today);
                return (
                  <li key={t.id}>
                    <span class="hud-row-title">{KIND_INFO[kindOf(t)].name}</span>
                    <span class="hud-cell-big">{s.value}</span>
                    <span class="hud-cell-note">{s.note}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Stability bars={bars} />
          )}
          <div class="hud-review-side">
            <div class="hud-mini-trail" role="img" aria-label={`Waypoint ${waypointNow} of ${WAYPOINTS} reached, then 2 weeks camping.`}>
              {Array.from({ length: WAYPOINTS }, (_, i) => (
                <span class="hud-mini-step" key={i}>
                  <span class={`hud-mini-dot${i < waypointNow ? ' is-on' : ''}`}>{i + 1}{i === Math.max(waypointNow - 1, 0) && waypointNow > 0 && <span class="hud-mini-you">You</span>}</span>
                  <span class={`hud-mini-line${i < waypointNow - 1 ? ' is-on' : ''}`} />
                </span>
              ))}
              <span class="hud-mini-camp"><Icon name="tent" size={15} /> Camp · 2 weeks</span>
            </div>
            <div class="hud-stat-pair">
              <div class="hud-stat">
                <strong>+{weekXp} XP</strong>
                <span>earned {warmup ? 'in the warm-up' : 'this week'}</span>
              </div>
              <div class="hud-stat">
                <strong class="hud-amber"><Icon name="flame" size={20} stroke={2} /> {topStreak?.run ?? 0} {topStreak?.run === 1 ? 'day' : 'days'}</strong>
                <span>{topStreak && topStreak.run > 0 ? `${KIND_INFO[kindOf(topStreak.t)].name.toLowerCase()} streak${topStreak.run >= topStreak.best && topStreak.run >= 3 ? ', your best yet' : ''}` : 'no streak yet'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="hud-section" aria-labelledby="r2-h">
        <SectionHead id="r2-h" num={2} title="Beyond Base Camp" aside="What you logged with + Log. It grows your wheel, not your waypoints." />
        <div class="hud-card hud-review-card is-split">
          {beyond.length ? (
            <div class="hud-beyond">
              {beyond.map((b) => (
                <div class="hud-beyond-row" key={b.key}>
                  <span>{b.name}</span>
                  <span class="hud-meter is-fat" aria-hidden="true"><span style={{ width: `${(b.xp / topXp) * 100}%` }} /></span>
                  <strong>+{b.xp}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p class="hud-muted">Nothing logged outside the Base Camp targets{warmup ? ' in the warm-up' : ' this week'}. Guitar, a book, startup work: + Log counts all of it.</p>
          )}
          {top.length > 0 && (
            <div>
              <span class="hud-eyebrow">Most logged</span>
              <ul class="hud-top-list">
                {top.map((a) => (
                  <li key={a.text}>
                    <span>{a.text} <span class="hud-muted">×{a.count}</span></span>
                    <span class="hud-chip-branch">{branchName(a.branch)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section class="hud-section" aria-labelledby="r3-h">
        <SectionHead id="r3-h" num={3} title="Reflect" aside="One line each is enough" />
        <div class="hud-card hud-review-card">
          <label class="hud-field">
            <span class="hud-field-label is-plain">What went well?</span>
            <input type="text" class="hud-input" maxLength={300} value={wentWell} onInput={(e) => setWentWell(e.currentTarget.value)} />
          </label>
          <label class="hud-field">
            <span class="hud-field-label is-plain">What got in the way?</span>
            <input type="text" class="hud-input" maxLength={300} value={gotInWay} onInput={(e) => setGotInWay(e.currentTarget.value)} />
          </label>
          <label class="hud-field">
            <span class="hud-field-label is-plain">One focus for week {nextNumber}</span>
            <input type="text" class="hud-input" maxLength={200} placeholder="For example: dinner by 22:00 on lab days" value={focus} onInput={(e) => setFocus(e.currentTarget.value)} />
            <span class="hud-field-hint">Your focus shows on the Base Camp page all week.</span>
          </label>
        </div>
      </section>

      <section class="hud-section" aria-labelledby="r4-h">
        <SectionHead id="r4-h" num={4} title={`Days off in week ${nextNumber}`} aside="Travel, illness, holidays" />
        <div class="hud-card hud-review-card">
          <div class="hud-dayoff-grid" role="group" aria-label="Tap a day to mark it off">
            {nextDays.map((d) => {
              const off = ctx.daysOff.has(d);
              return (
                <button type="button" key={d} aria-pressed={off} class={`hud-dayoff${off ? ' is-off' : ''}`}
                  onClick={() => void attempt(() => actions.setDayOff(d, !off))}>
                  <span class="hud-dayoff-name">{weekdayName(d)}</span>
                  <span class="hud-dayoff-date">{d === nextDays[0] || d.endsWith('-01') ? formatDate(d) : Number(d.slice(8))}</span>
                  <span class="hud-dayoff-state">{off ? 'Off' : 'On'}</span>
                </button>
              );
            })}
          </div>
          <p class="hud-review-note">
            {offCount === 0
              ? 'No days off. Tap a day if you know you will be away.'
              : <><strong class="hud-amber">{offCount} {offCount === 1 ? 'day' : 'days'} off.</strong> Days off don't count against a stable week, so 5-day goals need {scaledCount(5, available)} of the other {available} days.</>}
          </p>
          <div class="hud-coming">
            <div class="hud-coming-head">
              <span class="hud-eyebrow">Coming up</span>
              <button type="button" class="hud-link is-lime" onClick={() => openLog('note')}>+ Add a plan (L)</button>
            </div>
            {plans.length ? (
              <ul class="hud-top-list">
                {plans.map((n) => {
                  const days = eachDay(n.starts_on!, n.ends_on ?? n.starts_on!);
                  const off = days.filter((d) => ctx.daysOff.has(d)).length;
                  return (
                    <li key={n.id}>
                      <span>{n.title} <span class="hud-muted">{n.ends_on ? formatRange(n.starts_on!, n.ends_on) : formatDay(n.starts_on!)}</span></span>
                      <span class={off ? 'hud-tag is-amber' : 'hud-chip-branch'}>{off ? `${off} ${off === 1 ? 'day' : 'days'} off` : 'Plan'}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p class="hud-muted">No plans with dates yet.</p>
            )}
          </div>
        </div>
      </section>

      <section class="hud-section" aria-labelledby="r5-h">
        <SectionHead
          id="r5-h" num={5} title={`Week ${nextNumber} goals`}
          aside={
            <div class="hud-seg" role="radiogroup" aria-label="Goal changes">
              <button type="button" role="radio" aria-checked={allSuggested} class={allSuggested ? 'is-on' : ''} onClick={() => setGoals({ ...suggestions })}>
                {warmup ? 'Start from the warm-up' : 'Take suggested steps'}
              </button>
              {!warmup && (
                <button type="button" role="radio" aria-checked={allHeld && !allSuggested} class={allHeld && !allSuggested ? 'is-on' : ''} onClick={() => setGoals({ ...holds })}>
                  Hold all goals
                </button>
              )}
            </div>
          }
        />
        <div class="hud-card hud-table is-goals" role="table" aria-label={`Week ${nextNumber} goals, ${formatRange(weeks.next, addDays(weeks.next, 6))}`}>
          <div class="hud-table-row is-head" role="row">
            <span role="columnheader">Target</span>
            <span role="columnheader">{warmup ? 'Warm-up' : `Logged in week ${weekNumber}`}</span>
            <span role="columnheader">Week {nextNumber} goal</span>
            <span role="columnheader">Season goal</span>
          </div>
          {ctx.targets.map((t) => {
            const g = goals[t.id];
            const was = current(t);
            const suggested = suggestions[t.id];
            const logged = loggedSummary(ctx, t, from, to, today);
            const easier = stepGoal(t, g, -1);
            const harder = stepGoal(t, g, 1);
            const kind = kindOf(t);
            const hasValue = kind !== 'exercise' && kind !== 'money_log';
            const days = !isDaily(t) ? 'any days' : g.count >= 7 ? (offCount ? `every day but ${offCount} off` : 'every day')
              : offCount ? `${scaledCount(g.count, available)} of ${available} days` : `${g.count} of 7 days`;
            const caption = was
              ? `Was ${goalValueText(t, was)}${sameGoal(g, suggested) && !sameGoal(g, was) ? ', suggested step' : sameGoal(g, was) ? ', held' : ''}`
              : sameGoal(g, suggested) ? 'From your warm-up' : 'Your pick';
            return (
              <div class="hud-table-row" role="row" key={t.id}>
                <span role="cell" class="hud-cell-name">
                  <span class="hud-row-title">{KIND_INFO[kind].name}</span>
                  <span class="hud-row-area">{KIND_INFO[kind].area}</span>
                </span>
                <span role="cell" class="hud-cell-logged">
                  <span class="hud-cell-big is-good">{logged.value}</span>
                  <span class="hud-cell-note">{logged.note}</span>
                </span>
                <span role="cell" class="hud-cell-goal">
                  <span class="hud-stepper">
                    <button type="button" disabled={sameGoal(easier, g)} aria-label={`Easier: ${goalValueText(t, easier)}`} onClick={() => setGoal(t.id, easier)}>Easier</button>
                    <span class="hud-stepper-value">{goalValueText(t, g)}</span>
                    <button type="button" disabled={sameGoal(harder, g)} aria-label={`Harder: ${goalValueText(t, harder)}`} onClick={() => setGoal(t.id, harder)}>Harder</button>
                  </span>
                  <span class="hud-cell-note">
                    <span class="hud-lime-soft">{caption}</span> · {days}
                    {hasValue && (
                      <span class="hud-count-adjust">
                        <button type="button" class="hud-link" disabled={g.count <= 1} aria-label="One day fewer" onClick={() => setGoal(t.id, { ...g, count: g.count - 1 })}>−</button>
                        <button type="button" class="hud-link" disabled={g.count >= 7} aria-label="One day more" onClick={() => setGoal(t.id, { ...g, count: g.count + 1 })}>+</button>
                      </span>
                    )}
                  </span>
                </span>
                <span role="cell"><SeasonGoalInput target={t} /></span>
              </div>
            );
          })}
          <p class="hud-table-legend">
            Suggested steps are small: 15 min for times, 30 min for deep work, one session for exercise. A week goal never goes past the season goal. After a week that isn't stable, the suggestion is to hold.
          </p>
        </div>
      </section>

      <section class="hud-finish" aria-label="Finish">
        <div class="hud-card hud-finish-backup">
          <span class="hud-row-icon is-big"><Icon name="download" size={22} /></span>
          <div>
            <span class="hud-row-title">Weekly backup</span>
            <span class="hud-cell-note" role="status">{backupStatus}</span>
          </div>
          <button type="button" class="hud-btn is-outline" onClick={() => void backup()}>Download backup</button>
        </div>
        <div class="hud-card hud-finish-go">
          <div>
            <span class="hud-row-title hud-lime-soft">
              {existing?.finished_at ? 'Already finished. Saving updates your goals.' : stable ? `Finishing adds +${XP.review} XP and the +${XP.stableWeek} bonus.` : `Finishing adds +${XP.review} XP.`}
            </span>
            <span class="hud-cell-note">
              {levelsUp ? `That's level ${level.level + 1}. ` : ''}Week {nextNumber} starts {formatDay(weeks.next)}.
            </span>
          </div>
          <div class="hud-finish-actions">
            <button type="button" class="hud-link" disabled={busy} onClick={() => void save(false)}>Finish later</button>
            <button type="button" class="hud-btn is-primary is-lg" disabled={busy} onClick={() => void save(true)}>
              {existing?.finished_at ? 'Save review' : `Finish review · +${XP.review} XP`}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
