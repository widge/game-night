import type { View } from '../supabase/functions/game/engine.ts';

export type Side = 'A' | 'B';
export type Sides = Record<string, Side>;

const NAMES: Record<Side, string> = { A: 'Team Holly', B: 'Team Ivy' };

/** An even random split, for the starting point and the Shuffle button. */
export function randomSides(players: View['players']): Sides {
  const order = players
    .map(({ id }) => ({ id, sort: Math.random() }))
    .sort((a, b) => a.sort - b.sort);
  return Object.fromEntries(order.map(({ id }, i) => [id, i % 2 ? 'B' : 'A']));
}

/** Turns the picks into teams. Anyone who joined since goes to the smaller side. */
export function toTeams(players: View['players'], sides: Sides) {
  const teams: Record<Side, string[]> = { A: [], B: [] };
  players
    .filter(({ id }) => sides[id])
    .forEach(({ id }) => teams[sides[id]].push(id));
  players
    .filter(({ id }) => !sides[id])
    .forEach(({ id }) =>
      teams[teams.B.length < teams.A.length ? 'B' : 'A'].push(id)
    );
  return teams;
}

interface Props {
  players: View['players'];
  sides: Sides;
  onChange: (sides: Sides) => void;
}

export default function TeamPicker({ players, sides, onChange }: Props) {
  const teams = toTeams(players, sides);
  const move = (id: string, to: Side) => {
    const now = Object.fromEntries([
      ...teams.A.map((p) => [p, 'A']),
      ...teams.B.map((p) => [p, 'B'])
    ]) as Sides;
    onChange({ ...now, [id]: to });
  };

  return (
    <div className="team-picker">
      {(['A', 'B'] as const).map((side) => {
        const other = side === 'A' ? 'B' : 'A';
        return (
          <section key={side}>
            <h3>{NAMES[side]}</h3>
            {teams[side].map((id) => {
              const name = players.find((p) => p.id === id)?.name;
              return (
                <button
                  type="button"
                  className="light"
                  key={id}
                  aria-label={`Move ${name} to ${NAMES[other]}`}
                  onClick={() => move(id, other)}
                >
                  {name}
                </button>
              );
            })}
          </section>
        );
      })}
      <p>
        {teams.A.length < 2 || teams.B.length < 2
          ? 'Each team needs at least two people.'
          : 'Tap a name to switch their team.'}
      </p>
      <button type="button" onClick={() => onChange(randomSides(players))}>
        Shuffle
      </button>
    </div>
  );
}
