import type { GameKind } from '../supabase/functions/game/types.ts';

export interface GameInfo {
  name: string;
  blurb: string;
  how: string;
  min: number;
  goal: { label: string; value: number; step: number };
  seconds: { label: string; value: number; step: number };
}

export const GAMES: Record<GameKind, GameInfo> = {
  tongue: {
    name: 'Tongue Tied',
    blurb:
      'Say the nonsense out loud until it turns into a film, song or quote.',
    how: 'Read it aloud, fast, again and again. Everyone else can see the answer and taps when you get it.',
    min: 2,
    goal: { label: 'Points to win', value: 5, step: 1 },
    seconds: { label: 'Seconds a turn', value: 30, step: 5 }
  },
  bomb: {
    name: 'Time Bomb',
    blurb:
      'Shout something that fits, pass the bomb, and don’t be holding it when it blows.',
    how: 'Say something that fits the category, then pass. No repeats.',
    min: 2,
    goal: { label: 'Lives each', value: 3, step: 1 },
    seconds: { label: 'Longest fuse', value: 45, step: 5 }
  },
  emoji: {
    name: 'Emoji Phrases',
    blurb:
      'Christmas films and songs, written in emoji. First to buzz gets a go.',
    how: 'Buzz, then say it out loud. Faster is worth more, and a wrong answer costs a point.',
    min: 2,
    goal: { label: 'Rounds', value: 10, step: 1 },
    seconds: { label: 'Seconds a round', value: 40, step: 5 }
  },
  dont: {
    name: 'Don’t Say It',
    blurb:
      'Play in teams. Describe the word without using any of the banned ones.',
    how: 'Get your team to say the word. The other teams can see your card and are listening for slips.',
    min: 4,
    goal: { label: 'Points to win', value: 10, step: 1 },
    seconds: { label: 'Seconds a turn', value: 45, step: 5 }
  },
  draw: {
    name: 'Scribble',
    blurb:
      'One person draws, everyone shouts. No letters, no numbers, no talent needed.',
    how: 'Draw it. When someone shouts the right answer, anyone else can tap their name.',
    min: 2,
    goal: { label: 'Drawings each', value: 2, step: 1 },
    seconds: { label: 'Seconds to draw', value: 75, step: 15 }
  }
};

export const KINDS = Object.keys(GAMES) as GameKind[];
