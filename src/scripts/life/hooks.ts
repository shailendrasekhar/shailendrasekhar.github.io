import { useEffect, useState } from 'preact/hooks';

/**
 * The current time, refreshed every `ms` milliseconds and lined up with the boundary, so a minute clock
 * flips exactly on the minute. It also refreshes when the tab comes back into view, since browsers slow
 * down timers in hidden tabs.
 */
export function useNow(ms: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(tick, ms - (Date.now() % ms) + 5);
    };
    const tick = () => {
      setNow(new Date());
      schedule();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      window.clearTimeout(timer);
      tick();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ms]);
  return now;
}

export type Route = 'home' | 'base-camp' | 'review' | 'money';
const ROUTES: readonly Route[] = ['base-camp', 'review', 'money'];

const routeFromHash = (): Route => {
  const hash = window.location.hash.replace(/^#\/?/, '');
  return (ROUTES as readonly string[]).includes(hash) ? (hash as Route) : 'home';
};

/** Pages live in the URL hash (#base-camp), so the back button and reloads work. */
export function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState(routeFromHash);
  useEffect(() => {
    const sync = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);
  const go = (next: Route) => {
    if (next !== routeFromHash()) {
      if (next === 'home') window.history.pushState(null, '', window.location.pathname + window.location.search);
      else window.location.hash = next;
    }
    setRoute(next);
  };
  return [route, go];
}

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** A single-key shortcut (like L), ignored while typing or while a dialog is open. */
export function useShortcut(key: string, handler: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== key || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditable(event.target) || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      handler();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [key, handler]);
}
