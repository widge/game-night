import type {
  Card,
  Ctx,
  Game,
  GameKind,
  Payload,
  Player,
  Room,
  Rules
} from './types.ts';
import { GameError } from './types.ts';
import { current, nameOf, ready, shuffle, topScore } from './shared.ts';
import { tongue } from './games/tongue.ts';
import { bomb } from './games/bomb.ts';
import { emoji } from './games/emoji.ts';
import { describer, dont, teamUp } from './games/dont.ts';
import { drawing } from './games/draw.ts';

const RULES: Record<GameKind, Rules> = {
  tongue,
  bomb,
  emoji,
  dont,
  draw: drawing
};

export const MAX_PLAYERS = 8;
const TEAM_NAMES = { A: 'Team Holly', B: 'Team Ivy' };

const HOST_ACTIONS = [
  'start',
  'pause',
  'resume',
  'skip',
  'undo',
  'score',
  'remove',
  'restart',
  'end',
  'onTv'
];

export const isGameKind = (kind: unknown): kind is GameKind =>
  typeof kind === 'string' && kind in RULES;

function cleanName(name: unknown): string {
  const clean = String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
  if (!clean) throw new GameError('Type a name first');
  return clean;
}

export function addPlayer(
  room: Room,
  rawName: unknown,
  id: string,
  token: string
): Player {
  const name = cleanName(rawName);
  if (room.players.length >= MAX_PLAYERS)
    throw new GameError(`This game is full (${MAX_PLAYERS} players)`);
  if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new GameError('Someone already has that name');
  }
  const player = { id, name, token, wins: 0 };
  room.players.push(player);

  const { game } = room;
  if (game && game.phase !== 'over') {
    if (game.teams) {
      const { A, B } = game.teams;
      (B.length < A.length ? B : A).push(id);
    } else {
      game.order.push(id);
      // A latecomer to Time Bomb gets as many lives as the weakest survivor.
      const lives = Object.values(game.scores).filter((n) => n > 0);
      game.scores[id] = game.kind === 'bomb' ? Math.min(...lives) : 0;
      game.before[id] = game.scores[id];
    }
  }
  return player;
}

export function createRoom(
  code: string,
  hostName: unknown,
  onTv: boolean,
  id: string,
  token: string
): Room {
  const room: Room = {
    code,
    hostId: id,
    players: [],
    onTv,
    paused: null,
    game: null,
    used: {},
    last: null
  };
  addPlayer(room, hostName, id, token);
  return room;
}

export function winners(game: Game): string[] {
  const best = topScore(game);
  if (game.kind !== 'bomb' && best <= 0) return [];
  const top = Object.keys(game.scores).filter((id) => game.scores[id] === best);
  return game.teams
    ? top.flatMap((team) => game.teams![team as 'A' | 'B'])
    : top;
}

function closeGame(room: Room) {
  if (room.game?.phase === 'over') {
    const won = winners(room.game);
    room.players
      .filter((p) => won.includes(p.id))
      .forEach((p) => {
        p.wins += 1;
      });
  }
  room.game = null;
  room.last = null;
  room.paused = null;
}

const clamp = (value: unknown, fallback: number, min: number, max: number) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0
    ? Math.min(max, Math.max(min, n))
    : fallback;
};

/** The host's teams if they chose any, otherwise an even random split. */
function pickTeams(room: Room, chosen: unknown, shuffled: string[]) {
  if (!chosen) {
    const half = Math.ceil(shuffled.length / 2);
    return { A: shuffled.slice(0, half), B: shuffled.slice(half) };
  }
  const { A, B } = chosen as Record<'A' | 'B', unknown>;
  const teams = {
    A: Array.isArray(A) ? A.map(String) : [],
    B: Array.isArray(B) ? B.map(String) : []
  };
  const picked = [...teams.A, ...teams.B];
  const everyone = room.players.every((p) => picked.includes(p.id));
  if (!everyone || picked.length !== room.players.length) {
    throw new GameError('The players have changed, so check the teams again');
  }
  if (teams.A.length < 2 || teams.B.length < 2)
    throw new GameError('Each team needs two people');
  return teams;
}

function start(room: Room, payload: Payload, deck: Card[], ctx: Ctx) {
  const { kind } = payload;
  if (!isGameKind(kind)) throw new GameError('Unknown game');
  const rules = RULES[kind];
  if (room.players.length < rules.minPlayers)
    throw new GameError(`This one needs ${rules.minPlayers} players`);
  closeGame(room);

  // Cards stay used all night, until too few are left for a proper game.
  const used = new Set(room.used[kind] ?? []);
  let fresh = deck.filter((card) => !used.has(card.id));
  if (fresh.length < Math.min(15, deck.length)) {
    room.used[kind] = [];
    fresh = deck;
  }
  if (!fresh.length)
    throw new GameError('There are no cards for this game yet');

  const goal = clamp(payload.goal, rules.goal, 1, 30);
  const order = shuffle(
    room.players.map((p) => p.id),
    ctx.rand
  );
  const teams = kind === 'dont' ? pickTeams(room, payload.teams, order) : null;
  const scorers = teams ? ['A', 'B'] : order;
  const game: Game = {
    kind,
    phase: 'ready',
    order,
    at: 0,
    round: 1,
    seconds: clamp(payload.seconds, rules.seconds, 10, 180),
    goal,
    startedAt: ctx.now,
    deadline: null,
    scores: Object.fromEntries(
      scorers.map((id) => [id, kind === 'bomb' ? goal : 0])
    ),
    before: {},
    deck: shuffle(fresh, ctx.rand),
    card: null,
    log: [],
    hint: false,
    shown: false,
    who: null,
    worth: 0,
    teams
  };
  ready(game);
  room.game = game;
}

function remove(room: Room, id: string) {
  if (id === room.hostId) throw new GameError("You can't remove yourself");
  room.players = room.players.filter((p) => p.id !== id);
  const { game } = room;
  if (!game || game.phase === 'over') return;

  const enough = room.players.length >= RULES[game.kind].minPlayers;
  if (game.teams) {
    const wasDescribing = describer(game) === id;
    game.teams = {
      A: game.teams.A.filter((p) => p !== id),
      B: game.teams.B.filter((p) => p !== id)
    };
    if (!enough || game.teams.A.length < 2 || game.teams.B.length < 2)
      closeGame(room);
    else if (wasDescribing) ready(game);
    return;
  }

  const index = game.order.indexOf(id);
  const involved = current(game) === id || game.who === id;
  game.order = game.order.filter((p) => p !== id);
  delete game.scores[id];
  delete game.before[id];
  if (
    !enough ||
    (game.kind === 'bomb' &&
      Object.values(game.scores).filter((n) => n > 0).length < 2)
  ) {
    closeGame(room);
    return;
  }
  if (index >= 0 && index < game.at) game.at -= 1;
  if (game.at >= game.order.length) game.at = 0;
  if (involved) {
    if (game.kind === 'bomb')
      while (game.scores[current(game)] <= 0)
        game.at = (game.at + 1) % game.order.length;
    ready(game);
  }
}

function resume(room: Room, now: number) {
  if (!room.paused) return;
  const gap = now - room.paused.at;
  if (room.game) {
    room.game.startedAt += gap;
    if (room.game.deadline) room.game.deadline += gap;
  }
  room.paused = null;
}

function hostAction(
  room: Room,
  type: string,
  payload: Payload,
  deck: Card[],
  ctx: Ctx
) {
  const { game } = room;
  if (type === 'start') start(room, payload, deck, ctx);
  else if (type === 'onTv') room.onTv = payload.on === true;
  else if (type === 'remove') remove(room, String(payload.id));
  else if (type === 'end') closeGame(room);
  else if (type === 'pause') room.paused ??= { at: ctx.now, auto: false };
  else if (type === 'resume') resume(room, ctx.now);
  else if (!game) return;
  else if (type === 'skip') {
    resume(room, ctx.now);
    const rules = RULES[game.kind];
    if (game.phase === 'summary') rules.next(room, game, ctx);
    else if (game.phase === 'ready') {
      game.phase = 'summary';
      rules.next(room, game, ctx);
    } else if (game.kind === 'bomb')
      ready(game); // no one loses a life for a skipped bomb
    else if (game.phase === 'judge') {
      game.who = null;
      game.phase = 'play';
      rules.expire(room, game, ctx);
    } else if (game.phase === 'play') rules.expire(room, game, ctx);
  } else if (type === 'restart' && game.phase !== 'over') {
    resume(room, ctx.now);
    game.scores = { ...game.before };
    room.last = null;
    ready(game);
  } else if (type === 'undo' && room.last) {
    Object.entries(room.last.changes).forEach(([id, delta]) => {
      if (id in game.scores) game.scores[id] -= delta;
    });
    room.last = null;
  } else if (type === 'score') {
    const id = String(payload.id);
    if (id in game.scores) game.scores[id] += payload.up === true ? 1 : -1;
    if (game.kind === 'bomb' && game.scores[id] < 0) game.scores[id] = 0;
  }
}

/** Runs the clock forward. Returns true if anything changed. */
export function tick(room: Room, ctx: Ctx): boolean {
  const { game } = room;
  if (!game || room.paused || !game.deadline || ctx.now < game.deadline)
    return false;
  RULES[game.kind].expire(room, game, ctx);
  return true;
}

export const needsHost = (room: Room) => !!room.game?.deadline && !room.paused;

export function apply(
  room: Room,
  pid: string,
  type: string,
  payload: Payload,
  deck: Card[],
  ctx: Ctx
) {
  if (type === 'leave') {
    if (pid !== room.hostId) remove(room, pid);
    return;
  }
  if (HOST_ACTIONS.includes(type)) {
    if (pid !== room.hostId) throw new GameError('Only the host can do that');
    hostAction(room, type, payload, deck, ctx);
    return;
  }
  const { game } = room;
  if (!game || room.paused) return;
  // A tap that was meant for a card that has already gone, such as two people pressing "Got it".
  if (payload.cardId !== undefined && payload.cardId !== game.card?.id) return;

  if (type === 'begin') {
    const turnOf = game.teams ? describer(game) : current(game);
    const anyone = game.kind === 'emoji';
    if (
      game.phase === 'ready' &&
      (anyone || pid === turnOf || pid === room.hostId)
    ) {
      RULES[game.kind].begin(room, game, ctx);
    }
  } else if (type === 'next') {
    if (game.phase === 'summary' && payload.turn === turnKey(game))
      RULES[game.kind].next(room, game, ctx);
  } else {
    RULES[game.kind].act(room, game, pid, type, payload, ctx);
  }
}

/** Identifies a turn, so two people pressing "Next" only move on once. */
const turnKey = (game: Game) => `${game.round}-${game.at}-${game.deck.length}`;

function viewGame(
  room: Room,
  game: Game,
  pid: string | null,
  open: boolean,
  now: number
) {
  const secretClock = game.kind === 'bomb';
  const turnOf =
    game.kind === 'emoji' ? null : game.teams ? describer(game) : current(game);
  const names = (id: string) =>
    game.teams ? TEAM_NAMES[id as 'A' | 'B'] : nameOf(room, id);
  return {
    kind: game.kind,
    phase: game.phase,
    round: game.round,
    goal: game.goal,
    seconds: game.seconds,
    deadline: secretClock ? null : game.deadline,
    turnId: turnOf,
    turnName: turnOf && nameOf(room, turnOf),
    turnKey: turnKey(game),
    yours: pid !== null && pid === turnOf,
    team: game.teams && TEAM_NAMES[teamUp(game)],
    scores: Object.entries(game.scores)
      .map(([id, score]) => ({ id, name: names(id), score }))
      .sort((a, b) => b.score - a.score),
    log: game.phase === 'summary' ? game.log : [],
    winners:
      game.phase === 'over' ? winners(game).map((id) => nameOf(room, id)) : [],
    play: RULES[game.kind].view(room, game, pid, open, now)
  };
}

export function view(
  room: Room,
  pid: string | null,
  now: number,
  away: string[] = []
) {
  const at = room.paused?.at ?? now;
  const open = pid === null || (room.onTv && pid === room.hostId);
  return {
    code: room.code,
    now: at,
    you: pid,
    isHost: pid === room.hostId,
    onTv: room.onTv,
    hostName: nameOf(room, room.hostId),
    paused: room.paused && (room.paused.auto ? 'auto' : 'host'),
    players: room.players.map(({ id, name, wins }) => ({
      id,
      name,
      wins,
      host: id === room.hostId,
      away: away.includes(id)
    })),
    undo: pid === room.hostId ? (room.last?.label ?? null) : null,
    game: room.game && viewGame(room, room.game, pid, open, at)
  };
}

export type View = ReturnType<typeof view>;
export type GameView = NonNullable<View['game']>;
