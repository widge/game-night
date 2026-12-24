import { useEffect, useState } from 'react';
import type { View } from '../supabase/functions/game/engine.ts';
import GameScreen from './GameScreen';
import HostMenu from './HostMenu';
import Lobby from './Lobby';
import { Snow, useTheme } from './theme';
import { useAwake, useRoom } from './useRoom';
import type { Act } from './useRoom';
import type { Live } from './live';

interface Props {
  code: string;
  /** Null for a TV, which only ever watches. */
  token: string | null;
  onRemoved?: () => void;
}

export interface ScreenProps {
  view: View;
  act: Act;
  offset: number;
  live: Live | null;
}

export default function Room({ code, token, onRemoved }: Props) {
  const { view, offset, live, act, gone, offline, notice } = useRoom(
    code,
    token
  );
  const [menuOpen, setMenuOpen] = useState(false);
  useAwake();
  useTheme(view?.theme);

  const removed = !!token && !!view && view.you === null;
  useEffect(() => {
    if (removed) onRemoved?.();
  }, [removed, onRemoved]);

  if (gone) {
    return (
      <main className="page">
        <h1 className="logo">Game Night</h1>
        <p>{gone}.</p>
        <a className="button" href="/">
          Back to the start
        </a>
      </main>
    );
  }
  if (!view || removed) return <main className="page">Joining…</main>;

  const props = { view, act, offset, live };
  // Between turns only, so it never distracts from a card or a drawing.
  const snowing =
    view.theme === 'christmas' &&
    (!view.game || ['summary', 'over'].includes(view.game.phase));
  return (
    <div className={`room ${view.game ? `game-${view.game.kind}` : ''}`}>
      {snowing && <Snow />}
      {view.game ? (
        <GameScreen {...props} game={view.game} />
      ) : (
        <Lobby {...props} />
      )}

      {view.paused && (
        <div className="overlay" role="status">
          <h2>Paused</h2>
          <p>
            {view.paused === 'auto'
              ? `${view.hostName}’s phone has dropped out. We’ll carry on when it’s back.`
              : 'Back in a minute.'}
          </p>
          {view.isHost && (
            <button type="button" className="big" onClick={() => act('resume')}>
              Carry on
            </button>
          )}
        </div>
      )}

      {view.isHost && (
        <button
          type="button"
          className="host-button"
          onClick={() => setMenuOpen(true)}
        >
          Host
        </button>
      )}
      {menuOpen && (
        <HostMenu
          view={view}
          act={act}
          token={token!}
          onClose={() => setMenuOpen(false)}
        />
      )}
      <div className="toast" role="status">
        {notice ?? (offline ? 'Reconnecting…' : '')}
      </div>
    </div>
  );
}
