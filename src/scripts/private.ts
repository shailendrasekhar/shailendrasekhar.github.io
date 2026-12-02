import { createClient } from '@supabase/supabase-js';
import { downloadBackup, lastBackupMessage } from './private-backup';

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing private workspace element: ${selector}`);
  return element;
}

const emailForm = requiredElement<HTMLFormElement>('[data-email-form]');
const linkPending = requiredElement<HTMLElement>('[data-link-pending]');
const status = requiredElement<HTMLElement>('[data-private-status]');
const workspace = requiredElement<HTMLElement>('[data-private-workspace]');
const changeEmail = requiredElement<HTMLButtonElement>('[data-change-email]');
const signOut = requiredElement<HTMLButtonElement>('[data-sign-out]');
const signOutEverywhere = requiredElement<HTMLButtonElement>('[data-sign-out-everywhere]');
const backupButton = requiredElement<HTMLButtonElement>('[data-backup]');
const backupStatus = requiredElement<HTMLElement>('[data-backup-status]');

const url = import.meta.env.PUBLIC_SUPABASE_URL;
const publishableKey = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  status.textContent = 'Private sign-in is not configured yet. Add the Supabase project URL and public publishable key to the site configuration.';
} else {
  // The session persists in localStorage (the supabase-js default), so each device signs in once
  // and stays signed in. The project's default email sender allows only 2 sign-in emails an hour.
  const supabase = createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  const setStatus = (message: string) => {
    status.textContent = message;
  };

  const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Unknown error';

  function showSignIn(message: string) {
    workspace.hidden = true;
    linkPending.hidden = true;
    emailForm.hidden = false;
    setStatus(message);
  }

  async function showWorkspace(userId: string) {
    const { data, error } = await supabase
      .from('private_access_allowlist')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
      if (signOutError) throw signOutError;
      showSignIn('This account is not authorized for the private workspace.');
      return;
    }

    emailForm.hidden = true;
    linkPending.hidden = true;
    workspace.hidden = false;
    backupStatus.textContent = lastBackupMessage();
    setStatus('Access verified.');
  }

  // Covers sessions that end outside this page: a sign-out on every device, or an expired refresh token.
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && !workspace.hidden) showSignIn('You have been signed out.');
  });

  emailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = emailForm.querySelector<HTMLInputElement>('input[name="email"]');
    const submit = emailForm.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!input || !submit) return;

    submit.disabled = true;
    setStatus('Requesting a sign-in link…');

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: input.value.trim(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: new URL('/private/', window.location.origin).href,
        },
      });
      if (error) throw error;
      emailForm.hidden = true;
      linkPending.hidden = false;
      setStatus('If this email has an account, a sign-in link will arrive shortly.');
    } catch (error) {
      console.error('Unable to request a Supabase sign-in link.', error);
      setStatus('Unable to request a sign-in link. Check the email and Supabase setup, then try again.');
    } finally {
      submit.disabled = false;
    }
  });

  changeEmail.addEventListener('click', () => {
    emailForm.reset();
    showSignIn('Enter the email address for your authorized account.');
  });

  async function endSession(button: HTMLButtonElement, scope: 'local' | 'global', message: string) {
    button.disabled = true;
    try {
      const { error } = await supabase.auth.signOut({ scope });
      if (error) throw error;
      emailForm.reset();
      showSignIn(message);
    } catch (error) {
      console.error('Unable to sign out of the private workspace.', error);
      setStatus(`Unable to sign out: ${errorMessage(error)}`);
    } finally {
      button.disabled = false;
    }
  }

  signOut.addEventListener('click', () => {
    void endSession(signOut, 'local', 'You have signed out on this device.');
  });

  signOutEverywhere.addEventListener('click', () => {
    if (!window.confirm('Sign out on every device? Each one will need a new email link to get back in.')) return;
    void endSession(signOutEverywhere, 'global', 'You have signed out on every device.');
  });

  backupButton.addEventListener('click', async () => {
    backupButton.disabled = true;
    backupStatus.textContent = 'Preparing the backup…';
    try {
      const rows = await downloadBackup(supabase);
      backupStatus.textContent = `Backup downloaded: ${rows} ${rows === 1 ? 'row' : 'rows'}. ${lastBackupMessage()}`;
    } catch (error) {
      console.error('Unable to download a private workspace backup.', error);
      backupStatus.textContent = `Backup failed: ${errorMessage(error)}`;
    } finally {
      backupButton.disabled = false;
    }
  });

  void (async () => {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        showSignIn('Enter the email address for your authorized account.');
        return;
      }

      await showWorkspace(data.session.user.id);
    } catch (error) {
      // Keep the saved session: a dropped connection should not cost a sign-in email.
      // supabase-js clears the session by itself when its refresh token is rejected.
      console.error('Unable to verify the saved Supabase session.', error);
      showSignIn(`Unable to restore private access: ${errorMessage(error)}. Check your connection and reload the page.`);
    }
  })();
}
