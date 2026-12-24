import { useState } from 'react';
import type { FormEvent } from 'react';
import { call, saveSession } from './api';
import type { Session } from './api';

interface Props {
  code: string;
  onJoined: (token: string) => void;
}

export default function Join({ code, onJoined }: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { session } = await call<{ session: Session }>({
        op: 'join',
        code,
        name
      });
      saveSession(session);
      onJoined(session.token);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <h1 className="logo">Game Night</h1>
      <form className="stack" onSubmit={submit}>
        <label htmlFor="name">What should we call you?</label>
        <input
          id="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={14}
          autoComplete="given-name"
          autoFocus
        />
        <button type="submit" className="big" disabled={busy || !name.trim()}>
          Join in
        </button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
