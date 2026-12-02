import { createClient } from '@supabase/supabase-js';

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing private workspace element: ${selector}`);
  return element;
}

const emailForm = requiredElement<HTMLFormElement>('[data-email-form]');
const codeForm = requiredElement<HTMLFormElement>('[data-code-form]');
const codeEmail = requiredElement<HTMLElement>('[data-code-email]');
const status = requiredElement<HTMLElement>('[data-private-status]');
const workspace = requiredElement<HTMLElement>('[data-private-workspace]');
const changeEmail = requiredElement<HTMLButtonElement>('[data-change-email]');
const signOut = requiredElement<HTMLButtonElement>('[data-sign-out]');

const url = import.meta.env.PUBLIC_SUPABASE_URL;
const publishableKey = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  status.textContent = 'Private sign-in is not configured yet. Add the Supabase project URL and public publishable key to the site configuration.';
} else {
  const supabase = createClient(url, publishableKey, {
    auth: {
      storage: window.sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  let requestedEmail = '';

  const setStatus = (message: string) => {
    status.textContent = message;
  };

  const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Unknown error';

  async function showWorkspace(userId: string) {
    const { data, error } = await supabase
      .from('private_access_allowlist')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      workspace.hidden = true;
      codeForm.hidden = true;
      emailForm.hidden = false;
      setStatus('This account is not authorized for the private workspace.');
      return;
    }

    emailForm.hidden = true;
    codeForm.hidden = true;
    workspace.hidden = false;
    setStatus('Access verified.');
  }

  emailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = emailForm.querySelector<HTMLInputElement>('input[name="email"]');
    const submit = emailForm.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!input || !submit) return;

    requestedEmail = input.value.trim();
    submit.disabled = true;
    setStatus('Requesting a one-time code…');

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: requestedEmail,
        options: { shouldCreateUser: false },
      });
      if (error) throw error;
      codeEmail.textContent = requestedEmail;
      emailForm.hidden = true;
      codeForm.hidden = false;
      setStatus('If this email has an account, a one-time code will arrive shortly.');
    } catch (error) {
      console.error('Unable to request a Supabase email code.', error);
      setStatus('Unable to request a code. Check the email and Supabase setup, then try again.');
    } finally {
      submit.disabled = false;
    }
  });

  codeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = codeForm.querySelector<HTMLInputElement>('input[name="code"]');
    const submit = codeForm.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!input || !submit || !requestedEmail) return;

    submit.disabled = true;
    setStatus('Verifying your code…');

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: requestedEmail,
        token: input.value.trim(),
        type: 'email',
      });
      if (error) throw error;
      if (!data.user) throw new Error('The verified response did not include a user.');
      await showWorkspace(data.user.id);
      codeForm.reset();
      codeEmail.textContent = '';
      requestedEmail = '';
    } catch (error) {
      console.error('Unable to verify the Supabase email code.', error);
      setStatus('That code could not be verified. Check it and try again.');
    } finally {
      submit.disabled = false;
    }
  });

  changeEmail.addEventListener('click', () => {
    requestedEmail = '';
    codeForm.reset();
    codeForm.hidden = true;
    emailForm.hidden = false;
    setStatus('Enter the email address for your authorized account.');
  });

  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      workspace.hidden = true;
      emailForm.hidden = false;
      codeForm.reset();
      codeEmail.textContent = '';
      requestedEmail = '';
      setStatus('You have signed out.');
    } catch (error) {
      console.error('Unable to sign out of the private workspace.', error);
      setStatus(`Unable to sign out: ${errorMessage(error)}`);
    } finally {
      signOut.disabled = false;
    }
  });

  void (async () => {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        emailForm.hidden = false;
        setStatus('Enter the email address for your authorized account.');
        return;
      }

      await showWorkspace(data.session.user.id);
    } catch (error) {
      console.error('Unable to verify the saved Supabase session.', error);
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) console.error('Unable to clear the unverified Supabase session.', signOutError);
      workspace.hidden = true;
      emailForm.hidden = false;
      setStatus(`Unable to restore private access: ${errorMessage(error)}`);
    }
  })();
}
