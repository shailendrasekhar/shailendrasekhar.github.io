import { render } from 'preact';
import { App } from './App';
import type { Db } from './db';
import type { AccountActions } from './ui/game';
import './life.css';

/**
 * Renders the life game into `root` and returns a function that removes it (on sign-out).
 * The game covers the whole window, so the page behind it stops scrolling while it's open.
 */
export function mountLifeApp(root: HTMLElement, db: Db, userId: string, account: AccountActions): () => void {
  document.documentElement.classList.add('life-open');
  render(<App db={db} userId={userId} account={account} />, root);
  return () => {
    render(null, root);
    document.documentElement.classList.remove('life-open');
  };
}
