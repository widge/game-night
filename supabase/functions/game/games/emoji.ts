import type { Ctx, Game, Room, Rules } from '../types.ts';
import { award, draw, endTurn, finish, nameOf, startClock } from '../shared.ts';

const SPEAK_SECONDS = 8;

const elapsed = (game: Game, now: number) =>
  (now - game.startedAt) / (game.seconds * 1000);

/** The answer as blanks, with letters filling in from a third of the way through. */
export function letters(answer: string, progress: number): string {
  const spots = [...answer].flatMap((ch, i) =>
    /[a-z0-9]/i.test(ch) ? [i] : []
  );
  const share =
    progress < 1 / 3 ? 0 : Math.min(0.6, (progress - 1 / 3) * 0.9 + 0.1);
  const order = [...spots].sort(
    (a, b) => ((a * 7919 + 13) % 101) - ((b * 7919 + 13) % 101)
  );
  const open = new Set(order.slice(0, Math.floor(spots.length * share)));
  return [...answer]
    .map((ch, i) => (spots.includes(i) && !open.has(i) ? '_' : ch))
    .join('');
}

function deal(room: Room, game: Game, ctx: Ctx) {
  game.log = [];
  game.who = null;
  game.before = { ...game.scores };
  if (!draw(room, game)) {
    finish(game);
    return;
  }
  game.phase = 'play';
  startClock(game, ctx);
}

const settle = (room: Room, game: Game, got: boolean) => {
  if (!game.card) return;
  const entry = { title: game.card.puzzle, answer: game.card.answer, got };
  game.log = [game.who ? { ...entry, by: nameOf(room, game.who) } : entry];
  endTurn(game);
};

export const emoji: Rules = {
  minPlayers: 2,
  seconds: 40,
  goal: 10,
  begin: deal,
  expire(room, game) {
    if (game.phase === 'judge') {
      game.shown = true;
      game.deadline = null;
    } else {
      settle(room, game, false);
    }
  },
  next(room, game, ctx) {
    game.round += 1;
    if (game.round > game.goal) finish(game);
    else deal(room, game, ctx);
  },
  act(room, game, pid, type, _payload, ctx) {
    if (type === 'buzz' && game.phase === 'play') {
      const progress = elapsed(game, ctx.now);
      game.who = pid;
      game.worth = progress < 1 / 3 ? 3 : progress < 2 / 3 ? 2 : 1;
      game.phase = 'judge';
      game.deadline = ctx.now + SPEAK_SECONDS * 1000;
    } else if (type === 'reveal' && game.phase === 'judge') {
      game.shown = true;
      game.deadline = null;
    } else if (
      (type === 'got' || type === 'missed') &&
      game.phase === 'judge' &&
      game.shown &&
      pid !== game.who
    ) {
      const got = type === 'got';
      award(
        room,
        game,
        { [game.who!]: got ? game.worth : -1 },
        got ? 'cracked the emoji' : 'buzzed too soon'
      );
      settle(room, game, got);
    }
  },
  view(_room, game, pid, _open, now) {
    const { card } = game;
    if (!card || (game.phase !== 'play' && game.phase !== 'judge')) return {};
    return {
      cardId: card.id,
      category: card.category,
      puzzle: card.puzzle,
      letters: letters(
        card.answer,
        game.phase === 'play' ? elapsed(game, now) : 0
      ),
      buzzer: game.who,
      worth: game.worth,
      answer: game.shown ? card.answer : null,
      canJudge: game.shown && pid !== null && pid !== game.who
    };
  }
};
