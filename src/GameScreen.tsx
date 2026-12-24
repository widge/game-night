import type { GameView } from '../supabase/functions/game/engine.ts';
import type { Team } from '../supabase/functions/game/types.ts';
import { GAMES } from './games';
import { BombPlay, DontPlay, EmojiPlay, TonguePlay } from './plays';
import type { ScreenProps } from './Room';
import Scribble from './Scribble';
import Timer from './Timer';

export interface PlayProps extends ScreenProps {
  game: GameView;
}

const list = (names: string[]) => new Intl.ListFormat('en-GB').format(names);

function Scores({ view, game }: PlayProps) {
  return (
    <ol
      className="scores"
      aria-label={game.kind === 'bomb' ? 'Lives' : 'Scores'}
    >
      {game.scores.map(({ id, name, score }) => (
        <li
          key={id}
          className={`${id === view.you ? 'me' : ''} ${game.kind === 'bomb' && score <= 0 ? 'out' : ''}`}
        >
          <span>{name}</span>
          <b>{score}</b>
        </li>
      ))}
    </ol>
  );
}

function Ready(props: PlayProps) {
  const { view, game, act } = props;
  const canStart = view.you !== null && (game.kind === 'emoji' || game.yours);
  const title =
    game.kind === 'emoji'
      ? 'Thumbs ready'
      : game.yours
        ? 'You’re up'
        : `${game.turnName} ${game.team ? `for ${game.team}` : 'is up'}`;
  return (
    <div className="stage">
      <h2 className="headline">{title}</h2>
      <p className="how">{GAMES[game.kind].how}</p>
      {canStart && (
        <button type="button" className="big" onClick={() => act('begin')}>
          Start
        </button>
      )}
      {!canStart && view.isHost && (
        <button type="button" className="light" onClick={() => act('begin')}>
          Start for {game.turnName}
        </button>
      )}
      <Scores {...props} />
    </div>
  );
}

function Summary(props: PlayProps) {
  const { view, game, act } = props;
  const got = game.log.filter((entry) => entry.got).length;
  const single =
    game.kind === 'emoji' || game.kind === 'draw' || game.kind === 'bomb';
  const title =
    game.kind === 'bomb'
      ? 'Bang!'
      : single
        ? game.log[0]?.got
          ? 'Got it!'
          : 'Time’s up'
        : `${game.turnName} got ${got}`;
  return (
    <div className="stage">
      <h2 className="headline">{title}</h2>
      <ul className={`log ${single ? 'single' : ''}`}>
        {game.log.map((entry, index) => (
          // eslint-disable-next-line react/no-array-index-key
          <li key={index} className={entry.got ? 'got' : 'missed'}>
            <span>{entry.title}</span>
            <b>{entry.answer}</b>
            {entry.by && <small>{entry.by}</small>}
          </li>
        ))}
      </ul>
      {view.you && (
        <button
          type="button"
          className="big"
          onClick={() => act('next', { turn: game.turnKey })}
        >
          Next
        </button>
      )}
      <Scores {...props} />
    </div>
  );
}

function Over(props: PlayProps) {
  const { view, game, act } = props;
  // Keep the same teams for a rematch, unless someone has joined or left since.
  const last = game.play.teams as Team[] | undefined;
  const onTeams = last?.flatMap(({ ids }) => ids) ?? [];
  const same =
    onTeams.length === view.players.length &&
    view.players.every((p) => onTeams.includes(p.id));
  return (
    <div className="stage">
      <span className="crown huge" />
      <h2 className="headline">
        {game.winners.length
          ? `${list(game.winners)} ${game.winners.length === 1 ? 'wins' : 'win'}!`
          : 'Nobody wins!'}
      </h2>
      <Scores {...props} />
      {view.isHost ? (
        <div className="row">
          <button type="button" className="big" onClick={() => act('end')}>
            Pick another game
          </button>
          <button
            type="button"
            className="light"
            onClick={() =>
              act('start', {
                kind: game.kind,
                goal: game.goal,
                seconds: game.seconds,
                teams: same ? last : undefined
              })
            }
          >
            Play again
          </button>
        </div>
      ) : (
        <p>{view.hostName} is choosing what’s next.</p>
      )}
    </div>
  );
}

const PLAYS = {
  tongue: TonguePlay,
  bomb: BombPlay,
  emoji: EmojiPlay,
  dont: DontPlay
};

export default function GameScreen(props: PlayProps) {
  const { view, game, offset } = props;
  const live = game.phase === 'play' || game.phase === 'judge';
  const Play = game.kind === 'draw' ? null : PLAYS[game.kind];

  return (
    <main className="game">
      <header className="game-bar">
        <strong>{GAMES[game.kind].name}</strong>
        {game.kind === 'emoji' && game.phase !== 'over' && (
          <span>
            Round {game.round} of {game.goal}
          </span>
        )}
        {live && game.turnName && game.kind !== 'bomb' && (
          <span>{game.team ?? game.turnName}</span>
        )}
        {live && game.deadline && (
          <Timer
            deadline={game.deadline}
            frozenAt={view.paused ? view.now : null}
            offset={offset}
          />
        )}
      </header>

      {game.phase === 'ready' && <Ready {...props} />}
      {live && Play && <Play {...props} />}
      {/* Stays mounted into the summary so the finished drawing is still there. */}
      {game.kind === 'draw' && (live || game.phase === 'summary') && (
        <Scribble key={game.play.cardId as string} {...props} />
      )}
      {game.phase === 'summary' && <Summary {...props} />}
      {game.phase === 'over' && <Over {...props} />}
    </main>
  );
}
