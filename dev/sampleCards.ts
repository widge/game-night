import type { Card, GameKind } from '../supabase/functions/game/types.ts';

// `pnpm dev` deals these instead of the real decks, so working on the app spoils nothing.
const SAMPLES: Record<GameKind, Omit<Card, 'id'>[]> = {
  tongue: [
    {
      category: 'Film',
      puzzle: 'Dull iron kin',
      answer: 'The Lion King',
      hint: 'The',
      source: ''
    },
    {
      category: 'Song',
      puzzle: 'Lie fizz arrow luck owe stir',
      answer: 'Life Is a Rollercoaster',
      hint: 'Life',
      source: 'Ronan Keating'
    },
    {
      category: 'Film quote',
      puzzle: 'Icy debt pea pull',
      answer: 'I see dead people',
      hint: 'I see',
      source: 'The Sixth Sense'
    }
  ],
  bomb: [
    { category: 'Things you’d find in a shed' },
    { category: 'Things that are green' }
  ],
  emoji: [
    { category: 'Christmas film', puzzle: '🧝🗽', answer: 'Elf' },
    {
      category: 'Christmas song',
      puzzle: '👀👩💋🎅',
      answer: 'I Saw Mommy Kissing Santa Claus'
    }
  ],
  dont: [
    { word: 'Snowman', banned: ['Snow', 'Carrot', 'Frosty', 'Build', 'Winter'] }
  ],
  draw: [{ word: 'Hedgehog' }, { word: 'Burnt turkey' }]
};

export const sampleDeck = (kind: GameKind): Card[] =>
  Array.from({ length: 40 }, (_, i) => ({
    ...SAMPLES[kind][i % SAMPLES[kind].length],
    id: `s${i}`
  }));
