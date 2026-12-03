import { useMemo } from 'preact/hooks';
import { addDays, formatDay } from '../days';
import { BRANCHES, branchLevel } from '../rules';
import { CAMP_WEEKS, WAYPOINTS, isDaily, kindOf, metOn, goalOn, xpUpTo } from '../season';
import type { TargetKind } from '../types';
import { Icon } from './bits';
import { useGame } from './game';

// ---------- The branch wheel ----------

const CX = 230;
const CY = 230;
const R0 = 50;
const R = 190;
const MAX_LEVEL = 6;

const pt = (r: number, a: number) => `${(CX + r * Math.sin(a)).toFixed(1)} ${(CY - r * Math.cos(a)).toFixed(1)}`;
const wedge = (ri: number, ro: number, a0: number, a1: number) =>
  `M${pt(ri, a0)} L${pt(ro, a0)} A${ro.toFixed(1)} ${ro.toFixed(1)} 0 0 1 ${pt(ro, a1)} L${pt(ri, a1)} A${ri} ${ri} 0 0 0 ${pt(ri, a0)} Z`;
const radius = (value: number) => R0 + ((R - R0) * Math.min(value, MAX_LEVEL)) / MAX_LEVEL;

interface Spoke {
  key: string;
  name: string;
  level: number;
  value: number;
  was: number;
  focus: boolean;
}

function Wheel({ spokes, level }: { spokes: Spoke[]; level: number }) {
  const span = (Math.PI * 2) / spokes.length;
  const gap = 0.045;
  const label =
    'Branch levels: ' +
    spokes.map((s) => `${s.name} level ${s.level}${s.focus ? ' (Base Camp focus)' : ''}, ${Math.floor(s.was) === s.level ? 'same as' : `up from ${Math.floor(s.was)}`} four weeks ago`).join('; ');

  return (
    <svg class="hud-wheel" viewBox="-110 -40 680 540" role="img" aria-label={label}>
      {[73.3, 96.7, 120, 143.3, 166.7].map((r) => <circle key={r} cx={CX} cy={CY} r={r} fill="none" stroke="#1E222A" />)}
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="#262B33" />
      {spokes.map((s, i) => {
        const a0 = i * span + gap;
        const a1 = (i + 1) * span - gap;
        return <path key={`t${s.key}`} d={wedge(R0, R, a0, a1)} fill="#171B21" />;
      })}
      {spokes.map((s, i) => {
        const a0 = i * span + gap;
        const a1 = (i + 1) * span - gap;
        return <path key={`v${s.key}`} class="hud-wedge" d={wedge(R0, radius(s.value), a0, a1)} fill={s.focus ? '#A3E635' : '#6B7280'} />;
      })}
      {spokes.map((s, i) => {
        const a0 = i * span + gap;
        const a1 = (i + 1) * span - gap;
        const rg = radius(s.was);
        if (s.was <= 1.001) return null;
        return (
          <path key={`g${s.key}`} d={`M${pt(rg, a0 + 0.02)} A${rg.toFixed(1)} ${rg.toFixed(1)} 0 0 1 ${pt(rg, a1 - 0.02)}`}
            fill="none" stroke="#F2F4F7" stroke-width="2" stroke-dasharray="4 4" />
        );
      })}
      <circle cx={CX} cy={CY} r="48" fill="#0B0D10" stroke="#262B33" stroke-width="1.5" />
      <text x={CX} y="224" text-anchor="middle" class="hud-svg-label" font-size="13" fill="#9AA3AF">LEVEL</text>
      <text x={CX} y="252" text-anchor="middle" class="hud-svg-strong" font-size="34" fill="#F2F4F7">{level}</text>
      {spokes.map((s, i) => {
        const am = (i + 0.5) * span;
        const sin = Math.sin(am);
        const lx = (CX + (R + 30) * sin).toFixed(1);
        const ly = (CY - (R + 30) * Math.cos(am) - 4).toFixed(1);
        const anchor = sin > 0.3 ? 'start' : sin < -0.3 ? 'end' : 'middle';
        return (
          <text key={`l${s.key}`} x={lx} y={ly} text-anchor={anchor} class="hud-svg-strong" font-size="17" letter-spacing="1.2" fill={s.focus ? '#F2F4F7' : '#C6CCD5'}>
            {s.name.toUpperCase()}
            <tspan x={lx} dy="18" font-size="14" font-weight="600" fill="#9AA3AF">LV {s.level}</tspan>
          </text>
        );
      })}
    </svg>
  );
}

// ---------- The whole climb, behind the wheel ----------

function Climb({ position }: { position: number }) {
  // Season 1 runs from the foot of the trail (620, 470) to its tent (930, 430).
  const f = Math.min(Math.max(position / 8, 0), 1);
  const x = 620 + 310 * f;
  const y = 470 - 40 * f;
  const pct = Math.round(f * 100);
  return (
    <>
      <svg class="hud-climb" viewBox="0 0 1270 500" role="img"
        aria-label={`The whole climb: Base Camp, Season 1, is the first stretch of the trail and you are about ${pct}% of the way along it. Seasons 2 and 3 follow, then the summit, your long-term goal.`}>
        <path d="M0 500 L0 360 L90 330 L200 350 L300 300 L420 280 L500 250 L550 260 L650 230 L750 160 L850 190 L950 100 L1020 130 L1110 20 L1190 60 L1270 30 L1270 500 Z" fill="#181C22" />
        <path d="M0 500 L0 420 L120 400 L260 410 L380 360 L470 330 L550 300 L690 250 L810 200 L930 140 L1020 90 L1090 40 L1150 80 L1210 70 L1270 120 L1270 500 Z" fill="#1C2129" stroke="#2A303A" stroke-width="1.5" />
        <path d="M1090 40 L1112 64 L1100 61 L1090 74 L1080 60 L1068 63 Z" fill="#323946" />
        <path d="M620 470 L930 430 L720 370 L1000 320 L810 260 L1050 210 L930 160 L1090 72" fill="none" stroke="#3A404B" stroke-width="2.5" stroke-dasharray="2 8" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M620 470 L930 430" fill="none" stroke="#A3E635" stroke-opacity="0.45" stroke-width="2.5" stroke-dasharray="2 8" stroke-linecap="round" />
        <path d={`M620 470 L${x.toFixed(1)} ${y.toFixed(1)}`} fill="none" stroke="#A3E635" stroke-width="4" stroke-linecap="round" />
        <circle cx="620" cy="470" r="5" fill="#A3E635" />
        <path d="M914 432 L930 406 L946 432 Z M930 406 L930 432" fill="#1C2129" stroke="#A3E635" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M705 372 L720 348 L735 372 Z M720 348 L720 372" fill="#1C2129" stroke="#6B7280" stroke-width="2" stroke-linejoin="round" />
        <path d="M986 322 L1000 300 L1014 322 Z M1000 300 L1000 322" fill="#1C2129" stroke="#4B5260" stroke-width="2" stroke-linejoin="round" />
        <path d="M1090 40 L1090 8 M1090 9 L1114 15 L1090 21" fill="none" stroke="#C6CCD5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <g class="hud-svg-strong" letter-spacing="1.4">
          <text x={x} y={y - 16} text-anchor="middle" font-size="14" fill="#A3E635">YOU</text>
          <text x="954" y="418" font-size="13" fill="#9AA3AF">SEASON 1</text>
          <text x="954" y="436" font-size="16" fill="#A3E635">BASE CAMP</text>
          <text x="696" y="360" text-anchor="end" font-size="13" fill="#9AA3AF">SEASON 2</text>
          <text x="696" y="378" text-anchor="end" font-size="15" fill="#6B7280">???</text>
          <text x="1026" y="306" font-size="13" fill="#9AA3AF">SEASON 3</text>
          <text x="1026" y="324" font-size="15" fill="#6B7280">???</text>
          <text x="1122" y="16" font-size="16" fill="#F2F4F7">SUMMIT</text>
          <text x="1122" y="34" font-size="13" font-weight="600" fill="#9AA3AF">LONG-TERM GOAL</text>
        </g>
        <circle class="hud-svg-pulse" cx={x} cy={y} r="10" fill="#A3E635" />
        <circle cx={x} cy={y} r="6.5" fill="#A3E635" stroke="#14171C" stroke-width="3" />
      </svg>
    </>
  );
}

// ---------- The Season 1 trail ----------

/** Trail points: the start, waypoints 1–5, the goals (camp), then the two camping weeks. */
const TRAIL: [number, number][] = [[60, 192], [145, 172], [245, 152], [345, 130], [445, 106], [545, 82], [650, 50], [712, 42], [762, 38]];

function pointAt(position: number): [number, number] {
  const p = Math.min(Math.max(position, 0), TRAIL.length - 1);
  const i = Math.floor(p);
  const t = p - i;
  const [x0, y0] = TRAIL[i];
  const [x1, y1] = TRAIL[Math.min(i + 1, TRAIL.length - 1)];
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
}

function SeasonTrail({ position, waypoints, label, youLabel }: { position: number; waypoints: number; label: string; youLabel: string }) {
  const [yx, yy] = pointAt(position);
  const walked = [...TRAIL.slice(0, Math.floor(position) + 1), [yx, yy]].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L');
  const pct = (x: number, y: number) => ({ left: `${(x / 800) * 100}%`, top: `${(y / 220) * 100}%` });

  return (
    <div class="hud-trail" role="img" aria-label={label}>
      <svg viewBox="0 0 800 220" aria-hidden="true">
        <path d="M0 220 L0 175 L90 160 L200 140 L300 112 L420 86 L520 60 L650 18 L700 40 L760 26 L800 44 L800 220 Z" fill="#171B22" stroke="#232831" stroke-width="1.5" />
        <path d="M650 18 L668 32 L658 31 L650 40 L642 31 L632 32 Z" fill="#2A303A" />
        <path d="M60 192 L145 172 L245 152 L345 130 L445 106 L545 82 L650 50 L712 42 L762 38 L800 36" fill="none" stroke="#3A404B" stroke-width="2.5" stroke-dasharray="2 8" stroke-linecap="round" stroke-linejoin="round" />
        <path d={`M${walked}`} fill="none" stroke="#A3E635" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="60" cy="192" r="6" fill="#A3E635" />
        <path d="M634 54 L650 26 L666 54 Z M650 26 L650 54" fill="#171B22" stroke={position >= 6 ? '#A3E635' : '#C6CCD5'} stroke-width="2" stroke-linejoin="round" />
        <path d="M712 35 L719 42 L712 49 L705 42 Z" fill={position >= 7 ? '#A3E635' : '#1B1F26'} stroke="#4B5260" stroke-width="1.5" />
        <path d="M762 31 L769 38 L762 45 L755 38 Z" fill={position >= 8 ? '#A3E635' : '#1B1F26'} stroke="#4B5260" stroke-width="1.5" />
      </svg>
      {[1, 2, 3, 4, 5].map((n) => {
        const state = n <= waypoints ? 'reached' : n === waypoints + 1 && position < 6 ? 'next' : 'future';
        return <span key={n} class={`hud-waypoint is-${state}`} style={pct(...TRAIL[n])}>{n}</span>;
      })}
      <span class="hud-you is-trail" style={pct(yx, yy)}>
        <span class="hud-you-pulse" />
        <span class="hud-you-dot" />
      </span>
      {/* Near the start, the "you" label already says where you are; two labels would overlap. */}
      {position >= 1 && <span class="hud-trail-label is-start" style={pct(60, 192)}>Warm-up</span>}
      <span class="hud-trail-label is-you" style={pct(yx, yy)}>{youLabel}</span>
      <span class="hud-trail-label is-goal" style={pct(650, 40)}>Goals · make camp</span>
      <span class="hud-trail-label is-camp" style={pct(736, 40)}>{CAMP_WEEKS} weeks camping</span>
    </div>
  );
}

const SHORT: Record<TargetKind, string> = {
  wake_by: 'wake', meal_by: 'last meal', exercise: 'exercise', deep_work: 'deep work', money_log: 'money',
};

function listWords(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

export function Home() {
  const { ctx, today, progress, xp, level, go } = useGame();
  const season = ctx.season!;

  const before = useMemo(() => xpUpTo(ctx, addDays(today, -28)), [ctx, today]);
  const focus = new Set(ctx.targets.map((t) => t.branch));
  const spokes: Spoke[] = BRANCHES.map((b) => {
    const now = branchLevel(xp.branches[b.key]);
    return { key: b.key, name: b.name, level: now.level, value: now.value, was: branchLevel(before.branches[b.key]).value, focus: focus.has(b.key) };
  });

  const daily = ctx.targets.filter(isDaily);
  const left = daily.filter((t) => !metOn(ctx, t, today, goalOn(ctx, t, today)));
  const done = daily.length - left.length;
  const leftWords = left.map((t) => SHORT[kindOf(t)]);
  const leftLine = left.length === 0 ? 'All done for today' : `${listWords(leftWords).replace(/^./, (c) => c.toUpperCase())} left`;

  const { phase, waypoints, campWeeks, week } = progress;
  const status =
    phase === 'warmup'
      ? ctx.data.weekGoals.some((g) => g.week_start === season.first_week_on)
        ? `Warm-up · week 1 starts ${formatDay(season.first_week_on)}`
        : `Warm-up · first goals on ${formatDay(addDays(season.first_week_on, -1))}`
      : phase === 'climb' ? `Week ${week.number} · Waypoint ${waypoints} of ${WAYPOINTS}`
        : phase === 'camp' ? `Week ${week.number} · Making camp · ${campWeeks} of ${CAMP_WEEKS} weeks`
          : 'Season complete';
  const youLabel = phase === 'warmup' ? 'You · warm-up' : phase === 'complete' ? 'Camp made' : `You · week ${week.number}`;
  const trailLabel =
    phase === 'warmup'
      ? 'The Base Camp trail: the warm-up is under way. Five waypoints lead to your goals, where you make camp for two weeks.'
      : `The Base Camp trail: waypoint ${waypoints} of 5 reached${phase === 'camp' ? `, ${campWeeks} of 2 camping weeks done` : ''}.`;

  const pills = progress.weeks.slice(-7);

  return (
    <main class="hud-main">
      <section aria-labelledby="branches-h" class="hud-section">
        <div class="hud-section-head">
          <div class="hud-section-title"><h2 id="branches-h">Branches · the whole climb</h2></div>
          <div class="hud-legend">
            <span><i class="hud-swatch is-lime" />Base Camp focus</span>
            <span><i class="hud-swatch is-grey" />Off-season</span>
            <span><i class="hud-swatch is-ghost" />You, 4 weeks ago</span>
          </div>
        </div>
        <div class="hud-climb-box">
          <Climb position={progress.position} />
          <div class="hud-wheel-cell">
            <Wheel spokes={spokes} level={level.level} />
          </div>
        </div>
      </section>

      <section aria-labelledby="seasons-h" class="hud-section">
        <div class="hud-section-head"><div class="hud-section-title"><h2 id="seasons-h">Seasons</h2></div></div>
        <div class="hud-seasons">
          <article class="hud-card hud-season is-now">
            <div class="hud-season-top">
              <div class="hud-season-intro">
                <div class="hud-season-eyebrow">
                  <span class="hud-eyebrow is-lime">Season 1 · Now playing</span>
                  <span class="hud-muted">{status}</span>
                </div>
                <h3 class="hud-season-name">{season.name}</h3>
                <p class="hud-season-text">Set up camp before the climb. Keep sleep, food, movement and research steady, week after week.</p>
              </div>
              <div class="hud-season-today">
                <span class="hud-eyebrow">Today</span>
                <span class="hud-big">{done} / {daily.length}</span>
                <span class="hud-muted">{leftLine}</span>
                <button type="button" class="hud-btn is-primary" onClick={() => go('base-camp')}>Open Base Camp</button>
              </div>
            </div>

            <SeasonTrail position={progress.position} waypoints={waypoints} label={trailLabel} youLabel={youLabel} />

            <div class="hud-season-foot">
              <ol class="hud-pills" aria-label="Weeks so far">
                {pills.map((w) => {
                  const text =
                    w.result === 'warmup' ? `Warm-up · ${phase === 'warmup' ? 'in play' : 'done'}`
                      : `Week ${w.number} · ${w.result === 'in_play' ? 'in play' : w.result}`;
                  const tone = w.result === 'warmup' ? (phase === 'warmup' ? 'in_play' : 'done') : w.result;
                  return <li key={w.number} class={`hud-pill is-${tone}`}>{text}</li>;
                })}
              </ol>
              <span class="hud-muted">A stable week moves you to the next waypoint.</span>
            </div>
          </article>

          <article class="hud-card hud-season is-locked">
            <div class="hud-season-lock-head">
              <span class="hud-eyebrow">Season 2 · Locked</span>
              <span class="hud-lock" role="img" aria-label="Locked"><Icon name="lock" size={20} /></span>
            </div>
            <h3 class="hud-season-name is-hidden" aria-label="Name hidden">???</h3>
            <p class="hud-season-text">Revealed when you make camp at your Base Camp goals. While you camp for two weeks, its branches get small warm-up targets.</p>
            <div class="hud-unlock">
              <div class="hud-unlock-bars" aria-hidden="true">
                <div class="hud-segs is-tall" style={{ flex: WAYPOINTS }}>
                  {Array.from({ length: WAYPOINTS }, (_, i) => <span key={i} class={i < waypoints ? 'is-on' : ''} />)}
                </div>
                <div class="hud-segs is-tall is-camp" style={{ flex: CAMP_WEEKS }}>
                  {Array.from({ length: CAMP_WEEKS }, (_, i) => <span key={i} class={i < campWeeks ? 'is-on' : ''} />)}
                </div>
              </div>
              <div class="hud-unlock-text">
                <span>{phase === 'camp' || phase === 'complete' ? `Camping ${campWeeks} of ${CAMP_WEEKS} weeks` : `Waypoint ${waypoints} of ${WAYPOINTS}`}</span>
                <span class="hud-muted">then {CAMP_WEEKS} weeks camping</span>
              </div>
            </div>
          </article>
        </div>
      </section>
    </main>
  );
}
