import { useState } from 'preact/hooks';
import type { SeasonSetup } from '../db';
import { addDays, daysBetween, formatDay, timeToDayMinutes, type Day } from '../days';
import { parseAmount } from '../rules';
import { SEASON_ONE, firstWeekFor } from '../season';

interface AccountDraft {
  name: string;
  balance: string;
}

/** First run: set the season goals and where money sits. Nothing else works until this is done. */
export function Setup({ today, onStart }: { today: Day; onStart: (setup: SeasonSetup) => Promise<void> }) {
  const firstWeek = firstWeekFor(today);
  const warmupDays = daysBetween(today, firstWeek);
  const [wake, setWake] = useState('');
  const [wakeDays, setWakeDays] = useState('5');
  const [meal, setMeal] = useState('');
  const [mealDays, setMealDays] = useState('5');
  const [exercise, setExercise] = useState('3');
  const [hours, setHours] = useState('');
  const [researchDays, setResearchDays] = useState('5');
  const [moneyDays, setMoneyDays] = useState('7');
  const [accounts, setAccounts] = useState<AccountDraft[]>([{ name: 'Bank', balance: '' }, { name: 'Cash', balance: '' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const days = (raw: string) => Math.round(Number(raw));
  const validDays = (raw: string) => days(raw) >= 1 && days(raw) <= 7;

  const submit = async (event: Event) => {
    event.preventDefault();
    const hoursValue = Number(hours);
    const named = accounts.filter((a) => a.name.trim());
    if (![wakeDays, mealDays, exercise, researchDays, moneyDays].every(validDays)) return setError('Days and sessions a week must be between 1 and 7.');
    if (!(hoursValue >= 0.5 && hoursValue <= 12)) return setError('Deep work a day must be between 30 minutes and 12 hours.');
    if (!named.length) return setError('Add at least one account, even if it is just cash.');
    if (named.some((a) => a.balance.trim() && !Number.isFinite(parseAmount(a.balance)))) return setError('Balances must be numbers.');
    setError('');
    setBusy(true);
    try {
      await onStart({
        name: SEASON_ONE,
        startsOn: today,
        firstWeekOn: firstWeek,
        targets: [
          { kind: 'wake_by', branch: 'health', season_goal: timeToDayMinutes(wake), season_count: days(wakeDays), sort: 1 },
          { kind: 'meal_by', branch: 'health', season_goal: timeToDayMinutes(meal), season_count: days(mealDays), sort: 2 },
          { kind: 'exercise', branch: 'health', season_goal: null, season_count: days(exercise), sort: 3 },
          { kind: 'deep_work', branch: 'research', season_goal: hoursValue, season_count: days(researchDays), sort: 4 },
          { kind: 'money_log', branch: 'money', season_goal: null, season_count: days(moneyDays), sort: 5 },
        ],
        accounts: named.map((a) => ({ name: a.name.trim(), balance: a.balance.trim() ? parseAmount(a.balance) : 0 })),
      });
    } catch {
      setBusy(false);
    }
  };

  const setAccount = (i: number, patch: Partial<AccountDraft>) => setAccounts(accounts.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const dayInput = (value: string, set: (v: string) => void, label: string) => (
    <input type="number" class="hud-input is-tiny" min={1} max={7} step={1} required aria-label={label} value={value} onInput={(e) => set(e.currentTarget.value)} />
  );

  return (
    <main class="hud-main is-narrow">
      <section class="hud-review-hero" aria-labelledby="setup-h">
        <div>
          <p class="hud-eyebrow is-lime">Season 1 · {SEASON_ONE}</p>
          <h1 id="setup-h" class="hud-h1 is-xl">Set up camp.</h1>
          <p class="hud-lead">
            The warm-up starts today, {formatDay(today)}, and runs {warmupDays} days to {formatDay(addDays(firstWeek, -1))}. Just log during the warm-up: no targets yet.
            On {formatDay(addDays(firstWeek, -1))}, the Sunday review sets your first week goals from those days, and each stable week after steps them toward the season goals you set here.
          </p>
        </div>
      </section>

      <form class="hud-setup" onSubmit={(e) => void submit(e)}>
        <section class="hud-section" aria-labelledby="goals-h">
          <div class="hud-section-head"><div class="hud-section-title"><h2 id="goals-h">Season goals · where you want to be</h2></div></div>
          <div class="hud-card hud-review-card">
            <div class="hud-setup-row">
              <span class="hud-row-title">Wake by</span>
              <span class="hud-setup-inputs">
                <input type="time" class="hud-input is-small" required aria-label="Wake-up goal" value={wake} onInput={(e) => setWake(e.currentTarget.value)} />
                on {dayInput(wakeDays, setWakeDays, 'Days a week to wake by then')} days a week
              </span>
            </div>
            <div class="hud-setup-row">
              <span class="hud-row-title">Last meal by</span>
              <span class="hud-setup-inputs">
                <input type="time" class="hud-input is-small" required aria-label="Last meal goal" value={meal} onInput={(e) => setMeal(e.currentTarget.value)} />
                on {dayInput(mealDays, setMealDays, 'Days a week to finish eating by then')} days a week
              </span>
            </div>
            <div class="hud-setup-row">
              <span class="hud-row-title">Exercise</span>
              <span class="hud-setup-inputs">{dayInput(exercise, setExercise, 'Exercise sessions a week')} sessions a week</span>
            </div>
            <div class="hud-setup-row">
              <span class="hud-row-title">Research deep work</span>
              <span class="hud-setup-inputs">
                <input type="number" class="hud-input is-tiny" min={0.5} max={12} step={0.5} required aria-label="Hours of research deep work a day" value={hours} onInput={(e) => setHours(e.currentTarget.value)} />
                hours a day, on {dayInput(researchDays, setResearchDays, 'Days a week of research deep work')} days a week
              </span>
            </div>
            <div class="hud-setup-row">
              <span class="hud-row-title">Log money</span>
              <span class="hud-setup-inputs">on {dayInput(moneyDays, setMoneyDays, 'Days a week to log money')} days a week</span>
            </div>
            <p class="hud-field-hint">You can change any season goal later in the Sunday review.</p>
          </div>
        </section>

        <section class="hud-section" aria-labelledby="acc-h">
          <div class="hud-section-head"><div class="hud-section-title"><h2 id="acc-h">Where your money sits</h2></div></div>
          <div class="hud-card hud-review-card">
            {accounts.map((a, i) => (
              <div class="hud-inline is-spread" key={i}>
                <input type="text" class="hud-input" maxLength={60} placeholder="Account name" aria-label={`Account ${i + 1} name`} value={a.name} onInput={(e) => setAccount(i, { name: e.currentTarget.value })} />
                <input type="text" inputMode="decimal" class="hud-input is-small" placeholder="₹ balance now" aria-label={`Account ${i + 1} balance in rupees`} value={a.balance} onInput={(e) => setAccount(i, { balance: e.currentTarget.value })} />
                {accounts.length > 1 && <button type="button" class="hud-link" onClick={() => setAccounts(accounts.filter((_, j) => j !== i))}>Remove</button>}
              </div>
            ))}
            <button type="button" class="hud-link" onClick={() => setAccounts([...accounts, { name: '', balance: '' }])}>+ Add another account</button>
          </div>
        </section>

        {error && <p class="hud-banner is-bad" role="alert">{error}</p>}
        <div class="hud-setup-go">
          <button type="submit" class="hud-btn is-primary is-lg" disabled={busy}>Start the warm-up</button>
        </div>
      </form>
    </main>
  );
}
