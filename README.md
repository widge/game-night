# Game Night

Family party games. The host signs in and starts a session; everyone else joins by QR code.

- `pnpm dev` runs everything locally with sample cards. No Supabase needed.
- `pnpm test` plays the games with simulated players.
- `supabase/functions/game` holds the rules. The server owns the game; phones only see their own view of it.
- The real decks live in `cards/`, which git ignores. `node scripts/seed.ts` turns them into `cards/seed.sql`.

**Spoilers:** don't open `cards/` if you plan to play.
