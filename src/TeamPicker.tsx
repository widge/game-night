import type { View } from '../supabase/functions/game/engine.ts';
import {
  maxTeams,
  shuffle,
  TEAM_NAMES,
  TEAM_SIZE
} from '../supabase/functions/game/shared.ts';
import type { Team } from '../supabase/functions/game/types.ts';

type Players = View['players'];

/** An even random split into randomly named teams. */
export function randomTeams(players: Players, count: number): Team[] {
  const teams = shuffle(TEAM_NAMES, Math.random)
    .slice(0, count)
    .map((name): Team => ({ name, ids: [] }));
  shuffle(players, Math.random).forEach(({ id }, i) =>
    teams[i % count].ids.push(id)
  );
  return teams;
}

/** Keeps the picks in step with who's here: leavers drop out, latecomers fill the smallest team. */
export function syncTeams(players: Players, teams: Team[]): Team[] {
  // With too few people for this many teams, the last ones go and their players are shared out.
  const fits = teams.slice(0, Math.max(2, maxTeams(players.length)));
  const here = fits.map(({ name, ids }) => ({
    name,
    ids: ids.filter((id) => players.some((p) => p.id === id))
  }));
  players
    .filter(({ id }) => !here.some(({ ids }) => ids.includes(id)))
    .forEach(({ id }) =>
      here.reduce((a, b) => (b.ids.length < a.ids.length ? b : a)).ids.push(id)
    );
  return here;
}

export const teamsReady = (teams: Team[]) =>
  teams.every(({ ids }) => ids.length >= TEAM_SIZE);

interface Props {
  players: Players;
  teams: Team[];
  onChange: (teams: Team[]) => void;
}

export default function TeamPicker({ players, teams, onChange }: Props) {
  const counts = Array.from(
    { length: maxTeams(players.length) - 1 },
    (_, i) => i + 2
  );
  const move = (id: string, from: number) => {
    const to = (from + 1) % teams.length;
    onChange(
      teams.map(({ name, ids }, i) => {
        const others = ids.filter((other) => other !== id);
        return { name, ids: i === to ? [...others, id] : others };
      })
    );
  };

  return (
    <div className="team-picker">
      {counts.length > 1 && (
        <div className="team-counts" role="group" aria-label="How many teams">
          {counts.map((count) => (
            <button
              type="button"
              key={count}
              className={count === teams.length ? '' : 'light'}
              aria-pressed={count === teams.length}
              onClick={() => onChange(randomTeams(players, count))}
            >
              {count} teams
            </button>
          ))}
        </div>
      )}
      {teams.map(({ name: team, ids }, index) => (
        <section key={team}>
          <h3>Team {team}</h3>
          {ids.map((id) => {
            const name = players.find((p) => p.id === id)?.name;
            return (
              <button
                type="button"
                className="light"
                key={id}
                aria-label={`Move ${name} to Team ${teams[(index + 1) % teams.length].name}`}
                onClick={() => move(id, index)}
              >
                {name}
              </button>
            );
          })}
        </section>
      ))}
      <p>
        {teamsReady(teams)
          ? 'Tap a name to move them to the next team.'
          : 'Each team needs at least two people.'}
      </p>
      <button
        type="button"
        onClick={() => onChange(randomTeams(players, teams.length))}
      >
        Shuffle
      </button>
    </div>
  );
}
