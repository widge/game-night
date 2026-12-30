import type { Game, Room, Rules } from '../types.ts';
import {
  advance,
  award,
  current,
  draw as deal,
  endTurn,
  finish,
  nameOf,
  privatePhones,
  ready,
  startClock
} from '../shared.ts';

const settle = (room: Room, game: Game, by: string | null) => {
  if (game.card) {
    game.log = [
      {
        title: game.card.word,
        answer: by ? `${nameOf(room, by)} got it` : 'Nobody got it',
        got: !!by
      }
    ];
  }
  endTurn(game);
};

export const drawing: Rules = {
  minPlayers: 2,
  seconds: 75,
  goal: 2,
  begin(room, game, ctx) {
    if (!deal(room, game)) {
      finish(game);
      return;
    }
    const artist = current(game);
    // A mirrored artist can't be shown the word, so another phone holds it and sits this one out.
    const helpers = privatePhones(room, artist);
    game.who =
      room.onTv && artist === room.hostId && room.players.length > 2
        ? helpers[Math.floor(ctx.rand() * helpers.length)]
        : null;
    game.phase = 'play';
    startClock(game, ctx);
  },
  expire(room, game) {
    settle(room, game, null);
  },
  next(_room, game) {
    advance(game);
    if (game.round > game.goal || !game.deck.length) finish(game);
    else ready(game);
  },
  act(room, game, pid, type, payload) {
    if (type !== 'guessed' || game.phase !== 'play') return;
    const artist = current(game);
    const by = String(payload.by);
    // Anyone can say who got it, except for themselves.
    if (by === pid || by === artist || by === game.who) return;
    if (!game.order.includes(by)) return;
    award(room, game, { [by]: 2, [artist]: 1 }, 'guessed the drawing');
    settle(room, game, by);
  },
  view(room, game, pid, open) {
    // The drawing stays up on the summary, so phones still need to know which card it was.
    if (game.phase !== 'play') return { cardId: game.card?.id };
    const artist = current(game);
    const holder = game.who ?? artist;
    // With only two players there is no spare phone, so a mirrored artist has to peek at their own.
    const mustPeek = open && pid === artist && !game.who;
    return {
      cardId: game.card?.id,
      holder: game.who,
      drawing: pid === artist,
      word:
        pid === holder && pid !== null && (!open || mustPeek)
          ? game.card?.word
          : null,
      peek: mustPeek,
      guessers: game.order
        .filter((id) => id !== artist && id !== game.who && id !== pid)
        .map((id) => ({ id, name: nameOf(room, id) }))
    };
  }
};
