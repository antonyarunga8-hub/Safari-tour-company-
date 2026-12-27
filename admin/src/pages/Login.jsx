import { useState } from 'react';
import { Compass } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Alert, Button, Field } from '../components/ui';

function Screen({ title, children }) {
  return (
    <main className="min-h-screen bg-stone-900 flex flex-col items-center justify-center p-4">
      <span className="w-14 h-14 rounded-2xl bg-savanna-400 flex items-center justify-center text-safari-950 mb-4"><Compass className="w-8 h-8" aria-hidden="true" /></span>
      <h1 className="text-2xl font-bold text-white mb-6">{title}</h1>
      <div className="w-full max-w-md bg-white rounded-2xl p-6 sm:p-8 space-y-5">{children}</div>
      <a href="/" className="mt-6 text-sm text-stone-200 underline">Back to the website</a>
    </main>
  );
}

const PROBLEMS = {
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes or reset your password.',
  'auth/network-request-failed': 'We could not reach the server. Check your connection.',
  'auth/user-disabled': 'This account has been disabled.',
};

export function Login() {
  const { login, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const attempt = async (action) => {
    setBusy(true);
    setError('');
    setSent(false);
    try {
      await action();
    } catch (problem) {
      setError(PROBLEMS[problem.code] || 'The email or password is not correct.');
    } finally {
      setBusy(false);
    }
  };
  const reset = () => {
    if (!email) {
      setError('Enter your email address first.');
      return;
    }
    attempt(async () => {
      // Same answer whether or not the account exists.
      await resetPassword(email).catch((problem) => { if (problem.code !== 'auth/user-not-found') throw problem; });
      setSent(true);
    });
  };

  return (
    <Screen title="Wild Safari staff portal">
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); attempt(() => login(email, password)); }}>
        {error && <Alert>{error}</Alert>}
        {sent && <p role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm">If that account exists, a reset link is on its way.</p>}
        <Field label="Email address">{(p) => <input {...p} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value.trim())} />}</Field>
        <Field label="Password">{(p) => <input {...p} type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Button type="submit" variant="primary" className="w-full py-3" disabled={busy}>{busy ? 'Please wait...' : 'Sign in'}</Button>
      </form>
      <button type="button" className="text-sm text-safari-800 underline" disabled={busy} onClick={reset}>Forgot your password?</button>
    </Screen>
  );
}

export function NoAccess() {
  const { user, logout, recheck } = useAuth();
  return (
    <Screen title="Access not granted">
      <p className="text-sm text-stone-700">You are signed in as <strong className="break-all">{user.email}</strong>, but this account is not an administrator. Ask an existing administrator to add you under Settings.</p>
      <div className="flex flex-wrap gap-3"><Button variant="primary" onClick={recheck}>Check again</Button><Button onClick={logout}>Sign out</Button></div>
    </Screen>
  );
}
