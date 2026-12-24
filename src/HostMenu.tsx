import { useEffect, useRef } from 'react';
import type { View } from '../supabase/functions/game/engine.ts';
import { call, forgetSession } from './api';
import JoinCode from './JoinCode';
import { ThemePicker } from './theme';
import type { Act } from './useRoom';

interface Props {
  view: View;
  act: Act;
  token: string;
  onClose: () => void;
}

export default function HostMenu({ view, act, token, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { game } = view;
  const playing = game && game.phase !== 'over';

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const run = (type: string, payload?: Record<string, unknown>) => {
    act(type, payload);
    onClose();
  };

  const endSession = async () => {
    if (
      !window.confirm(
        'End the session for everyone? Scores and wins will be lost.'
      )
    )
      return;
    await call({ op: 'close', code: view.code, token });
    forgetSession(view.code);
    window.location.assign('/host');
  };

  return (
    <dialog ref={dialog} className="menu" onClose={onClose}>
      <header>
        <h2>Host controls</h2>
        <button type="button" className="light" onClick={onClose}>
          Close
        </button>
      </header>

      {playing && (
        <div className="menu-actions">
          <button
            type="button"
            onClick={() => run(view.paused ? 'resume' : 'pause')}
          >
            {view.paused ? 'Carry on' : 'Pause'}
          </button>
          <button type="button" onClick={() => run('skip')}>
            Skip ahead
          </button>
          <button type="button" onClick={() => run('restart')}>
            Restart this turn
          </button>
          <button
            type="button"
            disabled={!view.undo}
            onClick={() => run('undo')}
          >
            Undo last point
          </button>
        </div>
      )}

      {game && (
        <section>
          <h3>{game.kind === 'bomb' ? 'Lives' : 'Scores'}</h3>
          {game.scores.map(({ id, name, score }) => (
            <div className="stepper" key={id}>
              <span>{name}</span>
              <button
                type="button"
                aria-label={`Take one from ${name}`}
                onClick={() => act('score', { id, up: false })}
              >
                −
              </button>
              <output>{score}</output>
              <button
                type="button"
                aria-label={`Give one to ${name}`}
                onClick={() => act('score', { id, up: true })}
              >
                +
              </button>
            </div>
          ))}
        </section>
      )}

      <section>
        <h3>Players</h3>
        {view.players.map(({ id, name, host, away }) => (
          <div className="stepper" key={id}>
            <span>{away ? `${name} (away)` : name}</span>
            {!host && (
              <button
                type="button"
                className="light wide"
                onClick={() =>
                  window.confirm(`Remove ${name}?`) && act('remove', { id })
                }
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </section>

      <ThemePicker view={view} act={act} />

      <label className="check">
        <input
          type="checkbox"
          checked={view.onTv}
          onChange={(event) => act('onTv', { on: event.target.checked })}
        />
        My screen is on the TV, so hide anything secret
      </label>

      <JoinCode code={view.code} />

      <div className="row">
        {game && (
          <button
            type="button"
            className="light"
            onClick={() => window.confirm('End this game?') && run('end')}
          >
            End this game
          </button>
        )}
        <button type="button" className="light" onClick={endSession}>
          End the session
        </button>
      </div>
    </dialog>
  );
}
