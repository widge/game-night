import type { Game, Room, Rules, Team } from '../types.ts';
import {
  award,
  draw,
  endTurn,
  finish,
  nameOf,
  ready,
  startClock,
  topScore
} from '../shared.ts';

// `at` counts turns, so the teams take it in turn and each one rotates its own describer.
export const teamUp = (game: Game): Team =>
  game.teams![game.at % game.teams!.length];

export const describer = (game: Game) => {
  const { ids } = teamUp(game);
  return ids[Math.floor(game.at / game.teams!.length) % ids.length];
};

const teamOf = (game: Game, pid: string | null) =>
  game.teams!.find(({ ids }) => pid !== null && ids.includes(pid)) ?? null;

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
    const best = topScore(game);
    const leaders = Object.values(game.scores).filter((n) => n === best).length;
    const equalTurns = game.at % game.teams!.length === 0;
    if (
      (equalTurns && best >= game.goal && leaders === 1) ||
      !game.deck.length
    ) {
      finish(game);
    } else {
      ready(game);
    }
  },
  act(room, game, pid, type) {
    if (game.phase !== 'play') return;
    const team = teamUp(game);
    const mine = teamOf(game, pid);
    const describing = pid === describer(game);
    const rival = mine !== null && mine !== team;
    // Rivals can see the card too, which leaves the describer free to concentrate.
    if (type === 'got' && (describing || rival)) {
      award(room, game, { [team.name]: 1 }, 'guessed a word');
      settle(room, game, true);
    } else if (type === 'pass' && describing) {
      settle(room, game, false, 'Passed');
    } else if (type === 'busted' && rival) {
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
      myTeam: mine?.name ?? null,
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
