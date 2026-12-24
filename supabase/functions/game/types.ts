export type GameKind = 'tongue' | 'bomb' | 'emoji' | 'dont' | 'draw';

// ready: waiting for someone to start the turn. judge: a buzzed answer is being checked.
export type Phase = 'ready' | 'play' | 'judge' | 'summary' | 'over';

export type Theme = 'party' | 'christmas';

export interface Player {
  id: string;
  name: string;
  token: string;
  wins: number;
}

// Decks differ per game, so card fields are read only by the game that owns them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Card = { id: string } & Record<string, any>;

export interface LogEntry {
  title: string;
  answer: string;
  got: boolean;
  by?: string;
}

export interface Team {
  name: string;
  ids: string[];
}

export interface Game {
  kind: GameKind;
  phase: Phase;
  order: string[];
  at: number;
  round: number;
  /** Turn length in seconds. */
  seconds: number;
  /** Points, rounds or lives, depending on the game. */
  goal: number;
  startedAt: number;
  deadline: number | null;
  scores: Record<string, number>;
  /** Scores when the turn began, so the host can restart it. */
  before: Record<string, number>;
  deck: Card[];
  card: Card | null;
  log: LogEntry[];
  /** Hint or answer has been shown to everyone. */
  hint: boolean;
  shown: boolean;
  /** Emoji: who buzzed. Bomb: who it blew up on. Draw: who holds the word. Don't: who called a banned word. */
  who: string | null;
  /** Points a correct answer is worth, fixed at the moment of the buzz. */
  worth: number;
  /** In turn order. A list, because the database doesn't keep the order of object keys. */
  teams: Team[] | null;
}

export interface Room {
  code: string;
  hostId: string;
  players: Player[];
  /** The host's screen is mirrored to the TV, so it must never show a secret. */
  onTv: boolean;
  /** How every screen looks. */
  theme: Theme;
  paused: { at: number; auto: boolean } | null;
  game: Game | null;
  used: Partial<Record<GameKind, string[]>>;
  last: { changes: Record<string, number>; label: string } | null;
}

export interface Ctx {
  now: number;
  rand: () => number;
}

export type Payload = Record<string, unknown>;

export interface Rules {
  minPlayers: number;
  seconds: number;
  goal: number;
  begin: (room: Room, game: Game, ctx: Ctx) => void;
  /** The clock ran out, or the host pressed skip. */
  expire: (room: Room, game: Game, ctx: Ctx) => void;
  next: (room: Room, game: Game, ctx: Ctx) => void;
  act: (
    room: Room,
    game: Game,
    pid: string,
    type: string,
    payload: Payload,
    ctx: Ctx
  ) => void;
  /** What this viewer may see. `pid` is null for a TV; `open` means the screen is public. */
  view: (
    room: Room,
    game: Game,
    pid: string | null,
    open: boolean,
    now: number
  ) => Payload;
}

export class GameError extends Error {}
