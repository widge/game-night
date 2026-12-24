// Writes cards/seed.sql from the decks in cards/, which git ignores. Prints counts only: no spoilers.
import { readFileSync, writeFileSync } from 'node:fs';

const DECKS = {
  tongue: 'cards/cards.json',
  bomb: 'cards/bomb.json',
  emoji: 'cards/emoji/emoji.json',
  dont: 'cards/dont.json',
  draw: 'cards/draw.json'
};

const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;

const statements = Object.entries(DECKS).map(([game, file]) => {
  const cards: { id: string | number }[] = JSON.parse(
    readFileSync(file, 'utf8')
  );
  console.log(`${game}: ${cards.length} cards`);
  const rows = cards.map(
    ({ id, ...data }) =>
      `('${game}', ${quote(String(id))}, ${quote(JSON.stringify(data))})`
  );
  return `delete from public.cards where game = '${game}';
insert into public.cards (game, id, data) values
${rows.join(',\n')};`;
});

writeFileSync('cards/seed.sql', `begin;\n${statements.join('\n')}\ncommit;\n`);
