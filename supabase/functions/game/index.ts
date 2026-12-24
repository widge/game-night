import { createClient } from 'npm:@supabase/supabase-js@2';
import { GameError } from './types.ts';
import type { Card, Room } from './types.ts';
import { handle } from './handler.ts';
import type { Saved, Store } from './handler.ts';

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {
    auth: { persistSession: false }
  }
);

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info',
  'Content-Type': 'application/json'
};

interface Row {
  state: Room;
  version: number;
  host_user: string;
  host_seen: string;
  players_seen: Record<string, number>;
}

const COLUMNS = 'state, version, host_user, host_seen, players_seen';

const toSaved = (row: Row | null): Saved | null =>
  row && {
    room: row.state,
    version: row.version,
    hostUser: row.host_user,
    hostSeen: Date.parse(row.host_seen),
    seen: row.players_seen
  };

// A failed query must never look like "no such game".
function check<T>({
  data,
  error
}: {
  data: T;
  error: { message: string } | null;
}): T {
  if (error) throw new Error(error.message);
  return data;
}

const store: Store = {
  get: async (code) =>
    toSaved(
      check(
        await db.from('rooms').select(COLUMNS).eq('code', code).maybeSingle()
      ) as Row | null
    ),
  latest: async (user) =>
    toSaved(
      check(
        await db
          .from('rooms')
          .select(COLUMNS)
          .eq('host_user', user)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      ) as Row | null
    ),
  create: async (room, user) => {
    const { error } = await db
      .from('rooms')
      .insert({ code: room.code, host_user: user, state: room });
    if (error && error.code !== '23505') throw new Error(error.message);
    return !error;
  },
  save: async (room, version) => {
    const rows = check(
      await db
        .from('rooms')
        .update({ state: room, version: version + 1 })
        .eq('code', room.code)
        .eq('version', version)
        .select('code')
    );
    return !!rows?.length;
  },
  // shortcut: two phones checking in at once can lose one entry, which its next check-in puts back.
  markSeen: async (code, seen, host) => {
    const change = {
      players_seen: seen,
      ...(host && { host_seen: new Date().toISOString() })
    };
    check(await db.from('rooms').update(change).eq('code', code));
  },
  removeAll: async (user) => {
    check(await db.from('rooms').delete().eq('host_user', user));
  },
  cards: async (kind) => {
    const rows =
      check(await db.from('cards').select('id, data').eq('game', kind)) ?? [];
    return rows.map((row) => ({ ...row.data, id: row.id }) as Card);
  }
};

/** Only a signed-in user listed in `hosts` counts as the host. */
async function verifiedHost(req: Request): Promise<string | null> {
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) return null;
  const { data } = await db.auth.getUser(jwt);
  if (!data.user) return null;
  const row = check(
    await db
      .from('hosts')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle()
  );
  return row ? data.user.id : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  try {
    const body = await req.json();
    const host =
      body.op === 'create' || body.op === 'mine'
        ? await verifiedHost(req)
        : null;
    return new Response(JSON.stringify(await handle(store, host, body)), {
      headers
    });
  } catch (error) {
    if (error instanceof GameError) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers
      });
    }
    console.error(error);
    return new Response(
      JSON.stringify({ error: 'Something went wrong, try again' }),
      { status: 500, headers }
    );
  }
});
