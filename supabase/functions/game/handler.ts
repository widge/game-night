import type { Card, GameKind, Payload, Room } from './types.ts';
import { GameError } from './types.ts';
import {
  addPlayer,
  apply,
  createRoom,
  isGameKind,
  needsHost,
  tick,
  view
} from './engine.ts';

export interface Saved {
  room: Room;
  version: number;
  hostUser: string;
  hostSeen: number;
  /** When each player's phone last asked for the game, by player id. */
  seen: Record<string, number>;
}

export interface Store {
  get: (code: string) => Promise<Saved | null>;
  latest: (hostUser: string) => Promise<Saved | null>;
  create: (room: Room, hostUser: string) => Promise<boolean>;
  /** False when someone else saved first. */
  save: (room: Room, version: number) => Promise<boolean>;
  markSeen: (
    code: string,
    seen: Record<string, number>,
    host: boolean
  ) => Promise<void>;
  removeAll: (hostUser: string) => Promise<void>;
  cards: (kind: GameKind) => Promise<Card[]>;
}

const GONE_MS = 20_000;
const SEEN_EVERY_MS = 6_000;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const context = () => ({ now: Date.now(), rand: random });
const newCode = () =>
  Array.from(
    { length: 5 },
    () => LETTERS[Math.floor(random() * LETTERS.length)]
  ).join('');
const newId = () => crypto.randomUUID().slice(0, 8);

async function load(store: Store, code: unknown): Promise<Saved> {
  const saved = await store.get(
    String(code ?? '')
      .toUpperCase()
      .slice(0, 8)
  );
  if (!saved) throw new GameError('That game has ended or the code is wrong');
  return saved;
}

/** Loads, changes and saves a room, trying again if another phone got there first. */
async function change<T>(
  store: Store,
  code: unknown,
  fn: (saved: Saved) => T
): Promise<{ saved: Saved; result: T }> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const saved = await load(store, code);
    const before = JSON.stringify(saved.room);
    const result = fn(saved);
    if (
      JSON.stringify(saved.room) === before ||
      (await store.save(saved.room, saved.version))
    ) {
      return { saved, result };
    }
  }
  throw new GameError('Too many taps at once, try again');
}

/** Anyone we've heard from before, but not lately. */
const awayFrom = ({ room, seen }: Saved, now: number) =>
  room.players
    .map((p) => p.id)
    .filter((id) => seen[id] && now - seen[id] > GONE_MS);

const whoIs = (room: Room, token: unknown) => {
  if (typeof token !== 'string' || !token) return null;
  return room.players.find((p) => p.token === token)?.id ?? null;
};

/** `hostUser` is the signed-in host's user id, already verified by the caller, or null. */
export async function handle(
  store: Store,
  hostUser: string | null,
  body: Payload
): Promise<unknown> {
  const { op } = body;

  if (op === 'create' || op === 'mine') {
    if (!hostUser) throw new GameError('Only the host can start a session');
    if (op === 'mine') {
      const saved = await store.latest(hostUser);
      if (!saved) return { session: null };
      const { room } = saved;
      const host = room.players.find((p) => p.id === room.hostId)!;
      return { session: { code: room.code, token: host.token } };
    }
    await store.removeAll(hostUser);
    const token = crypto.randomUUID();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const room = createRoom(
        newCode(),
        body.name,
        body.onTv === true,
        newId(),
        token,
        body.theme
      );
      if (await store.create(room, hostUser))
        return { session: { code: room.code, token } };
    }
    throw new GameError('Could not start a session, try again');
  }

  if (op === 'join') {
    const token = crypto.randomUUID();
    const { saved } = await change(store, body.code, ({ room }) =>
      addPlayer(room, body.name, newId(), token)
    );
    return { session: { code: saved.room.code, token } };
  }

  if (op === 'close') {
    const { room, hostUser: owner } = await load(store, body.code);
    if (whoIs(room, body.token) !== room.hostId)
      throw new GameError('Only the host can do that');
    await store.removeAll(owner);
    return { closed: true };
  }

  if (op === 'view') {
    let saved = await load(store, body.code);
    const ctx = context();
    const pid = whoIs(saved.room, body.token);
    const isHost = pid === saved.room.hostId;
    const hostAway = ctx.now - saved.hostSeen;
    if (pid && ctx.now - (saved.seen[pid] ?? 0) > SEEN_EVERY_MS) {
      saved.seen = { ...saved.seen, [pid]: ctx.now };
      await store.markSeen(saved.room.code, saved.seen, isHost);
    }

    const autoPause = !isHost && hostAway > GONE_MS && needsHost(saved.room);
    const autoResume = isHost && saved.room.paused?.auto;
    const due =
      !saved.room.paused &&
      !!saved.room.game?.deadline &&
      ctx.now >= saved.room.game.deadline;
    if (autoPause || autoResume || due) {
      ({ saved } = await change(store, body.code, ({ room }) => {
        if (autoResume && room.paused?.auto)
          apply(room, room.hostId, 'resume', {}, [], ctx);
        else if (autoPause && needsHost(room))
          room.paused = { at: ctx.now, auto: true };
        else tick(room, ctx);
      }));
    }
    return view(
      saved.room,
      whoIs(saved.room, body.token),
      Date.now(),
      awayFrom(saved, Date.now())
    );
  }

  if (op === 'act') {
    const payload = (body.payload ?? {}) as Payload;
    const type = String(body.type);
    const deck =
      type === 'start' && isGameKind(payload.kind)
        ? await store.cards(payload.kind)
        : [];
    const { saved } = await change(store, body.code, ({ room }) => {
      const pid = whoIs(room, body.token);
      if (!pid) throw new GameError('You are no longer in this game');
      const ctx = context();
      tick(room, ctx);
      apply(room, pid, type, payload, deck, ctx);
    });
    return view(
      saved.room,
      whoIs(saved.room, body.token),
      Date.now(),
      awayFrom(saved, Date.now())
    );
  }

  throw new GameError('Unknown request');
}
