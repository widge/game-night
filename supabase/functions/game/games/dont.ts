import type { Game, Room, Rules } from '../types.ts';
import {
  award,
  draw,
  endTurn,
  finish,
  nameOf,
  ready,
  startClock
} from '../shared.ts';

export type Team = 'A' | 'B';

// `at` counts turns, so the teams alternate and each team rotates its own describer.
export const teamUp = (game: Game): Team => (game.at % 2 ? 'B' : 'A');

export const describer = (game: Game) => {
  const team = game.teams![teamUp(game)];
  return team[Math.floor(game.at / 2) % team.length];
};

const teamOf = (game: Game, pid: string | null): Team | null => {
  if (!pid) return null;
  if (game.teams!.A.includes(pid)) return 'A';
  return game.teams!.B.includes(pid) ? 'B' : null;
};

const settle = (room: Room, game: Game, got: boolean, why = '') => {
  if (game.card) game.log.push({ title: game.card.word, answer: why, got });
  game.who = null;
  if (!draw(room, game)) endTurn(game);
};

export const dont: Rules = {
  minPlayers: 4,
  seconds: 45,
  goal: 10,
  begin(room, game, ctx) {
    game.phase = 'play';
    startClock(game, ctx);
    if (!draw(room, game)) endTurn(game);
  },
  expire(_room, game) {
    if (game.card)
      game.log.push({
        title: game.card.word,
        answer: 'Out of time',
        got: false
      });
    endTurn(game);
  },
  next(_room, game) {
    game.at += 1;
    const { A, B } = game.scores;
    const evenTurns = game.at % 2 === 0;
    if (
      (evenTurns && Math.max(A, B) >= game.goal && A !== B) ||
      !game.deck.length
    )
      finish(game);
    else ready(game);
  },
  act(room, game, pid, type) {
    if (game.phase !== 'play') return;
    const team = teamUp(game);
    const describing = pid === describer(game);
    const opponent = teamOf(game, pid) !== null && teamOf(game, pid) !== team;
    if (type === 'got' && describing) {
      award(room, game, { [team]: 1 }, 'guessed a word');
      settle(room, game, true);
    } else if (type === 'pass' && describing) {
      settle(room, game, false, 'Passed');
    } else if (type === 'busted' && opponent) {
      settle(room, game, false, `Banned word, called by ${nameOf(room, pid)}`);
      game.who = pid;
    }
  },
  view(room, game, pid, open) {
    const team = teamUp(game);
    const mine = teamOf(game, pid);
    const describing = pid !== null && pid === describer(game);
    const opponent = mine !== null && mine !== team;
    const seesCard = game.phase === 'play' && !open && (describing || opponent);
    return {
      cardId: game.card?.id,
      teams: game.teams,
      team,
      describer: describer(game),
      myTeam: mine,
      // Who called the last card, shown until the next one is settled.
      calledBy:
        game.phase === 'play' && game.who ? nameOf(room, game.who) : null,
      describing,
      opponent,
      word: seesCard ? game.card?.word : null,
      banned: seesCard ? game.card?.banned : null
    };
  }
};
