# Game Night

A private web app of party games for 2 to 8 people in the same room. The host starts a session on their phone, everyone else joins by scanning a QR code, and every phone becomes part of the game. A TV is a nice extra, never a requirement.

> **This app was almost entirely agentically engineered.** Claude Code wrote the code, the tests, the card decks and this README. A human came up with the idea, directed the work, made the design decisions, play-tested it and ran the website releases. It was built for one family's Christmas, so read it as a working party app rather than a reference architecture.

> **Spoiler warning:** if you plan to play, don't open `cards/` or read the `cards` table. The real decks aren't in this repo.

## The games

| Game              | Players | How it works                                                                                                                                   |
| ----------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tongue Tied**   | 2+      | Read the nonsense aloud until it turns into a film, song or quote. Everyone else can see the answer and taps when you get it.                  |
| **Time Bomb**     | 2+      | Say something that fits the category and pass the bomb. Don't be holding it when it blows.                                                     |
| **Emoji Phrases** | 2+      | Christmas films and songs written in emoji. Buzz first, then say it. Faster is worth more.                                                     |
| **Don't Say It**  | 4+      | Two to four teams. Describe the word without using the banned ones. The describer or a rival marks it right, and rivals call out banned words. |
| **Scribble**      | 2+      | One person draws and everyone shouts. Anyone can tap who got it, except the person who did.                                                    |

### Hosting

- The host signs in at `/host` and starts a session. Players don't need accounts.
- The **Host** button opens the controls: pause, skip, undo or edit scores, remove players, change the theme and end the session.
- The theme (Party or Christmas) changes on every screen at once.
- If the host's phone drops out mid-game, the game pauses until it's back.

### Using a TV

- **Mirror the host's phone** and tick **My screen is on the TV**. The app then keeps secrets off that phone and shows them on someone else's instead.
- **Or open the site on the TV**, enter the code and choose **Use this screen as the TV**. It only watches.

## How it's built

```mermaid
flowchart LR
  phones[Phones and TV<br>React app on Netlify] -- every action and refresh --> fn[Supabase Edge Function<br>game rules]
  fn -- service role --> db[(Supabase Postgres)]
  db -- something changed --> rt[Supabase Realtime]
  rt --> phones
  phones -- drawing strokes --> rt
```

- **Front end:** React 19, TypeScript and Vite, hosted on Netlify. There's no state library: each phone draws whatever the server last sent it.
- **Back end:** one Supabase Edge Function, `game`, which runs all the rules. The rules are plain TypeScript with no Supabase code in them, so the same files run in production, in the dev server and in the tests.
- **Database:** three tables. `rooms` holds each live session as one JSON document, `cards` holds the decks and `hosts` lists who may start a session.
- **Staying in step:** when a room changes, a database trigger sends an empty "something changed" message and each phone asks for its own view. Phones also check every few seconds in case they miss one.
- **Simultaneous taps:** each room has a version number. If two phones act at once, the second is replayed against the new state. Taps carry the card they were for, so a late one can't score the next card.
- **Drawing:** strokes go from phone to phone over Realtime and are never stored.

### Security

- **Hosting** needs a Supabase login whose user is listed in `hosts`. Creating an account isn't enough.
- **Players** each get a random token when they join, kept in their browser. The function uses it to decide what they may see and do.
- **Secrets stay on the server.** A phone is only sent what its player should see, so there's nothing to find in the browser's dev tools.
- **Tables are closed.** Row level security is on with no policies, so the public key can't read or write anything. Only the function can.
- **The Supabase URL and publishable key in `netlify.toml` are public by design.** The service role key is supplied to the function by Supabase and is never in the repo or the site.
- **Known trade-off:** anyone with a room code can join while there's space, or watch as a TV. Strokes also travel on a channel anyone with the code can use. That's fine for a living room.

## Running it locally

You need Node 24 or later and [pnpm](https://pnpm.io). You don't need Supabase.

```bash
pnpm install
```

```bash
pnpm dev
```

Open http://localhost:5173/host to host, with no login. Each tab is a separate player, so open more tabs to join as other people.

This runs the real rules in memory with a few sample cards, so working on the app spoils nothing. Restarting the dev server ends every session. Drawings only sync between tabs in the same browser.

| Command                | What it does                                      |
| ---------------------- | ------------------------------------------------- |
| `pnpm dev`             | Runs everything locally with sample cards         |
| `pnpm test`            | Plays the games with simulated players            |
| `pnpm build`           | Type-checks, then builds the site into `dist/`    |
| `pnpm format`          | Formats everything with Prettier                  |
| `node scripts/seed.ts` | Turns the decks in `cards/` into `cards/seed.sql` |

## Setting up your own copy

### 1. Supabase

Create a project at [supabase.com](https://supabase.com), then replace the existing project ref in `supabase/config.toml` (and in `.mcp.json`, if you use Claude Code). In the commands below, replace `YOUR_REF` with yours.

```bash
npx supabase login
```

```bash
npx supabase link --project-ref YOUR_REF
```

Create the tables:

```bash
npx supabase db push --remote
```

Deploy the function:

```bash
npx supabase functions deploy game --use-api
```

`verify_jwt` is off for this function in `supabase/config.toml` because players have no accounts. The function does its own checks.

### 2. The host account

1. In the Supabase dashboard, go to **Authentication**, then **Users**, and add a user with an email and password.
2. Turn off new sign-ups in the **Authentication** settings. Nobody else needs an account.
3. Add that user to the hosts list in the SQL editor:

```sql
insert into public.hosts (user_id)
select id from auth.users where email = 'you@example.com';
```

### 3. Card decks

The decks aren't in the repo, so you'll need to write your own. Each file is a JSON array, and every card needs a unique `id`.

| File                     | Fields besides `id`                              |
| ------------------------ | ------------------------------------------------ |
| `cards/cards.json`       | `category`, `puzzle`, `answer`, `hint`, `source` |
| `cards/bomb.json`        | `category`                                       |
| `cards/emoji/emoji.json` | `category`, `puzzle`, `answer`                   |
| `cards/dont.json`        | `word`, `banned` (a list of words)               |
| `cards/draw.json`        | `word`                                           |

There are examples of each in `dev/sampleCards.ts`. Build the SQL, then load it. This replaces any cards already in the database.

```bash
node scripts/seed.ts
```

```bash
npx supabase db query --remote --file cards/seed.sql
```

### 4. Netlify

Put your own project's values in `netlify.toml`:

| Setting             | Value                                                   |
| ------------------- | ------------------------------------------------------- |
| `VITE_SUPABASE_URL` | `https://YOUR_REF.supabase.co`                          |
| `VITE_SUPABASE_KEY` | Your **publishable** key. Never use the secret key here |

Then import the repo in Netlify. The build command, output folder, Node version and redirects are already in `netlify.toml`.

To run the local site against your real project instead of the sample cards, put the same two values in `.env.local`, which git ignores.

## Releasing changes

- **Website:** Netlify builds and publishes every push to `main`.
- **Rules:** changes in `supabase/functions/game` need the function deploying as well. Do that first, so the new site never talks to old rules.
- **Database:** add a file to `supabase/migrations` and push it before deploying a function that relies on it.

Phones that already have the site open need a refresh to pick up a new version.

## Finding your way around

| Path                            | What's there                                             |
| ------------------------------- | -------------------------------------------------------- |
| `src/`                          | The React app                                            |
| `supabase/functions/game/`      | The rules, request handling and what each player can see |
| `supabase/functions/game/games` | One file per game                                        |
| `supabase/migrations/`          | Database tables and the "something changed" trigger      |
| `dev/`                          | The local server and sample cards                        |
| `tests/`                        | Simulated games                                          |
| `cards/`                        | The real decks. Ignored by git, and full of spoilers     |
