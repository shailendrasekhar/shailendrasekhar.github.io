import { useEffect, useRef, useState } from 'preact/hooks';
import { clockTime, formatDay, formatElapsed, greeting } from '../days';
import { useNow, type Route } from '../hooks';
import { branchName, formatInr, formatSigned, levelTitle, netOn, overallThreshold } from '../rules';
import { Icon, Kbd } from './bits';
import { useGame } from './game';

export interface Crumb {
  label: string;
  route?: Route;
}

/** The time of day, flipping on the minute, with a blinking colon so it reads as live. */
export function LiveClock() {
  const now = useNow(60_000);
  const [h, m] = clockTime(now).split(':');
  return (
    <time class="hud-clock" dateTime={now.toISOString()}>
      {h}<span class="hud-colon">:</span>{m}
    </time>
  );
}

function Greeting() {
  const now = useNow(60_000);
  return <>{greeting(now)}</>;
}

function TimerChip() {
  const { running, go } = useGame();
  const now = useNow(1000);
  if (!running) return null;
  return (
    <button type="button" class="hud-timer" onClick={() => go('base-camp')} aria-label={`${branchName(running.branch)} timer running. Open Base Camp.`}>
      <span class="hud-pulse-dot" aria-hidden="true"><span /></span>
      {branchName(running.branch)} · {formatElapsed(now.getTime() - new Date(running.started_at).getTime())}
    </button>
  );
}

function Menu() {
  const { account, go } = useGame();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(account.lastBackup());
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const backup = async () => {
    setBusy(true);
    setStatus('Preparing the backup…');
    try {
      setStatus(await account.backup());
    } catch (error) {
      setStatus(`Backup failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    } finally {
      setBusy(false);
    }
  };

  const signOut = async (everywhere: boolean) => {
    if (everywhere && !window.confirm('Sign out on every device? Each one will need a new email link to get back in.')) return;
    setBusy(true);
    try {
      await (everywhere ? account.signOutEverywhere() : account.signOut());
    } catch (error) {
      setStatus(`Couldn't sign out: ${error instanceof Error ? error.message : 'unknown error'}`);
      setBusy(false);
    }
  };

  return (
    <div class="hud-menu" ref={ref}>
      <button type="button" class="hud-icon-btn" aria-expanded={open} aria-haspopup="true" aria-label="Account and backup" onClick={() => setOpen(!open)}>
        <Icon name="more" size={22} stroke={3} />
      </button>
      {open && (
        <div class="hud-menu-panel">
          <button type="button" class="hud-menu-item" onClick={() => { setOpen(false); go('money'); }}>Money and accounts</button>
          <button type="button" class="hud-menu-item" disabled={busy} onClick={() => void backup()}>
            <Icon name="download" size={16} /> Download backup
          </button>
          {status && <p class="hud-menu-status" role="status">{status}</p>}
          <hr />
          <button type="button" class="hud-menu-item" disabled={busy} onClick={() => void signOut(false)}>Sign out</button>
          <button type="button" class="hud-menu-item is-quiet" disabled={busy} onClick={() => void signOut(true)}>Sign out on every device</button>
        </div>
      )}
    </div>
  );
}

export function Hud({ crumbs }: { crumbs: Crumb[] }) {
  const { data, today, progress, xp, level, money, go, openLog } = useGame();
  const net = netOn(data, today);
  const weekLabel = progress.week.number === 0 ? 'Warm-up' : `Week ${progress.week.number}`;
  const next = overallThreshold(level.level + 1);

  return (
    <header class="hud-top">
      <div class="hud-top-in">
        <div class="hud-level">
          <div class="hud-level-badge" aria-hidden="true">
            <span>LV</span>
            <strong>{level.level}</strong>
          </div>
          <div class="hud-level-meta">
            <div class="hud-level-line">
              <span class="hud-level-title">Level {level.level} · {levelTitle(level.level)}</span>
              <span>{xp.total} / {next} XP</span>
            </div>
            <div class="hud-meter" aria-hidden="true"><span style={{ width: `${(level.into / level.span) * 100}%` }} /></div>
          </div>
        </div>

        <div class="hud-place">
          {crumbs.length ? (
            <>
              <nav aria-label="Breadcrumb" class="hud-crumbs">
                <button type="button" class="hud-crumb" onClick={() => go('home')}>
                  <Icon name="back" size={16} stroke={2} /> Home
                </button>
                {crumbs.map((c, i) => (
                  <span class="hud-crumb-part" key={c.label}>
                    <span class="hud-crumb-sep" aria-hidden="true">/</span>
                    {c.route && i < crumbs.length - 1 ? (
                      <button type="button" class="hud-crumb" onClick={() => go(c.route!)}>{c.label}</button>
                    ) : (
                      <span class="hud-crumb is-current" aria-current="page">{c.label}</span>
                    )}
                  </span>
                ))}
              </nav>
              <p class="hud-date">
                {formatDay(today)} <span class="hud-date-rest">· <LiveClock /> · {weekLabel}</span>
              </p>
            </>
          ) : (
            <p class="hud-greet">
              <Greeting /> · {formatDay(today)} · <LiveClock /> · {weekLabel}
            </p>
          )}
        </div>

        <TimerChip />

        <button type="button" class="hud-log-btn" onClick={() => openLog()}>
          + Log <Kbd>L</Kbd>
        </button>

        <button type="button" class="hud-money" onClick={() => go('money')} aria-label={`Money in hand ${formatInr(money.inHand)}. Open money and accounts.`}>
          <span class="hud-money-line">
            <span class={`hud-money-net${net < 0 ? ' is-out' : net > 0 ? ' is-in' : ''}`}>{formatSigned(net)} today</span>
            <span class="hud-money-amount">{formatInr(money.inHand)}</span>
          </span>
          <span class="hud-money-note">
            In hand · {money.runwayDays == null ? 'runway after a week of tracking' : money.runwayDays === Infinity ? 'no spending yet' : `${money.runwayDays} days runway`}
          </span>
        </button>

        <Menu />
      </div>
    </header>
  );
}
