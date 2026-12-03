import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Every table that holds private data, with the columns that order its rows uniquely, so paging is stable.
 * Add each new private table here, or backups will silently leave it out.
 */
const PRIVATE_TABLES: readonly { table: string; orderBy: readonly string[] }[] = [
  { table: 'private_notes', orderBy: ['id'] },
  { table: 'life_seasons', orderBy: ['id'] },
  { table: 'life_targets', orderBy: ['id'] },
  { table: 'life_week_goals', orderBy: ['target_id', 'week_start'] },
  { table: 'life_week_reviews', orderBy: ['week_start'] },
  { table: 'life_days_off', orderBy: ['day'] },
  { table: 'daily_checkins', orderBy: ['day'] },
  { table: 'deep_work_sessions', orderBy: ['id'] },
  { table: 'game_free_logs', orderBy: ['id'] },
  { table: 'life_notes', orderBy: ['id'] },
  { table: 'money_accounts', orderBy: ['id'] },
  { table: 'money_transactions', orderBy: ['id'] },
];

const PAGE_SIZE = 1000;
const LAST_BACKUP_KEY = 'private-workspace:last-backup';
const REMIND_AFTER_DAYS = 30;
const DAY_MS = 86_400_000;

async function fetchAllRows(supabase: SupabaseClient, table: string, orderBy: readonly string[]): Promise<unknown[]> {
  const rows: unknown[] = [];
  // Page until a page comes back empty: the API may cap rows per request below PAGE_SIZE.
  for (;;) {
    let query = supabase.from(table).select('*');
    for (const column of orderBy) query = query.order(column);
    const { data, error } = await query.range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(`Could not read ${table}: ${error.message}`);
    if (!data.length) return rows;
    rows.push(...data);
  }
}

function saveFile(name: string, contents: string) {
  const href = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** Downloads every private table as one JSON file and returns the number of rows saved. */
export async function downloadBackup(supabase: SupabaseClient): Promise<number> {
  const tables: Record<string, unknown[]> = {};
  for (const { table, orderBy } of PRIVATE_TABLES) {
    tables[table] = await fetchAllRows(supabase, table, orderBy);
  }

  const takenAt = new Date();
  const backup = { kind: 'private-workspace-backup', version: 1, exported_at: takenAt.toISOString(), tables };
  saveFile(`private-backup-${takenAt.toLocaleDateString('en-CA')}.json`, JSON.stringify(backup, null, 2));

  try {
    window.localStorage.setItem(LAST_BACKUP_KEY, takenAt.toISOString());
  } catch {
    // Storage can be blocked; the reminder is a convenience, so the backup still counts.
  }
  return Object.values(tables).reduce((total, rows) => total + rows.length, 0);
}

/** A one-line reminder of when this browser last downloaded a backup. */
export function lastBackupMessage(): string {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    // Storage blocked: treat as never backed up from this browser.
  }

  const last = saved ? new Date(saved) : null;
  if (!last || Number.isNaN(last.getTime())) return 'No backup downloaded from this browser yet.';

  const when = last.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const days = Math.floor((Date.now() - last.getTime()) / DAY_MS);
  return days >= REMIND_AFTER_DAYS
    ? `Last backup from this browser: ${when}, ${days} days ago. Time for a fresh one.`
    : `Last backup from this browser: ${when}.`;
}
