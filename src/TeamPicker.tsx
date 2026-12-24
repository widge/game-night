import { useState } from 'react';
import type { PointerEvent } from 'react';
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

interface Drag {
  id: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Index of the team under the finger, or null when it's over none of them. */
  over: number | null;
}

const teamAt = (x: number, y: number) => {
  const zone = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>('[data-team]');
  return zone ? Number(zone.dataset.team) : null;
};

export default function TeamPicker({ players, teams, onChange }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const counts = Array.from(
    { length: maxTeams(players.length) - 1 },
    (_, i) => i + 2
  );

  const move = (id: string, to: number) => {
    if (teams[to].ids.includes(id)) return;
    onChange(
      teams.map(({ name, ids }, i) => {
        const others = ids.filter((other) => other !== id);
        return { name, ids: i === to ? [...others, id] : others };
      })
    );
  };

  const pickUp = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (drag || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const { clientX: x, clientY: y } = event;
    setDrag({ id, startX: x, startY: y, x, y, over: teamAt(x, y) });
  };

  const follow = (event: PointerEvent, id: string) => {
    if (drag?.id !== id) return;
    const { clientX: x, clientY: y } = event;
    setDrag({ ...drag, x, y, over: teamAt(x, y) });
  };

  const drop = (event: PointerEvent, id: string) => {
    if (drag?.id !== id) return;
    const to = teamAt(event.clientX, event.clientY);
    if (to !== null) move(id, to);
    setDrag(null);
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
      <div className="team-zones">
        {teams.map(({ name: team, ids }, index) => (
          <section
            key={team}
            data-team={index}
            className={drag?.over === index ? 'over' : ''}
          >
            <h3>Team {team}</h3>
            {ids.map((id) => {
              const name = players.find((p) => p.id === id)?.name;
              const held = drag?.id === id ? drag : null;
              const next = (index + 1) % teams.length;
              return (
                <button
                  type="button"
                  className={`light drag ${held ? 'held' : ''}`}
                  key={id}
                  aria-label={`${name}, move to Team ${teams[next].name}`}
                  style={
                    held
                      ? {
                          translate: `${held.x - held.startX}px ${held.y - held.startY}px`
                        }
                      : undefined
                  }
                  onPointerDown={(event) => pickUp(event, id)}
                  onPointerMove={(event) => follow(event, id)}
                  onPointerUp={(event) => drop(event, id)}
                  onPointerCancel={() => setDrag(null)}
                  // Enter or Space, for anyone who can't drag. A finger or mouse click has a detail of 1.
                  onClick={(event) => event.detail === 0 && move(id, next)}
                >
                  {name}
                </button>
              );
            })}
          </section>
        ))}
      </div>
      <p>
        {teamsReady(teams)
          ? 'Drag a name onto another team to move them.'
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
