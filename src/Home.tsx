import { useState } from 'react';

export default function Home() {
  const [code, setCode] = useState('');
  const go = (page: 'r' | 'tv') => {
    if (code.trim())
      window.location.assign(`/${page}/${code.trim().toUpperCase()}`);
  };

  return (
    <main className="page">
      <h1 className="logo">Game Night</h1>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          go('r');
        }}
      >
        <label htmlFor="code">Code from the host’s screen</label>
        <input
          id="code"
          className="code-input"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          maxLength={5}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        <button type="submit" className="big">
          Join the game
        </button>
        <button type="button" className="light" onClick={() => go('tv')}>
          Use this screen as the TV
        </button>
      </form>
      <a href="/host">I’m the host</a>
    </main>
  );
}
