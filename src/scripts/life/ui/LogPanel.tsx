import { useRef, useState } from 'preact/hooks';
import { addDays, daysBetween, eachDay, formatDay, formatRange, type Day } from '../days';
import { BRANCHES, SIZES, XP, branchName, formatInr, parseAmount, parseMinutes, sizeForMinutes, suggestBranch } from '../rules';
import type { NoteKind, Size } from '../types';
import { Icon, Kbd, branchIcon } from './bits';
import { Dialog } from './Dialog';
import { attempt, useGame, type LogTab } from './game';

const TABS: { key: LogTab; label: string }[] = [
  { key: 'did', label: 'Did something' },
  { key: 'spent', label: 'Spent' },
  { key: 'received', label: 'Received' },
  { key: 'note', label: 'Note or plan' },
];

const EXPENSE_CATEGORIES = ['Food', 'Groceries', 'Transport', 'Rent & bills', 'Phone & internet', 'Shopping', 'Health', 'Education', 'Fun', 'Other'];
const INCOME_CATEGORIES = ['Stipend', 'Salary', 'Freelance', 'Gift', 'Refund', 'Other'];

function When({ day, onChange }: { day: Day; onChange: (day: Day) => void }) {
  const { today } = useGame();
  const yesterday = addDays(today, -1);
  const other = day !== today && day !== yesterday;
  return (
    <div class="hud-field-row" role="radiogroup" aria-label="When">
      <span class="hud-field-label">When</span>
      <button type="button" role="radio" aria-checked={day === today} class={`hud-choice${day === today ? ' is-on' : ''}`} onClick={() => onChange(today)}>
        Today · {formatDay(today)}
      </button>
      <button type="button" role="radio" aria-checked={day === yesterday} class={`hud-choice${day === yesterday ? ' is-on' : ''}`} onClick={() => onChange(yesterday)}>
        Yesterday
      </button>
      <label class={`hud-choice is-date${other ? ' is-on' : ''}`}>
        <Icon name="calendar" size={15} />
        <span class="hud-sr">Pick a date</span>
        <input type="date" max={today} value={other ? day : ''} onChange={(e) => e.currentTarget.value && onChange(e.currentTarget.value)} />
      </label>
    </div>
  );
}

function DidSomething() {
  const { data, today, actions } = useGame();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [chosenBranch, setChosenBranch] = useState<string | null>(null);
  const [chosenSize, setChosenSize] = useState<Size | null>(null);
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const [needBranch, setNeedBranch] = useState(false);

  const suggested = suggestBranch(title);
  const branch = chosenBranch ?? suggested;
  const minutes = parseMinutes(title);
  const suggestedSize = minutes ? sizeForMinutes(minutes) : null;
  const size: Size = chosenSize ?? suggestedSize ?? 's';
  const logs = data.freeLogs.filter((l) => l.day === day).slice().reverse();

  const submit = async (event: Event) => {
    event.preventDefault();
    if (!title.trim() || busy) return;
    if (!branch) {
      setNeedBranch(true);
      return;
    }
    setBusy(true);
    const ok = await attempt(() => actions.addFreeLog(day, branch, size, title.trim()));
    setBusy(false);
    if (ok) {
      setTitle('');
      setChosenBranch(null);
      setChosenSize(null);
      setNeedBranch(false);
      input.current?.focus();
    }
  };

  return (
    <form class="hud-log-form" onSubmit={(e) => void submit(e)}>
      <div class="hud-log-body">
        <label class="hud-field">
          <span class="hud-field-label">What did you do?</span>
          <input ref={input} type="text" class="hud-input is-big" maxLength={200} required autoFocus
            placeholder="Guitar practice, 45 min" value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
          {minutes != null && <span class="hud-field-hint">A time in the text is kept too: {minutes} min.</span>}
        </label>

        <div class="hud-field" role="radiogroup" aria-labelledby="log-branch">
          <div class="hud-field-head">
            <span class="hud-field-label" id="log-branch">Branch</span>
            {suggested && <span class="hud-field-hint">Suggested from what you typed</span>}
            {needBranch && !branch && <span class="hud-field-hint is-warn">Pick a branch</span>}
          </div>
          <div class="hud-choices">
            {BRANCHES.map((b) => (
              <button type="button" role="radio" key={b.key} aria-checked={branch === b.key}
                class={`hud-choice is-pill${branch === b.key ? ' is-on' : ''}`} onClick={() => setChosenBranch(b.key)}>
                <Icon name={branchIcon(b.key)} size={16} />
                {b.name}
                {suggested === b.key && <span class="hud-tag">Suggested</span>}
              </button>
            ))}
          </div>
          <span class="hud-field-hint">XP goes to this branch on your wheel. Base Camp targets are logged on the Base Camp page.</span>
        </div>

        <div class="hud-field" role="radiogroup" aria-labelledby="log-size">
          <span class="hud-field-label" id="log-size">How big?</span>
          <div class="hud-sizes">
            {SIZES.map((s) => (
              <button type="button" role="radio" key={s.key} aria-checked={size === s.key}
                class={`hud-size${size === s.key ? ' is-on' : ''}`} onClick={() => setChosenSize(s.key)}>
                <span class="hud-size-head">
                  <span>{s.label}</span>
                  <strong>+{XP.freeLog[s.key]}</strong>
                </span>
                <span class="hud-size-desc">{s.desc}</span>
                {!chosenSize && suggestedSize === s.key && <span class="hud-size-note">Suggested from {minutes} min</span>}
              </button>
            ))}
          </div>
        </div>

        <When day={day} onChange={setDay} />
      </div>

      {logs.length > 0 && (
        <div class="hud-log-list">
          <span class="hud-eyebrow">{day === today ? 'Logged today' : `Logged on ${formatDay(day)}`}</span>
          <ul>
            {logs.map((l) => (
              <li key={l.id}>
                <span class="hud-log-time">{new Date(l.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                <span class="hud-log-what">{l.title} <span class="hud-chip-branch">{branchName(l.branch)}</span></span>
                <strong class="hud-lime">+{XP.freeLog[l.size as Size]}</strong>
                <button type="button" class="hud-link" onClick={() => void attempt(() => actions.deleteFreeLog(l.id))}>Remove</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div class="hud-log-foot">
        <span class="hud-muted"><Kbd>Enter</Kbd> to log · <Kbd>Esc</Kbd> to close</span>
        <button type="submit" class="hud-btn is-primary" disabled={busy || !title.trim()}>Log it · +{XP.freeLog[size]} XP</button>
      </div>
    </form>
  );
}

function MoneyEntry({ kind }: { kind: 'expense' | 'income' }) {
  const { data, today, actions, go } = useGame();
  const accounts = data.accounts.filter((a) => !a.archived);
  const categories = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const input = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [account, setAccount] = useState(accounts[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);

  if (!accounts.length) {
    return (
      <div class="hud-log-body">
        <p>Add the places your money sits first, such as your bank account and cash.</p>
        <button type="button" class="hud-btn is-outline" onClick={() => go('money')}>Open money and accounts</button>
      </div>
    );
  }

  const value = parseAmount(amount);
  const entries = data.transactions.filter((t) => t.day === day && (t.kind === 'expense' || t.kind === 'income')).slice().reverse();

  const submit = async (event: Event) => {
    event.preventDefault();
    if (!(value > 0) || busy) return;
    setBusy(true);
    const ok = await attempt(() => actions.addTransaction({
      day, kind, amount: value, account_id: account, to_account_id: null, category, note: note.trim() || null,
    }));
    setBusy(false);
    if (ok) {
      setAmount('');
      setNote('');
      input.current?.focus();
    }
  };

  return (
    <form class="hud-log-form" onSubmit={(e) => void submit(e)}>
      <div class="hud-log-body">
        <div class="hud-money-fields">
          <label class="hud-field">
            <span class="hud-field-label">{kind === 'expense' ? 'How much did you spend?' : 'How much came in?'}</span>
            <span class="hud-amount">
              <span aria-hidden="true">₹</span>
              <input ref={input} type="text" inputMode="decimal" class="hud-input is-big" required autoFocus placeholder="0"
                aria-label="Amount in rupees" value={amount} onInput={(e) => setAmount(e.currentTarget.value)} />
            </span>
          </label>
          <label class="hud-field">
            <span class="hud-field-label">{kind === 'expense' ? 'Paid from' : 'Into'}</span>
            <select class="hud-select is-big" value={account} onChange={(e) => setAccount(e.currentTarget.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        </div>
        <div class="hud-field" role="radiogroup" aria-labelledby="log-category">
          <span class="hud-field-label" id="log-category">Category</span>
          <div class="hud-choices">
            {categories.map((c) => (
              <button type="button" role="radio" key={c} aria-checked={category === c} class={`hud-choice is-pill${category === c ? ' is-on' : ''}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
        <label class="hud-field">
          <span class="hud-field-label">Note (optional)</span>
          <input type="text" class="hud-input" maxLength={200} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        </label>
        <When day={day} onChange={setDay} />
      </div>

      {entries.length > 0 && (
        <div class="hud-log-list">
          <span class="hud-eyebrow">{day === today ? 'Money today' : `Money on ${formatDay(day)}`}</span>
          <ul>
            {entries.map((t) => (
              <li key={t.id}>
                <span class={`hud-log-amount ${t.kind === 'expense' ? 'is-out' : 'is-in'}`}>{t.kind === 'expense' ? '−' : '+'}{formatInr(Number(t.amount), true)}</span>
                <span class="hud-log-what">{t.category}{t.note && <span class="hud-muted"> · {t.note}</span>}</span>
                <button type="button" class="hud-link" onClick={() => void attempt(() => actions.deleteTransaction(t.id))}>Remove</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div class="hud-log-foot">
        <span class="hud-muted"><Kbd>Enter</Kbd> to log · <Kbd>Esc</Kbd> to close</span>
        <button type="submit" class="hud-btn is-primary" disabled={busy || !(value > 0)}>
          Log it{value > 0 ? ` · ${formatInr(value, true)}` : ''}
        </button>
      </div>
    </form>
  );
}

function NoteOrPlan() {
  const { data, today, actions } = useGame();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<NoteKind>('plan');
  const [title, setTitle] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [daysOff, setDaysOff] = useState(false);
  const [busy, setBusy] = useState(false);

  const end = to && to >= from ? to : from;
  const span = from ? daysBetween(from, end) + 1 : 0;
  const upcoming = data.notes
    .filter((n) => n.kind === 'plan' && !n.done_at && (!n.starts_on || (n.ends_on ?? n.starts_on) >= today))
    .sort((a, b) => (a.starts_on ?? '9999').localeCompare(b.starts_on ?? '9999'));
  const ideas = data.notes.filter((n) => n.kind !== 'plan' && !n.done_at).slice(-6).reverse();
  const offDays = new Set(data.daysOff.map((d) => d.day));

  const submit = async (event: Event) => {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    const isPlan = kind === 'plan';
    const ok = await attempt(() => actions.addNote({
      kind, title: title.trim(), starts_on: isPlan && from ? from : null, ends_on: isPlan && from && end !== from ? end : null,
    }, isPlan && !!from && daysOff));
    setBusy(false);
    if (ok) {
      setTitle('');
      setFrom('');
      setTo('');
      setDaysOff(false);
      input.current?.focus();
    }
  };

  return (
    <form class="hud-log-form" onSubmit={(e) => void submit(e)}>
      <div class="hud-log-body">
        <div class="hud-seg" role="radiogroup" aria-label="Kind">
          {(['plan', 'idea', 'note'] as NoteKind[]).map((k) => (
            <button type="button" role="radio" key={k} aria-checked={kind === k} class={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>
              {k === 'plan' ? 'Plan' : k === 'idea' ? 'Idea' : 'Note'}
            </button>
          ))}
        </div>
        <label class="hud-field">
          <span class="hud-field-label">{kind === 'plan' ? "What's the plan?" : kind === 'idea' ? "What's the idea?" : 'Note'}</span>
          <input ref={input} type="text" class="hud-input is-big" maxLength={300} required autoFocus
            placeholder={kind === 'plan' ? 'Trip home, conference, demo day…' : kind === 'idea' ? 'Something to try or build' : 'Anything worth keeping'}
            value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
        </label>
        {kind === 'plan' && (
          <>
            <div class="hud-two">
              <label class="hud-field">
                <span class="hud-field-label">From</span>
                <input type="date" class="hud-input" value={from} onInput={(e) => setFrom(e.currentTarget.value)} />
              </label>
              <label class="hud-field">
                <span class="hud-field-label">To (optional)</span>
                <input type="date" class="hud-input" min={from || undefined} value={to} onInput={(e) => setTo(e.currentTarget.value)} />
              </label>
            </div>
            {from && (
              <label class={`hud-offcheck${daysOff ? ' is-on' : ''}`}>
                <input type="checkbox" checked={daysOff} onChange={(e) => setDaysOff(e.currentTarget.checked)} />
                <span>
                  <strong>Mark {span === 1 ? 'this day' : `these ${span} days`} as days off</strong>
                  <span>They won't count against a stable week. You can change them in the Sunday review.</span>
                </span>
              </label>
            )}
            <p class="hud-field-hint">Plans don't earn XP. When the day comes, log what you did with + Log.</p>
          </>
        )}
      </div>

      {(upcoming.length > 0 || ideas.length > 0) && (
        <div class="hud-log-list">
          {upcoming.length > 0 && (
            <>
              <span class="hud-eyebrow">Coming up</span>
              <ul>
                {upcoming.map((n) => {
                  const days = n.starts_on ? eachDay(n.starts_on, n.ends_on ?? n.starts_on) : [];
                  const off = days.filter((d) => offDays.has(d)).length;
                  return (
                    <li key={n.id}>
                      <span class="hud-log-what">
                        {n.title}
                        {n.starts_on && <span class="hud-muted"> · {n.ends_on ? formatRange(n.starts_on, n.ends_on) : formatDay(n.starts_on)}</span>}
                      </span>
                      {off > 0 && <span class="hud-tag is-amber">{off} {off === 1 ? 'day' : 'days'} off</span>}
                      <button type="button" class="hud-link" onClick={() => void attempt(() => actions.deleteNote(n.id))}>Remove</button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {ideas.length > 0 && (
            <>
              <span class="hud-eyebrow">Ideas and notes</span>
              <ul>
                {ideas.map((n) => (
                  <li key={n.id}>
                    <span class="hud-log-what">{n.title} <span class="hud-chip-branch">{n.kind}</span></span>
                    <button type="button" class="hud-link" onClick={() => void attempt(() => actions.deleteNote(n.id))}>Remove</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div class="hud-log-foot">
        <span class="hud-muted"><Kbd>Enter</Kbd> to save · <Kbd>Esc</Kbd> to close</span>
        <button type="submit" class="hud-btn is-primary" disabled={busy || !title.trim()}>Save {kind}</button>
      </div>
    </form>
  );
}

export function LogPanel({ initialTab, onClose }: { initialTab: LogTab; onClose: () => void }) {
  const [tab, setTab] = useState<LogTab>(initialTab);
  return (
    <Dialog labelledBy="log-h" onClose={onClose} wide>
      <div class="hud-log-head">
        <h2 id="log-h" class="hud-log-title">+ Log</h2>
        <span class="hud-muted"><Kbd>Esc</Kbd> close</span>
      </div>
      <div class="hud-tabs" role="tablist" aria-label="What to log">
        {TABS.map((t) => (
          <button type="button" role="tab" key={t.key} id={`log-tab-${t.key}`} aria-selected={tab === t.key} aria-controls="log-tabpanel"
            class={tab === t.key ? 'is-on' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <div id="log-tabpanel" role="tabpanel" aria-labelledby={`log-tab-${tab}`}>
        {tab === 'did' && <DidSomething />}
        {tab === 'spent' && <MoneyEntry key="spent" kind="expense" />}
        {tab === 'received' && <MoneyEntry key="received" kind="income" />}
        {tab === 'note' && <NoteOrPlan />}
      </div>
    </Dialog>
  );
}
