import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { PlayProps } from './GameScreen';

interface Stroke {
  color: string;
  width: number;
  /** x, y, x, y… as whole thousandths of the board's width. */
  points: number[];
}

const COLORS = [
  '#1d1230',
  '#e0263c',
  '#1f7a3d',
  '#2563d9',
  '#f2a900',
  '#8a4b22',
  '#ffffff'
];
const COLOR_NAMES = [
  'Black',
  'Red',
  'Green',
  'Blue',
  'Yellow',
  'Brown',
  'Rubber'
];
const WIDTH = 1200;
const HEIGHT = 800;
const SEND_EVERY_MS = 100;

export default function Scribble({ view, game, act, live }: PlayProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [peeking, setPeeking] = useState(false);

  const { cardId } = game.play;
  const [wasArtist] = useState(game.play.drawing as boolean);
  const drawing = wasArtist && game.phase === 'play';
  const { word, peek, holder, guessers } = game.play as {
    word: string | null;
    peek: boolean;
    holder: string | null;
    guessers?: { id: string; name: string }[];
  };

  // The TV only watches, and with two players there's nobody for a guesser to name.
  const canScore = view.you !== null && !!guessers?.length;

  const paint = useCallback(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const scale = WIDTH / 1000;
    strokes.current.forEach(({ color: ink, width, points }) => {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(points[0] * scale, points[1] * scale);
      // A single tap still leaves a dot.
      if (points.length === 2)
        ctx.lineTo(points[0] * scale + 0.1, points[1] * scale);
      for (let i = 2; i < points.length; i += 2)
        ctx.lineTo(points[i] * scale, points[i + 1] * scale);
      ctx.stroke();
    });
  }, []);

  const sendAll = useCallback(() => {
    live?.send('drawing', { cardId, strokes: strokes.current });
  }, [live, cardId]);

  // The artist sends the stroke in progress; everyone else redraws from what arrives.
  useEffect(() => {
    paint();
    if (!live) return undefined;
    if (wasArtist) {
      let index = 0;
      let length = 0;
      const timer = setInterval(() => {
        const all = strokes.current;
        // Undo and Clear send the whole drawing themselves.
        if (index >= all.length) {
          index = Math.max(0, all.length - 1);
          length = all[index]?.points.length ?? 0;
        }
        // Finish off the last stroke sent before moving on to any newer ones.
        for (let i = index; i < all.length; i += 1) {
          const stroke = all[i];
          if (i > index || stroke.points.length !== length) {
            live.send('stroke', { cardId, index: i, stroke });
            index = i;
            length = stroke.points.length;
          }
        }
      }, SEND_EVERY_MS);
      const stop = live.on('need', sendAll);
      return () => {
        clearInterval(timer);
        stop();
      };
    }
    const stopStroke = live.on('stroke', (message) => {
      if (message.cardId !== cardId) return;
      const index = message.index as number;
      // A gap means we missed a stroke, so ask for the whole drawing.
      if (index > strokes.current.length) live.send('need', {});
      else strokes.current[index] = message.stroke as Stroke;
      paint();
    });
    const stopAll = live.on('drawing', (message) => {
      if (message.cardId !== cardId) return;
      strokes.current = message.strokes as Stroke[];
      paint();
    });
    live.send('need', {});
    return () => {
      stopStroke();
      stopAll();
    };
  }, [live, wasArtist, cardId, paint, sendAll]);

  const place = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top].map((n) =>
      Math.round((n / box.width) * 1000)
    );
  };

  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || current.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rubber = color === '#ffffff';
    current.current = { color, width: rubber ? 60 : 12, points: place(event) };
    strokes.current.push(current.current);
    paint();
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!current.current) return;
    current.current.points.push(...place(event));
    paint();
  };

  const change = (next: Stroke[]) => {
    strokes.current = next;
    paint();
    sendAll();
  };

  return (
    <div className="scribble">
      {drawing && (
        <div className="secret">
          {word && (!peek || peeking) && <strong>{word}</strong>}
          {word && peek && (
            <button
              type="button"
              className="light"
              onClick={() => setPeeking(!peeking)}
            >
              {peeking
                ? 'Hide it'
                : 'Everyone look away, then tap to see your word'}
            </button>
          )}
          {!word && holder && (
            <strong>Someone else has your word. Ask to see their phone!</strong>
          )}
        </div>
      )}
      {!wasArtist && word && (
        <div className="secret">
          <strong>{word}</strong>
          <span>
            Show this to {game.turnName} only. You sit this guess out.
          </span>
        </div>
      )}
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        className={drawing ? 'mine' : ''}
        aria-label={drawing ? 'Your drawing' : `${game.turnName}’s drawing`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => {
          current.current = null;
        }}
        onPointerCancel={() => {
          current.current = null;
        }}
      />
      {(drawing || canScore) && (
        <div className="tools">
          {drawing && (
            <div className="inks">
              {COLORS.map((ink, index) => (
                <button
                  type="button"
                  key={ink}
                  className="ink"
                  style={{ background: ink }}
                  aria-label={COLOR_NAMES[index]}
                  aria-pressed={ink === color}
                  onClick={() => setColor(ink)}
                />
              ))}
              <button
                type="button"
                className="light"
                onClick={() => change(strokes.current.slice(0, -1))}
              >
                Undo
              </button>
              <button
                type="button"
                className="light"
                onClick={() => change([])}
              >
                Clear
              </button>
            </div>
          )}
          {canScore && (
            <div className="guessers">
              <span>Who got it?</span>
              {guessers?.map(({ id, name }) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => act('guessed', { by: id, cardId })}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
