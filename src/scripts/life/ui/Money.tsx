import { useState } from 'preact/hooks';
import { addDays, formatDay } from '../days';
import { formatInr, parseAmount } from '../rules';
import type { Account, Transaction } from '../types';
import { Icon, Kbd, SectionHead } from './bits';
import { attempt, useGame } from './game';

/** How an entry changes the money in hand: transfers only move it between accounts. */
function sign(t: Transaction): string {
  if (t.kind === 'expense') return '−';
  if (t.kind === 'income') return '+';
  if (t.kind === 'adjustment') return Number(t.amount) < 0 ? '−' : '+';
  return '';
}

function AccountRow({ account, balance }: { account: Account; balance: number }) {
  const { actions } = useGame();
  const [matching, setMatching] = useState(false);
  const [actual, setActual] = useState('');

  const submit = async (event: Event) => {
    event.preventDefault();
    const value = parseAmount(actual);
    if (!Number.isFinite(value)) return;
    if (await attempt(() => actions.matchBank(account.id, value))) {
      setMatching(false);
      setActual('');
    }
  };

  return (
    <li class="hud-account">
      <span class="hud-row-title">{account.name}</span>
      <span class="hud-account-balance">{formatInr(balance, true)}</span>
      {matching ? (
        <form class="hud-inline" onSubmit={(e) => void submit(e)}>
          <input type="text" inputMode="decimal" class="hud-input is-small" required autoFocus placeholder="What your bank shows"
            aria-label={`Actual balance of ${account.name}`} value={actual} onInput={(e) => setActual(e.currentTarget.value)} />
          <button type="submit" class="hud-btn is-small">Save</button>
          <button type="button" class="hud-link" onClick={() => setMatching(false)}>Cancel</button>
        </form>
      ) : (
        <button type="button" class="hud-link" onClick={() => setMatching(true)}>Match my bank</button>
      )}
    </li>
  );
}

function AddAccount() {
  const { actions } = useGame();
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const submit = async (event: Event) => {
    event.preventDefault();
    const value = balance.trim() === '' ? 0 : parseAmount(balance);
    if (!name.trim() || !Number.isFinite(value)) return;
    if (await attempt(() => actions.addAccount(name.trim(), value))) {
      setName('');
      setBalance('');
    }
  };
  return (
    <form class="hud-inline is-spread" onSubmit={(e) => void submit(e)}>
      <input type="text" class="hud-input" required maxLength={60} placeholder="Account name: Bank, Cash, UPI wallet…" aria-label="Account name" value={name} onInput={(e) => setName(e.currentTarget.value)} />
      <input type="text" inputMode="decimal" class="hud-input is-small" placeholder="Balance now" aria-label="Balance now in rupees" value={balance} onInput={(e) => setBalance(e.currentTarget.value)} />
      <button type="submit" class="hud-btn is-outline">Add account</button>
    </form>
  );
}

function MoveMoney({ accounts }: { accounts: Account[] }) {
  const { today, actions } = useGame();
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState(accounts[0]?.id ?? '');
  const [to, setTo] = useState(accounts[1]?.id ?? '');
  const [note, setNote] = useState('');
  const value = parseAmount(amount);
  const valid = value > 0 && from && to && from !== to;

  const submit = async (event: Event) => {
    event.preventDefault();
    if (!valid) return;
    if (await attempt(() => actions.addTransaction({ day: today, kind: 'transfer', amount: value, account_id: from, to_account_id: to, category: null, note: note.trim() || null }))) {
      setAmount('');
      setNote('');
    }
  };

  return (
    <form class="hud-inline is-spread" onSubmit={(e) => void submit(e)}>
      <input type="text" inputMode="decimal" class="hud-input is-small" required placeholder="₹ amount" aria-label="Amount to move in rupees" value={amount} onInput={(e) => setAmount(e.currentTarget.value)} />
      <select class="hud-select" aria-label="From" value={from} onChange={(e) => setFrom(e.currentTarget.value)}>
        {accounts.map((a) => <option key={a.id} value={a.id}>From {a.name}</option>)}
      </select>
      <select class="hud-select" aria-label="To" value={to} onChange={(e) => setTo(e.currentTarget.value)}>
        <option value="" disabled>To…</option>
        {accounts.filter((a) => a.id !== from).map((a) => <option key={a.id} value={a.id}>To {a.name}</option>)}
      </select>
      <input type="text" class="hud-input" maxLength={200} placeholder="Note (optional)" aria-label="Note" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      <button type="submit" class="hud-btn is-outline" disabled={!valid}>Move</button>
    </form>
  );
}

export function MoneyPage() {
  const { data, money, today, actions, openLog } = useGame();
  const open = data.accounts.filter((a) => !a.archived);
  const name = (id: string | null) => data.accounts.find((a) => a.id === id)?.name ?? '?';
  const since = addDays(today, -29);
  const recent = data.transactions.filter((t) => t.day >= since).slice().reverse();
  const days = [...new Set(recent.map((t) => t.day))];

  return (
    <main class="hud-main is-narrow">
      <section class="hud-section" aria-labelledby="money-h">
        <div class="hud-today-head">
          <div>
            <p class="hud-eyebrow is-lime">Money</p>
            <h1 id="money-h" class="hud-h1">{formatInr(money.inHand)} in hand.</h1>
            <p class="hud-lead">
              {money.runwayDays == null ? 'Runway shows after a week of tracking.' : money.runwayDays === Infinity ? 'No spending yet.' : `About ${money.runwayDays} days of runway at ${formatInr(money.avgDailySpend)} a day.`}
            </p>
          </div>
          <div class="hud-today-side">
            <button type="button" class="hud-btn is-primary is-lg" onClick={() => openLog('spent')}>Log spending <Kbd>L</Kbd></button>
          </div>
        </div>
      </section>

      <section class="hud-section" aria-labelledby="accounts-h">
        <SectionHead id="accounts-h" title="Accounts" aside="Match my bank: type what your bank app shows, and the difference is saved as a correction." />
        <div class="hud-card hud-review-card">
          {open.length ? (
            <ul class="hud-accounts">
              {open.map((a) => <AccountRow key={a.id} account={a} balance={money.balances.get(a.id) ?? 0} />)}
            </ul>
          ) : (
            <p class="hud-muted">Add the places your money sits, such as your bank account and cash, with what each holds right now.</p>
          )}
          <AddAccount />
        </div>
      </section>

      {open.length >= 2 && (
        <section class="hud-section" aria-labelledby="move-h">
          <SectionHead id="move-h" title="Move money between accounts" aside="A cash withdrawal, or topping up a wallet. It doesn't change what's in hand." />
          <div class="hud-card hud-review-card"><MoveMoney accounts={open} /></div>
        </section>
      )}

      <section class="hud-section" aria-labelledby="recent-h">
        <SectionHead id="recent-h" title="The last 30 days" />
        <div class="hud-card hud-review-card">
          {days.length === 0 && <p class="hud-muted">Nothing logged yet.</p>}
          {days.map((day) => (
            <div class="hud-money-day" key={day}>
              <span class="hud-eyebrow">{day === today ? 'Today' : formatDay(day)}</span>
              <ul class="hud-top-list">
                {recent.filter((t) => t.day === day).map((t) => (
                  <li key={t.id}>
                    <span class={`hud-log-amount ${t.kind === 'expense' || (t.kind === 'adjustment' && Number(t.amount) < 0) ? 'is-out' : t.kind === 'transfer' ? '' : 'is-in'}`}>
                      {sign(t)}{formatInr(Math.abs(Number(t.amount)), true)}
                    </span>
                    <span class="hud-log-what">
                      {t.kind === 'transfer' ? `${name(t.account_id)} → ${name(t.to_account_id)}` : t.kind === 'adjustment' ? (t.note ?? 'Balance correction') : t.category}
                      {t.kind !== 'adjustment' && t.note && <span class="hud-muted"> · {t.note}</span>}
                      {t.kind !== 'transfer' && <span class="hud-muted"> · {name(t.account_id)}</span>}
                    </span>
                    <button type="button" class="hud-icon-btn is-small" aria-label="Delete this entry" onClick={() => void attempt(() => actions.deleteTransaction(t.id))}>
                      <Icon name="close" size={14} stroke={2.2} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
