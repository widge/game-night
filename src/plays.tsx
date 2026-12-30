import { useEffect } from 'react';
import type { PlayProps } from './GameScreen';

/** A tap carries its card, so a late one can't land on the next card. */
const useTap =
  ({ act, game }: PlayProps) =>
  (type: string) =>
  () =>
    act(type, { cardId: game.play.cardId });

export function TonguePlay(props: PlayProps) {
  const { view, game } = props;
  const tap = useTap(props);
  const { puzzle, category, hint, answer, source, canJudge, canReveal, shown } =
    game.play as {
      puzzle: string;
      category: string;
      hint: string | null;
      answer: string | null;
      source: string | null;
      canJudge: boolean;
      canReveal: boolean;
      shown: boolean;
    };
  return (
    <div className="stage">
      <p className="tag">{category}</p>
      <p className="puzzle">{puzzle}</p>
      {hint && <p className="hint">{hint}</p>}
      {answer && (
        <p className="answer">
          {answer}
          {source && <small>{source}</small>}
        </p>
      )}
      <div className="row">
        {canJudge && (
          <button type="button" className="big" onClick={tap('got')}>
            {game.turnName} got it
          </button>
        )}
        {canJudge && shown && (
          <button type="button" className="light" onClick={tap('missed')}>
            Not quite
          </button>
        )}
        {canReveal && (
          <button type="button" className="big" onClick={tap('reveal')}>
            Show the answer
          </button>
        )}
        {game.yours && !hint && !shown && (
          <button type="button" className="light" onClick={tap('hint')}>
            Hint
          </button>
        )}
        {game.yours && !shown && (
          <button type="button" className="light" onClick={tap('pass')}>
            Pass
          </button>
        )}
      </div>
      {view.you && !game.yours && !canJudge && (
        <p>{game.turnName} is reading this one out.</p>
      )}
    </div>
  );
}

/** A tick on the phone that's holding the bomb. */
function useTicking(on: boolean) {
  useEffect(() => {
    if (!on) return undefined;
    navigator.vibrate?.(200);
    const audio = new AudioContext();
    const timer = setInterval(() => {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = 900;
      volume.gain.setValueAtTime(0.25, audio.currentTime);
      volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.06);
      tone.connect(volume).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + 0.07);
    }, 450);
    return () => {
      clearInterval(timer);
      audio.close();
    };
  }, [on]);
}

export function BombPlay(props: PlayProps) {
  const { game, view } = props;
  const tap = useTap(props);
  const holding = game.play.holding as boolean;
  useTicking(holding && !view.paused);
  return (
    <div className={`stage ${holding ? 'holding' : ''}`}>
      <p className="puzzle">{game.play.category as string}</p>
      <div className="bomb" aria-hidden="true" />
      {holding ? (
        <button type="button" className="big giant" onClick={tap('pass')}>
          Pass it on!
        </button>
      ) : (
        <h2 className="headline">{game.turnName} has the bomb</h2>
      )}
    </div>
  );
}

export function EmojiPlay(props: PlayProps) {
  const { game, view } = props;
  const tap = useTap(props);
  const { puzzle, category, letters, buzzer, answer, canJudge, worth } =
    game.play as {
      puzzle: string;
      category: string;
      letters: string;
      buzzer: string | null;
      answer: string | null;
      canJudge: boolean;
      worth: number;
    };
  const mine = buzzer !== null && buzzer === view.you;
  const buzzerName = view.players.find((p) => p.id === buzzer)?.name;
  return (
    <div className="stage">
      <p className="tag">{category}</p>
      <p className="emoji">{puzzle}</p>
      {answer ? (
        <p className="answer">{answer}</p>
      ) : (
        <p className="letters" aria-label="The answer so far">
          {letters.split(' ').map((word, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <span key={index}>{word}</span>
          ))}
        </p>
      )}

      {!buzzer && view.you && (
        <button type="button" className="big giant" onClick={tap('buzz')}>
          Buzz!
        </button>
      )}
      {buzzer && (
        <h2 className="headline">
          {mine ? 'Say it now!' : `${buzzerName} buzzed!`}
        </h2>
      )}
      {mine && !answer && (
        <button type="button" className="big" onClick={tap('reveal')}>
          I’ve said it, show the answer
        </button>
      )}
      {canJudge && (
        <div className="row">
          <button type="button" className="big" onClick={tap('got')}>
            Right, +{worth}
          </button>
          <button type="button" className="light" onClick={tap('missed')}>
            Wrong, −1
          </button>
        </div>
      )}
    </div>
  );
}

export function DontPlay(props: PlayProps) {
  const { game, view } = props;
  const tap = useTap(props);
  const { word, banned, describing, opponent, myTeam, calledBy } =
    game.play as {
      word: string | null;
      banned: string[] | null;
      describing: boolean;
      opponent: boolean;
      myTeam: string | null;
      calledBy: string | null;
    };
  let message = `${game.turnName} is describing for ${game.team}`;
  if (!word && describing)
    message = 'Another team has your card. Get them to show you!';
  else if (myTeam && !describing && !opponent)
    message = `Shout! What is ${game.turnName} describing?`;

  return (
    <div className="stage">
      {calledBy && (
        <p className="called" role="status">
          {calledBy} called a banned word. No point for that card.
        </p>
      )}
      {word ? (
        <div className="card">
          <h2>{word}</h2>
          <ul>
            {banned?.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : (
        <h2 className="headline">{message}</h2>
      )}
      {word && opponent && (
        <p>
          {view.onTv && game.turnName === view.hostName
            ? `Show ${game.turnName} this card, and listen for slips.`
            : `Listen for slips from ${game.turnName}.`}
        </p>
      )}
      <div className="row">
        {(describing || opponent) && (
          <button type="button" className="big" onClick={tap('got')}>
            They got it
          </button>
        )}
        {describing && (
          <button type="button" className="light" onClick={tap('pass')}>
            Pass
          </button>
        )}
        {opponent && (
          <button type="button" className="big light" onClick={tap('busted')}>
            Banned word said!
          </button>
        )}
      </div>
    </div>
  );
}
