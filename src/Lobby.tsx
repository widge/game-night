import { useState } from 'react';
import type { GameKind } from '../supabase/functions/game/types.ts';
import { GAMES, KINDS } from './games';
import JoinCode from './JoinCode';
import Players from './Players';
import type { ScreenProps } from './Room';
import { ThemePicker } from './theme';
import TeamPicker, { randomTeams, syncTeams, teamsReady } from './TeamPicker';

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
  onBack,
  view
}: {
  kind: GameKind;
  view: ScreenProps['view'];
  act: ScreenProps['act'];
  onBack: () => void;
}) {
  const info = GAMES[kind];
  const [goal, setGoal] = useState(info.goal.value);
  const [seconds, setSeconds] = useState(info.seconds.value);
  const [picks, setPicks] = useState(() => randomTeams(view.players, 2));
  const teams = kind === 'dont' ? syncTeams(view.players, picks) : undefined;
  const lopsided = !!teams && !teamsReady(teams);
  return (
    <section className={`setup game-${kind}`}>
      <h2>{info.name}</h2>
      <p>{info.blurb}</p>
      {teams && (
        <TeamPicker players={view.players} teams={teams} onChange={setPicks} />
      )}
      <Stepper {...info.goal} value={goal} onChange={setGoal} />
      <Stepper {...info.seconds} value={seconds} onChange={setSeconds} />
      <div className="row">
        <button type="button" className="light" onClick={onBack}>
          Back
        </button>
        <button
          type="button"
          disabled={lopsided}
          onClick={() => act('start', { kind, goal, seconds, teams })}
        >
          Play this
        </button>
      </div>
    </section>
  );
}

export default function Lobby({ view, act }: ScreenProps) {
  const [picked, setPicked] = useState<GameKind | null>(null);
  // Only where people gather to scan it: the host's main screen and the TV.
  const showCode = view.you === null || (view.isHost && !picked);

  return (
    <main className={`lobby ${showCode ? 'with-code' : ''}`}>
      <section className="lobby-join">
        <h1 className="logo">Game Night</h1>
        {showCode && <JoinCode code={view.code} />}
      </section>

      <section className="lobby-main">
        <Players view={view} act={act} />
        {view.isHost && !picked && view.players.length > 1 && (
          <p>Tap a name to remove someone.</p>
        )}

        {!view.isHost && <p>{view.hostName} is choosing a game.</p>}
        {view.isHost && picked && (
          <Setup
            key={picked}
            kind={picked}
            view={view}
            act={act}
            onBack={() => setPicked(null)}
          />
        )}
        {view.isHost && !picked && (
          <>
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
            <ThemePicker view={view} act={act} />
          </>
        )}
      </section>
    </main>
  );
}
