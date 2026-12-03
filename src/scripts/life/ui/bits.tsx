import type { ComponentChildren } from 'preact';
import { weekdayName, type Day } from '../days';
import type { CellState } from '../season';

const PATHS = {
  health: 'M12 20.5s-7.5-4.6-7.5-10.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.5c0 5.8-7.5 10.4-7.5 10.4z',
  research: 'M9.5 3h5 M10.5 3v6.2L5.3 18.3A1.8 1.8 0 0 0 6.9 21h10.2a1.8 1.8 0 0 0 1.6-2.7L13.5 9.2V3 M7.6 15h8.8',
  money: 'M7 4.5h10 M7 9h10 M10 4.5c3.3 0 5 1.6 5 4.5s-1.9 4.5-5 4.5H7.5l7 6.5',
  startup: 'M3.5 16.5l5.5-5.5 4 4 7.5-7.5 M14.5 7.5h6v6',
  learning: 'M3 5.5h6a3 3 0 0 1 3 3v11a2.5 2.5 0 0 0-2.5-2.5H3z M21 5.5h-6a3 3 0 0 0-3 3v11a2.5 2.5 0 0 1 2.5-2.5H21z',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20a6.5 6.5 0 0 1 13 0 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18.5 14.2a6.5 6.5 0 0 1 3 5.8',
  play: 'M7.5 6h9a4.5 4.5 0 0 1 4.4 3.6l.8 4.4a2.8 2.8 0 0 1-5 2.2L15.2 15H8.8l-1.5 1.2a2.8 2.8 0 0 1-5-2.2l.8-4.4A4.5 4.5 0 0 1 7.5 6z M8 9.5v3 M6.5 11h3 M15.5 10h.01 M17.5 12h.01',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  flame: 'M12 21.5c3.9 0 6.5-2.6 6.5-6.2 0-3.2-2.1-5.2-3.2-8-.6 1.9-1.6 2.9-3 3.4.4-2.9-.9-5.7-3.3-8.2.2 4.2-4.5 6.8-4.5 12.8 0 3.6 3.1 6.2 7.5 6.2z',
  lock: 'M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-7A1.5 1.5 0 0 1 6.5 11z M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  back: 'M15 5l-7 7 7 7',
  calendar: 'M4 6.5h16v13.5H4z M4 10.5h16 M8.5 3.5v5 M15.5 3.5v5',
  download: 'M12 4v11 M7.5 10.5L12 15l4.5-4.5 M4.5 19.5h15',
  tent: 'M3 20h18 M12 4L4 20 M12 4l8 16 M12 13l-3 7 M12 13l3 7',
  pencil: 'M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4',
  close: 'M6 6l12 12 M18 6L6 18',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  timer: 'M12 8v5l3 2 M9 2.5h6 M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, class: className, stroke = 1.9 }: { name: IconName; size?: number; class?: string; stroke?: number }) {
  return (
    <svg class={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Branch keys double as icon names. */
export const branchIcon = (branch: string): IconName => (branch in PATHS ? (branch as IconName) : 'play');

export const Kbd = ({ children }: { children: ComponentChildren }) => <kbd class="hud-kbd">{children}</kbd>;

export function SectionHead({ id, title, aside, num }: { id: string; title: string; aside?: ComponentChildren; num?: number }) {
  return (
    <div class={`hud-section-head${num ? ' is-numbered' : ''}`}>
      <div class="hud-section-title">
        {num != null && <span class="hud-num" aria-hidden="true">{num}</span>}
        <h2 id={id}>{title}</h2>
      </div>
      {aside && <div class="hud-section-aside">{aside}</div>}
    </div>
  );
}

/** A bar of segments: `have` filled out of `need`. */
export function Segments({ have, need, label }: { have: number; need: number; label?: string }) {
  return (
    <div class="hud-segs" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      {Array.from({ length: Math.max(need, 1) }, (_, i) => <span key={i} class={i < have ? 'is-on' : ''} />)}
    </div>
  );
}

const SAID: Record<CellState, string> = {
  met: 'met', miss: 'missed', today: 'not logged yet', future: 'still to come', off: 'day off', none: 'nothing', outside: 'before the season',
};

/** A row of day squares (M T W T F S S) for one target. */
export function DaySquares({ cells }: { cells: { day: Day; state: CellState }[] }) {
  const label = cells.map((c) => `${weekdayName(c.day)} ${SAID[c.state]}`).join(', ');
  return (
    <div class="hud-days" role="img" aria-label={label}>
      {cells.map((c) => (
        <span key={c.day} class={`hud-day is-${c.state}`} aria-hidden="true">{weekdayName(c.day).charAt(0)}</span>
      ))}
    </div>
  );
}

export function Stability({ bars }: { bars: { name: string; have: number; need: number }[] }) {
  return (
    <div class="hud-bars">
      {bars.map((b) => (
        <div class="hud-bar" key={b.name}>
          <div class="hud-bar-head">
            <span class="hud-bar-name">{b.name}</span>
            <span class={`hud-bar-count${b.have >= b.need ? ' is-full' : ''}`}>{b.have} / {b.need}</span>
          </div>
          <Segments have={b.have} need={b.need} />
        </div>
      ))}
    </div>
  );
}

export const VisuallyHidden = ({ children }: { children: ComponentChildren }) => <span class="hud-sr">{children}</span>;
