import type { Card, Ctx, Game, Room, Theme } from './types.ts';

export const THEMES: Theme[] = ['party', 'christmas'];

export const TEAM_NAMES = ['Santa', 'Rudolph', 'Grinch', 'Elf'];
export const TEAM_SIZE = 2;

export const maxTeams = (players: number) =>
  Math.min(TEAM_NAMES.length, Math.floor(players / TEAM_SIZE));

export const current = (game: Game) => game.order[game.at];

export const nameOf = (room: Room, id: string | null) =>
  room.players.find((p) => p.id === id)?.name ?? 'Someone';

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function award(
  room: Room,
  game: Game,
  changes: Record<string, number>,
  label: string
) {
  Object.entries(changes).forEach(([id, delta]) => {
    game.scores[id] = (game.scores[id] ?? 0) + delta;
  });
  room.last = { changes, label };
}

/** Deals the next card. Returns null when the deck is empty. */
export function draw(room: Room, game: Game): Card | null {
  game.card = game.deck.shift() ?? null;
  game.hint = false;
  game.shown = false;
  if (game.card) (room.used[game.kind] ??= []).push(game.card.id);
  return game.card;
}

export function startClock(game: Game, ctx: Ctx, seconds = game.seconds) {
  game.startedAt = ctx.now;
  game.deadline = ctx.now + seconds * 1000;
}

export function endTurn(game: Game) {
  game.phase = 'summary';
  game.deadline = null;
}

export function finish(game: Game) {
  game.phase = 'over';
  game.deadline = null;
}

export function ready(game: Game) {
  game.phase = 'ready';
  game.deadline = null;
  game.card = null;
  game.log = [];
  game.who = null;
  game.before = { ...game.scores };
}

/** Moves to the next player and returns true when everyone has had a turn. */
export function advance(game: Game): boolean {
  game.at += 1;
  if (game.at < game.order.length) return false;
  game.at = 0;
  game.round += 1;
  return true;
}

export const topScore = (game: Game) =>
  Math.max(...Object.values(game.scores), 0);

/** Phones other than `pid` that can be trusted to show a secret. */
export const privatePhones = (room: Room, pid: string) =>
  room.players
    .map((p) => p.id)
    .filter((id) => id !== pid && !(room.onTv && id === room.hostId));
