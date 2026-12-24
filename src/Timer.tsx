import { useEffect, useState } from 'react';

interface Props {
  deadline: number;
  /** Set while paused: the server time the clock stopped at. */
  frozenAt: number | null;
  offset: number;
}

export default function Timer({ deadline, frozenAt, offset }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);

  const left = Math.max(
    0,
    Math.ceil((deadline - (frozenAt ?? now + offset)) / 1000)
  );
  return (
    <div className={`timer ${left <= 5 ? 'urgent' : ''}`} role="timer">
      {left}
    </div>
  );
}
