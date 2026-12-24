import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { call, saveSession, supabase } from './api';
import type { Session } from './api';
import { rememberedTheme } from './theme';

type Status = 'checking' | 'signedOut' | 'ready';

const open = (session: Session) => {
  saveSession(session);
  window.location.assign(`/r/${session.code}`);
};

export default function Host() {
  const [status, setStatus] = useState<Status>('checking');
  const [existing, setExisting] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [onTv, setOnTv] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    if (supabase && !(await supabase.auth.getSession()).data.session) {
      setStatus('signedOut');
      return;
    }
    try {
      setExisting(
        (await call<{ session: Session | null }>({ op: 'mine' })).session
      );
      setStatus('ready');
    } catch (problem) {
      setError((problem as Error).message);
      setStatus('signedOut');
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { error: problem } = await supabase!.auth.signInWithPassword({
      email,
      password
    });
    if (problem) setError('That email and password didn’t work');
    else await check();
    setBusy(false);
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      open(
        (
          await call<{ session: Session }>({
            op: 'create',
            name,
            onTv,
            theme: rememberedTheme()
          })
        ).session
      );
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <h1 className="logo">Game Night</h1>
      {status === 'checking' && <p>Just a second…</p>}

      {status === 'signedOut' && (
        <form className="stack" onSubmit={signIn}>
          <label htmlFor="email">Host email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
          <button type="submit" className="big" disabled={busy}>
            Sign in
          </button>
          <p role="alert">{error}</p>
        </form>
      )}

      {status === 'ready' && (
        <>
          {existing && (
            <button
              type="button"
              className="big"
              onClick={() => open(existing)}
            >
              Carry on with {existing.code}
            </button>
          )}
          <form className="stack" onSubmit={create}>
            <label htmlFor="host-name">Your name</label>
            <input
              id="host-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={14}
              autoComplete="given-name"
            />
            <label className="check">
              <input
                type="checkbox"
                checked={onTv}
                onChange={(event) => setOnTv(event.target.checked)}
              />
              My screen is on the TV
            </label>
            <button
              type="submit"
              className={existing ? 'light' : 'big'}
              disabled={busy || !name.trim()}
            >
              {existing
                ? 'End that and start a new session'
                : 'Start a session'}
            </button>
            <p role="alert">{error}</p>
          </form>
        </>
      )}
    </main>
  );
}
