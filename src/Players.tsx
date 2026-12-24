import type { ScreenProps } from './Room';

type Props = Pick<ScreenProps, 'view' | 'act'>;

export default function Players({ view, act }: Props) {
  const best = Math.max(...view.players.map((p) => p.wins));
  return (
    <ul className="players">
      {view.players.map(({ id, name, wins, host, away }) => {
        const className = `player ${id === view.you ? 'me' : ''} ${away ? 'away' : ''}`;
        const label = (
          <>
            {best > 0 && wins === best && (
              <span className="crown" title="In the lead" />
            )}
            {name}
            {wins > 0 && <small>{wins === 1 ? '1 win' : `${wins} wins`}</small>}
            {away && <small>away</small>}
          </>
        );
        return (
          <li key={id}>
            {view.isHost && !host ? (
              <button
                type="button"
                className={className}
                title={`Remove ${name}`}
                onClick={() =>
                  window.confirm(`Remove ${name}?`) && act('remove', { id })
                }
              >
                {label}
              </button>
            ) : (
              <span className={className}>{label}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
