import { describe, expect, it } from 'vitest';
import { memoryStore } from '../dev/server.ts';
import {
  addPlayer,
  apply,
  createRoom,
  tick,
  view,
  winners
} from '../supabase/functions/game/engine.ts';
import { randomTeams, syncTeams } from '../src/TeamPicker.tsx';
import { maxTeams } from '../supabase/functions/game/shared.ts';
import { letters } from '../supabase/functions/game/games/emoji.ts';
import { handle } from '../supabase/functions/game/handler.ts';
import type {
  Card,
  GameKind,
  Payload,
  Room
} from '../supabase/functions/game/types.ts';

const decks: Record<GameKind, Card[]> = {
  tongue: Array.from({ length: 40 }, (_, i) => ({
    id: `t${i}`,
    category: 'Film',
    puzzle: `puzzle ${i}`,
    answer: `SECRET ${i}`,
    hint: 'The',
    source: ''
  })),
  bomb: Array.from({ length: 40 }, (_, i) => ({
    id: `b${i}`,
    category: `category ${i}`
  })),
  emoji: Array.from({ length: 40 }, (_, i) => ({
    id: `e${i}`,
    category: 'Film',
    puzzle: '🎄',
    answer: `SECRET ${i}`
  })),
  dont: Array.from({ length: 90 }, (_, i) => ({
    id: `d${i}`,
    word: `SECRET ${i}`,
    banned: ['a', 'b', 'c', 'd', 'e']
  })),
  draw: Array.from({ length: 40 }, (_, i) => ({
    id: `w${i}`,
    word: `SECRET ${i}`
  }))
};

let seed = 1;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function setup(
  kind: GameKind,
  count: number,
  onTv = false,
  options: Payload = {}
) {
  const room = createRoom('ABCDE', 'P0', onTv, 'p0', 't0');
  for (let i = 1; i < count; i += 1) addPlayer(room, `P${i}`, `p${i}`, `t${i}`);
  const clock = { now: 1_000_000 };
  const act = (pid: string, type: string, payload: Payload = {}) =>
    apply(room, pid, type, payload, decks[kind], { now: clock.now, rand });
  act('p0', 'start', { kind, ...options });
  const see = (pid: string | null) => view(room, pid, clock.now).game!;
  const wait = (ms: number) => {
    clock.now += ms;
    return tick(room, { now: clock.now, rand });
  };
  const next = (pid = 'p0') => act(pid, 'next', { turn: see(pid).turnKey });
  return { room, act, see, wait, next, clock };
}

const ids = (room: Room) => room.players.map((p) => p.id);
const leaks = (value: unknown) => JSON.stringify(value).includes('SECRET');

describe('Tongue Tied', () => {
  it('hides the answer from the reader and shows it to everyone else', () => {
    const { act, see, room } = setup('tongue', 4);
    const reader = see('p0').turnId!;
    act(reader, 'begin');
    ids(room).forEach((id) => expect(leaks(see(id))).toBe(id !== reader));
    expect(leaks(see(null))).toBe(false);
  });

  it('never puts an answer on a mirrored host screen, or lets the host judge', () => {
    const { act, see, room } = setup('tongue', 3, true);
    while (see('p0').yours) act('p0', 'skip');
    const reader = see('p0').turnId!;
    act(reader, 'begin');
    expect(leaks(see('p0'))).toBe(false);
    act('p0', 'got');
    expect(room.game!.scores[reader]).toBe(0);
  });

  it('counts one point when two people press "Got it" together', () => {
    const { act, see, room } = setup('tongue', 3);
    const reader = see('p0').turnId!;
    act(reader, 'begin');
    const cardId = see(reader).play.cardId;
    ids(room)
      .filter((id) => id !== reader)
      .forEach((id) => act(id, 'got', { cardId }));
    expect(room.game!.scores[reader]).toBe(1);
  });

  it('lets a mirrored two-player game reveal the answer to judge it', () => {
    const { act, see, room } = setup('tongue', 2, true);
    if (see('p0').yours) act('p0', 'skip');
    act('p1', 'begin');
    expect(see('p1').play.canReveal).toBe(true);
    act('p1', 'reveal');
    act('p0', 'got');
    expect(room.game!.scores.p1).toBe(1);
  });

  it('ends on time, gives everyone equal turns and counts the win', () => {
    const { act, see, wait, next, room } = setup('tongue', 3, false, {
      goal: 1
    });
    let turns = 0;
    while (see('p0').phase !== 'over') {
      const reader = see('p0').turnId!;
      act(reader, 'begin');
      if (turns === 0)
        act(
          ids(room).find((id) => id !== reader)!,
          'got'
        );
      expect(wait(29_000)).toBe(false);
      expect(wait(1_000)).toBe(true);
      next();
      turns += 1;
    }
    expect(turns).toBe(3);
    const [winner] = winners(room.game!);
    act('p0', 'end');
    expect(room.players.find((p) => p.id === winner)!.wins).toBe(1);
  });
});

describe('Time Bomb', () => {
  it('passes only from the holder, hides the clock and leaves one winner', () => {
    const { act, see, wait, next, room } = setup('bomb', 5);
    let guard = 0;
    while (see('p0').phase !== 'over' && guard < 100) {
      act(see('p0').turnId!, 'begin');
      const holder = see('p0').turnId!;
      expect(see(holder).deadline).toBeNull();
      act(
        ids(room).find((id) => id !== holder)!,
        'pass'
      );
      expect(see('p0').turnId).toBe(holder);
      act(holder, 'pass');
      expect(see('p0').turnId).not.toBe(holder);
      expect(room.game!.scores[see('p0').turnId!]).toBeGreaterThan(0);
      expect(wait(14_000)).toBe(false);
      wait(32_000);
      next();
      guard += 1;
    }
    expect(guard).toBe(
      3 * 4 +
        (room.game!.goal -
          winners(room.game!).map((id) => room.game!.scores[id])[0])
    );
    expect(winners(room.game!)).toHaveLength(1);
  });
});

describe('Emoji Phrases', () => {
  it('takes the first buzz, hides the answer until revealed, then scores it', () => {
    const { act, see, room } = setup('emoji', 3);
    act('p1', 'begin');
    act('p1', 'buzz');
    act('p2', 'buzz');
    expect(see('p0').play.buzzer).toBe('p1');
    ids(room).forEach((id) => expect(leaks(see(id))).toBe(false));
    act('p1', 'reveal');
    act('p1', 'got');
    expect(room.game!.scores.p1).toBe(0);
    act('p2', 'got');
    expect(room.game!.scores.p1).toBe(3);
  });

  it('reveals by itself if the buzzer dithers, and takes a point for a wrong answer', () => {
    const { act, see, wait, room } = setup('emoji', 2);
    act('p0', 'begin');
    act('p0', 'buzz');
    wait(8_000);
    expect(leaks(see('p1'))).toBe(true);
    act('p1', 'missed');
    expect(room.game!.scores.p0).toBe(-1);
  });

  it('fills in letters over time but never all of them', () => {
    expect(letters("It's Me 2", 0)).toBe("__'_ __ _");
    const late = letters('Something Long Here', 1);
    expect(late).toMatch(/[a-z]/i);
    expect(late).toContain('_');
  });
});

describe("Don't Say It", () => {
  it('needs four players', () => {
    expect(() => setup('dont', 3)).toThrow('needs 4');
  });

  it('shows the card to the describer and opponents, never to teammates or the TV', () => {
    const { act, see, room } = setup('dont', 6);
    const describer = see('p0').turnId!;
    act(describer, 'begin');
    const mine = room.game!.teams!.find((team) =>
      team.ids.includes(describer)
    )!;
    ids(room).forEach((id) =>
      expect(leaks(see(id))).toBe(id === describer || !mine.ids.includes(id))
    );
    expect(leaks(see(null))).toBe(false);
  });

  it('lets only opponents call a banned word, and finishes with a winning team', () => {
    const { act, see, wait, next, room } = setup('dont', 4, false, { goal: 3 });
    let guard = 0;
    while (see('p0').phase !== 'over' && guard < 40) {
      const describer = see('p0').turnId!;
      act(describer, 'begin');
      act(describer, 'busted');
      expect(room.game!.log).toHaveLength(0);
      if (room.game!.teams![0].ids.includes(describer)) act(describer, 'got');
      wait(45_000);
      next();
      guard += 1;
    }
    expect(Object.values(room.game!.scores).sort()).toEqual([0, 3]);
    expect(winners(room.game!)).toHaveLength(2);
  });
});

describe('Team picker', () => {
  const people = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `p${i}`,
      name: `P${i}`,
      wins: 0,
      host: i === 0,
      away: false
    }));

  it('offers more teams for more players', () => {
    expect([4, 5, 6, 7, 8].map(maxTeams)).toEqual([2, 2, 3, 3, 4]);
  });

  it('settles on the same fair teams every time as people come and go', () => {
    const picked = randomTeams(people(8), 4);
    expect(picked.map((t) => t.ids.length)).toEqual([2, 2, 2, 2]);
    const five = syncTeams(people(5), picked);
    expect(five).toHaveLength(2);
    expect(five).toEqual(syncTeams(people(5), picked));
    expect(five.flatMap((t) => t.ids).sort()).toEqual([
      'p0',
      'p1',
      'p2',
      'p3',
      'p4'
    ]);
    expect(
      syncTeams(people(8), randomTeams(people(6), 2)).flatMap((t) => t.ids)
    ).toHaveLength(8);
  });
});

describe('Picking teams', () => {
  const teams = [
    { name: 'Grinch', ids: ['p0', 'p3'] },
    { name: 'Elf', ids: ['p1', 'p2'] }
  ];
  const four = [
    { name: 'Elf', ids: ['p0', 'p1'] },
    { name: 'Santa', ids: ['p2', 'p3'] },
    { name: 'Rudolph', ids: ['p4', 'p5'] },
    { name: 'Grinch', ids: ['p6', 'p7'] }
  ];

  it('uses the teams the host picked', () => {
    expect(setup('dont', 4, false, { teams }).room.game!.teams).toEqual(teams);
  });

  it('refuses lopsided, missing, invented or oddly named teams', () => {
    const with2 = (a: string[], b: string[]) => [
      { name: 'Elf', ids: a },
      { name: 'Santa', ids: b }
    ];
    [
      with2(['p0'], ['p1', 'p2', 'p3']),
      with2(['p0', 'p3'], ['p1']),
      with2(['p0', 'p3'], ['p1', 'nobody']),
      with2(['p0', 'p0'], ['p1', 'p2']),
      [{ name: 'Elf', ids: ['p0', 'p1', 'p2', 'p3'] }],
      [teams[0], { ...teams[1], name: 'Grinch' }],
      [teams[0], { ...teams[1], name: 'Rude' }],
      [null, null],
      'nonsense'
    ].forEach((bad) =>
      expect(() => setup('dont', 4, false, { teams: bad })).toThrow()
    );
  });

  it('tells everyone who called a banned word, until the next card is settled', () => {
    const { act, see, room } = setup('dont', 4, false, { teams });
    act('p0', 'begin');
    act('p1', 'busted');
    ids(room).forEach((id) => expect(see(id).play.calledBy).toBe('P1'));
    act('p0', 'got');
    expect(see('p0').play.calledBy).toBeNull();
    expect(room.game!.scores).toEqual({ Grinch: 1, Elf: 0 });
  });

  it('lets the describer or a rival mark a word right, but not their own team', () => {
    const { act, room } = setup('dont', 4, false, { teams });
    act('p0', 'begin');
    act('p3', 'got');
    expect(room.game!.scores).toEqual({ Grinch: 0, Elf: 0 });
    act('p1', 'got');
    act('p0', 'got');
    expect(room.game!.scores).toEqual({ Grinch: 2, Elf: 0 });
  });

  it('gives four teams equal turns, and everyone in them a go at describing', () => {
    const { act, see, wait, next, room } = setup('dont', 8, false, {
      teams: four,
      goal: 2
    });
    const turns: string[] = [];
    while (see('p0').phase !== 'over' && turns.length < 40) {
      const describer = see('p0').turnId!;
      turns.push(describer);
      act(describer, 'begin');
      expect(ids(room).filter((id) => leaks(see(id)))).toHaveLength(7);
      if (describer === 'p2' || describer === 'p3') act(describer, 'got');
      wait(45_000);
      next();
    }
    expect(turns).toEqual(['p0', 'p2', 'p4', 'p6', 'p1', 'p3', 'p5', 'p7']);
    expect(winners(room.game!)).toEqual(['p2', 'p3']);
  });

  it('folds a team of one into another when someone leaves', () => {
    const { act, see, room } = setup('dont', 8, false, { teams: four });
    act('p0', 'begin');
    act('p0', 'remove', { id: 'p7' });
    expect(room.game!.teams).toHaveLength(3);
    expect(room.game!.scores).not.toHaveProperty('Grinch');
    expect(room.game!.teams!.flatMap((t) => t.ids).sort()).toEqual([
      'p0',
      'p1',
      'p2',
      'p3',
      'p4',
      'p5',
      'p6'
    ]);
    expect(see('p0')).toMatchObject({ phase: 'play', turnId: 'p0' });
  });

  it('evens up two teams when one is left short', () => {
    const { act, room } = setup('dont', 5, false, {
      teams: [
        { name: 'Elf', ids: ['p0', 'p1', 'p2'] },
        { name: 'Santa', ids: ['p3', 'p4'] }
      ]
    });
    act('p0', 'remove', { id: 'p4' });
    expect(room.game!.teams!.map((t) => t.ids.length)).toEqual([2, 2]);
  });
});

describe('Draw and guess', () => {
  it('lets anyone name who got it, but never themselves or the artist', () => {
    const { act, see, room } = setup('draw', 4);
    const artist = see('p0').turnId!;
    const [guesser, other] = ids(room).filter((id) => id !== artist);
    act(artist, 'begin');
    act(guesser, 'guessed', { by: guesser });
    act(guesser, 'guessed', { by: artist });
    expect(see('p0').phase).toBe('play');
    act(other, 'guessed', { by: guesser });
    act(artist, 'guessed', { by: guesser });
    expect(room.game!.scores).toMatchObject({
      [guesser]: 2,
      [artist]: 1,
      [other]: 0
    });
  });

  it('gives a mirrored host artist a helper who cannot guess', () => {
    const { act, see, room } = setup('draw', 4, true);
    while (!see('p0').yours) act('p0', 'skip');
    act('p0', 'begin');
    expect(leaks(see('p0'))).toBe(false);
    const helper = room.game!.who!;
    expect(leaks(see(helper))).toBe(true);
    act('p0', 'guessed', { by: helper });
    expect(see('p0').phase).toBe('play');
    const guesser = ids(room).find((id) => id !== 'p0' && id !== helper)!;
    act('p0', 'guessed', { by: guesser });
    expect(room.game!.scores).toMatchObject({ p0: 1, [guesser]: 2 });
  });

  it('gives everyone the set number of turns', () => {
    const { act, see, wait, next } = setup('draw', 3);
    let turns = 0;
    while (see('p0').phase !== 'over') {
      act(see('p0').turnId!, 'begin');
      wait(75_000);
      next();
      turns += 1;
    }
    expect(turns).toBe(6);
  });
});

describe('Gamekeeper', () => {
  it('stops the clock while paused', () => {
    const { act, see, wait } = setup('tongue', 2);
    act(see('p0').turnId!, 'begin');
    wait(10_000);
    act('p0', 'pause');
    expect(wait(100_000)).toBe(false);
    act('p0', 'resume');
    expect(wait(19_000)).toBe(false);
    expect(wait(1_000)).toBe(true);
  });

  it('is off limits to other players', () => {
    const { act } = setup('tongue', 3);
    [
      'theme',
      'start',
      'pause',
      'skip',
      'undo',
      'score',
      'remove',
      'restart',
      'end',
      'onTv'
    ].forEach((type) => expect(() => act('p1', type)).toThrow('Only the host'));
  });

  it('undoes the last point, edits scores and restarts a turn', () => {
    const { act, see, room } = setup('tongue', 3);
    const reader = see('p0').turnId!;
    const judge = ids(room).find((id) => id !== reader)!;
    act(reader, 'begin');
    act(judge, 'got');
    act(judge, 'got');
    act('p0', 'undo');
    act('p0', 'undo');
    expect(room.game!.scores[reader]).toBe(1);
    act('p0', 'score', { id: judge, up: true });
    expect(room.game!.scores[judge]).toBe(1);
    act('p0', 'restart');
    expect(room.game!.scores[reader]).toBe(0);
    expect(see('p0').phase).toBe('ready');
  });

  it.each(['tongue', 'bomb', 'emoji', 'dont', 'draw'] as GameKind[])(
    'survives players joining and leaving mid-turn in %s',
    (kind) => {
      const { act, see, room } = setup(kind, 6);
      act(see('p0').turnId ?? 'p0', 'begin');
      addPlayer(room, 'Late', 'late', 'tl');
      ids(room)
        .filter((id) => id !== 'p0')
        .forEach((id) => {
          act('p0', 'remove', { id });
          if (!room.game) return;
          ids(room).forEach((pid) => see(pid));
          const turn = see('p0').turnId;
          if (turn) expect(ids(room)).toContain(turn);
        });
      expect(room.players).toHaveLength(1);
      expect(room.game).toBeNull();
    }
  );

  it('does not repeat cards from one game to the next', () => {
    const { act, see, room } = setup('bomb', 2);
    act(see('p0').turnId!, 'begin');
    const first = room.game!.card!.id;
    act('p0', 'start', { kind: 'bomb' });
    expect(room.game!.deck.map((c) => c.id)).not.toContain(first);
  });
});

describe('Themes', () => {
  it('changes for everyone, mid-game, and ignores nonsense', () => {
    const { act, room, clock } = setup('tongue', 3);
    const themes = () =>
      [...ids(room), null].map((id) => view(room, id, clock.now).theme);
    expect(new Set(themes())).toEqual(new Set(['party']));
    act('p0', 'theme', { theme: 'christmas' });
    expect(new Set(themes())).toEqual(new Set(['christmas']));
    expect(room.game).not.toBeNull();
    act('p0', 'theme', { theme: '<script>' });
    expect(room.theme).toBe('party');
  });
});

describe('Requests', () => {
  const store = () => memoryStore(async (kind) => decks[kind]);

  it('only lets a verified host start a session', async () => {
    await expect(
      handle(store(), null, { op: 'create', name: 'X' })
    ).rejects.toThrow('Only the host');
    await expect(handle(store(), null, { op: 'mine' })).rejects.toThrow(
      'Only the host'
    );
  });

  it('never sends tokens or the deck to phones', async () => {
    const s = store();
    const { session } = (await handle(s, 'u', {
      op: 'create',
      name: 'Host'
    })) as { session: { code: string; token: string } };
    const joined = (await handle(s, null, {
      op: 'join',
      code: session.code,
      name: 'Ann'
    })) as typeof session & {
      session: { token: string };
    };
    await handle(s, null, {
      op: 'act',
      ...session,
      type: 'start',
      payload: { kind: 'tongue' }
    });
    const seen = JSON.stringify(
      await handle(s, null, {
        op: 'view',
        code: session.code,
        token: joined.session.token
      })
    );
    expect(seen).not.toContain(session.token);
    expect(seen).not.toContain(joined.session.token);
    expect(seen).not.toContain('deck');
    await expect(
      handle(s, null, {
        op: 'act',
        code: session.code,
        token: 'nope',
        type: 'begin'
      })
    ).rejects.toThrow('no longer');
  });

  it('keeps every player when eight join at once, and turns a ninth away', async () => {
    const s = store();
    const { session } = (await handle(s, 'u', {
      op: 'create',
      name: 'Host'
    })) as { session: { code: string; token: string } };
    await Promise.all(
      Array.from({ length: 7 }, (_, i) =>
        handle(s, null, { op: 'join', code: session.code, name: `N${i}` })
      )
    );
    const seen = (await handle(s, null, {
      op: 'view',
      code: session.code
    })) as { players: unknown[] };
    expect(seen.players).toHaveLength(8);
    await expect(
      handle(s, null, { op: 'join', code: session.code, name: 'Nine' })
    ).rejects.toThrow('full');
  });

  it('pauses when the host drops out and carries on when they return', async () => {
    const s = store();
    const { session } = (await handle(s, 'u', {
      op: 'create',
      name: 'Host'
    })) as {
      session: { code: string; token: string };
    };
    await handle(s, null, { op: 'join', code: session.code, name: 'Ann' });
    const act = (type: string, payload = {}) =>
      handle(s, null, { op: 'act', ...session, type, payload });
    await act('start', { kind: 'emoji' });
    await act('begin');
    const away = {
      ...s,
      get: async (code: string) => ({
        ...(await s.get(code))!,
        hostSeen: Date.now() - 60_000
      })
    };
    const watch = (from: typeof s, token?: string) =>
      handle(from, null, { op: 'view', code: session.code, token }) as Promise<{
        paused: string | null;
      }>;
    expect((await watch(s)).paused).toBeNull();
    expect((await watch(away)).paused).toBe('auto');
    expect((await watch(s, session.token)).paused).toBeNull();
  });

  it('marks a player as away once their phone goes quiet, and back when it returns', async () => {
    const s = store();
    const { session } = (await handle(s, 'u', {
      op: 'create',
      name: 'Host'
    })) as {
      session: { code: string; token: string };
    };
    const ann = (await handle(s, null, {
      op: 'join',
      code: session.code,
      name: 'Ann'
    })) as typeof session & {
      session: { token: string };
    };
    const look = async (token: string) =>
      (
        (await handle(s, null, { op: 'view', code: session.code, token })) as {
          players: { name: string; away: boolean }[];
        }
      ).players
        .filter((p) => p.away)
        .map((p) => p.name);
    await look(ann.session.token);
    expect(await look(session.token)).toEqual([]);
    const saved = (await s.get(session.code))!;
    const old = Object.fromEntries(
      Object.keys(saved.seen).map((id) => [id, Date.now() - 60_000])
    );
    await s.markSeen(session.code, old, false);
    expect(await look(session.token)).toEqual(['Ann']);
    await look(ann.session.token);
    expect(await look(session.token)).toEqual([]);
  });
});
