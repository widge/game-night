import { useState } from 'react';
import type { GameKind } from '../supabase/functions/game/types.ts';
import { GAMES, KINDS } from './games';
import JoinCode from './JoinCode';
import type { ScreenProps } from './Room';

interface StepperProps {
  label: string;
  value: number;
  step: number;
  onChange: (value: number) => void;
}

function Stepper({ label, value, step, onChange }: StepperProps) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <button
        type="button"
        aria-label={`Fewer: ${label}`}
        onClick={() => onChange(Math.max(step, value - step))}
      >
        −
      </button>
      <output>{value}</output>
      <button
        type="button"
        aria-label={`More: ${label}`}
        onClick={() => onChange(value + step)}
      >
        +
      </button>
    </div>
  );
}

function Setup({
  kind,
  act,
  onBack
}: {
  kind: GameKind;
  act: ScreenProps['act'];
  onBack: () => void;
}) {
  const info = GAMES[kind];
  const [goal, setGoal] = useState(info.goal.value);
  const [seconds, setSeconds] = useState(info.seconds.value);
  return (
    <section className={`setup game-${kind}`}>
      <h2>{info.name}</h2>
      <p>{info.blurb}</p>
      <Stepper {...info.goal} value={goal} onChange={setGoal} />
      <Stepper {...info.seconds} value={seconds} onChange={setSeconds} />
      <div className="row">
        <button type="button" className="light" onClick={onBack}>
          Back
        </button>
        <button
          type="button"
          onClick={() => act('start', { kind, goal, seconds })}
        >
          Play this
        </button>
      </div>
    </section>
  );
}

export default function Lobby({ view, act }: ScreenProps) {
  const [picked, setPicked] = useState<GameKind | null>(null);
  const best = Math.max(...view.players.map((p) => p.wins));

  return (
    <main className="lobby">
      <section className="lobby-join">
        <h1 className="logo">Game Night</h1>
        <JoinCode code={view.code} />
      </section>

      <section className="lobby-main">
        <ul className="players">
          {view.players.map((player) => (
            <li key={player.id} className={player.id === view.you ? 'me' : ''}>
              {best > 0 && player.wins === best && (
                <span className="crown" title="In the lead" />
              )}
              {player.name}
              {player.wins > 0 && (
                <small>
                  {player.wins === 1 ? '1 win' : `${player.wins} wins`}
                </small>
              )}
            </li>
          ))}
        </ul>

        {!view.isHost && <p>{view.hostName} is choosing a game.</p>}
        {view.isHost && picked && (
          <Setup
            key={picked}
            kind={picked}
            act={act}
            onBack={() => setPicked(null)}
          />
        )}
        {view.isHost && !picked && (
          <div className="picker">
            {KINDS.map((kind) => {
              const short = GAMES[kind].min - view.players.length;
              return (
                <button
                  type="button"
                  key={kind}
                  className={`game-${kind}`}
                  disabled={short > 0}
                  onClick={() => setPicked(kind)}
                >
                  <strong>{GAMES[kind].name}</strong>
                  <small>
                    {short > 0
                      ? `Needs ${GAMES[kind].min} players`
                      : GAMES[kind].blurb}
                  </small>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
