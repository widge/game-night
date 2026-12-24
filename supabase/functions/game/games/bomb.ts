import type { Ctx, Game, Rules } from '../types.ts';
import {
  award,
  current,
  draw,
  endTurn,
  finish,
  nameOf,
  ready
} from '../shared.ts';

const alive = (game: Game) => game.order.filter((id) => game.scores[id] > 0);

function toNextAlive(game: Game) {
  for (let i = 0; i < game.order.length; i += 1) {
    game.at = (game.at + 1) % game.order.length;
    if (game.scores[current(game)] > 0) return;
  }
}

const lightFuse = (game: Game, ctx: Ctx) => {
  game.startedAt = ctx.now;
  // Between a third of the maximum and the maximum, so nobody can count it out.
  game.deadline =
    ctx.now + game.seconds * 1000 * (1 / 3 + (ctx.rand() * 2) / 3);
};

export const bomb: Rules = {
  minPlayers: 2,
  seconds: 45,
  goal: 3,
  begin(room, game, ctx) {
    if (!draw(room, game)) {
      finish(game);
      return;
    }
    game.phase = 'play';
    lightFuse(game, ctx);
  },
  expire(room, game) {
    const victim = current(game);
    game.who = victim;
    award(room, game, { [victim]: -1 }, 'was holding the bomb');
    game.log = [
      {
        title: game.card?.category ?? '',
        answer: `${nameOf(room, victim)} went bang`,
        got: false
      }
    ];
    endTurn(game);
  },
  next(_room, game) {
    if (alive(game).length <= 1 || !game.deck.length) {
      finish(game);
      return;
    }
    if (game.scores[current(game)] <= 0) toNextAlive(game);
    ready(game);
  },
  act(_room, game, pid, type) {
    if (type === 'pass' && game.phase === 'play' && pid === current(game))
      toNextAlive(game);
  },
  view(_room, game, pid) {
    // The deadline is never sent: see `secretClock` in engine.ts.
    return {
      cardId: game.card?.id,
      category: game.phase === 'play' ? game.card?.category : null,
      holding: game.phase === 'play' && pid === current(game),
      victim: game.phase === 'summary' ? game.who : null
    };
  }
};
