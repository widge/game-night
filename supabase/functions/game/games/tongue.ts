import type { Game, Room, Rules } from '../types.ts';
import {
  advance,
  award,
  current,
  draw,
  endTurn,
  finish,
  privatePhones,
  ready,
  startClock,
  topScore
} from '../shared.ts';

const log = (game: Game, got: boolean) =>
  game.card &&
  game.log.push({ title: game.card.puzzle, answer: game.card.answer, got });

function nextCard(room: Room, game: Game) {
  if (!draw(room, game)) endTurn(game);
}

export const tongue: Rules = {
  minPlayers: 2,
  seconds: 30,
  goal: 5,
  begin(room, game, ctx) {
    game.phase = 'play';
    startClock(game, ctx);
    nextCard(room, game);
  },
  expire(_room, game) {
    log(game, false);
    endTurn(game);
  },
  next(_room, game) {
    const roundDone = advance(game);
    if ((roundDone && topScore(game) >= game.goal) || !game.deck.length)
      finish(game);
    else ready(game);
  },
  act(room, game, pid, type) {
    if (game.phase !== 'play') return;
    const reader = current(game);
    const canJudge =
      privatePhones(room, reader).includes(pid) ||
      (game.shown && pid !== reader);
    if (type === 'got' && canJudge) {
      award(room, game, { [reader]: 1 }, 'solved a phrase');
      log(game, true);
      nextCard(room, game);
    } else if (
      (type === 'pass' && pid === reader) ||
      (type === 'missed' && game.shown && pid !== reader)
    ) {
      log(game, false);
      nextCard(room, game);
    } else if (type === 'hint' && pid === reader) {
      game.hint = true;
    } else if (
      type === 'reveal' &&
      pid === reader &&
      !privatePhones(room, reader).length
    ) {
      game.shown = true;
    }
  },
  view(room, game, pid, open) {
    const { card } = game;
    if (!card || game.phase !== 'play') return {};
    const reader = current(game);
    const seesAnswer = game.shown || (pid !== null && pid !== reader && !open);
    return {
      cardId: card.id,
      category: card.category,
      puzzle: card.puzzle,
      hint: game.hint ? card.hint : null,
      answer: seesAnswer ? card.answer : null,
      source: seesAnswer ? card.source : null,
      canJudge: seesAnswer && pid !== null && pid !== reader,
      canReveal:
        pid === reader && !game.shown && !privatePhones(room, reader).length,
      shown: game.shown
    };
  }
};
