import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import type { Card, GameKind, Room } from '../supabase/functions/game/types.ts';
import { GameError } from '../supabase/functions/game/types.ts';
import { handle } from '../supabase/functions/game/handler.ts';
import type { Saved, Store } from '../supabase/functions/game/handler.ts';

const FILES: Record<GameKind, string> = {
  tongue: 'cards/cards.json',
  bomb: 'cards/bomb.json',
  emoji: 'cards/emoji/emoji.json',
  dont: 'cards/dont.json',
  draw: 'cards/draw.json'
};

export const readDeck = (kind: GameKind): Card[] =>
  JSON.parse(readFileSync(FILES[kind], 'utf8')).map((card: Card) => ({
    ...card,
    id: String(card.id)
  }));

export function memoryStore(
  cards: Store['cards'] = async (kind) => readDeck(kind)
): Store {
  const rooms = new Map<string, Saved>();
  const copy = (saved?: Saved) => (saved ? structuredClone(saved) : null);
  return {
    cards,
    get: async (code) => copy(rooms.get(code)),
    latest: async (user) =>
      copy([...rooms.values()].reverse().find((r) => r.hostUser === user)),
    create: async (room: Room, hostUser) => {
      if (rooms.has(room.code)) return false;
      rooms.set(room.code, {
        room: structuredClone(room),
        version: 1,
        hostUser,
        hostSeen: Date.now()
      });
      return true;
    },
    save: async (room, version) => {
      const saved = rooms.get(room.code);
      if (!saved || saved.version !== version) return false;
      rooms.set(room.code, {
        ...saved,
        room: structuredClone(room),
        version: version + 1
      });
      return true;
    },
    seen: async (code) => {
      const saved = rooms.get(code);
      if (saved) saved.hostSeen = Date.now();
    },
    removeAll: async (user) => {
      [...rooms].forEach(
        ([code, saved]) => saved.hostUser === user && rooms.delete(code)
      );
    }
  };
}

/** Runs the real game handler inside `pnpm dev`, so no Supabase is needed locally. */
export function devApi(): Plugin {
  const store = memoryStore();
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/game', async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        res.setHeader('Content-Type', 'application/json');
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
          res.end(JSON.stringify(await handle(store, 'dev-host', body)));
        } catch (error) {
          res.statusCode = error instanceof GameError ? 400 : 500;
          if (!(error instanceof GameError)) console.error(error);
          res.end(JSON.stringify({ error: (error as Error).message }));
        }
      });
    }
  };
}
