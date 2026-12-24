import { useState } from 'react';
import Home from './Home';
import Host from './Host';
import Join from './Join';
import Room from './Room';
import { forgetSession, savedToken } from './api';

function RoomRoute({ code }: { code: string }) {
  const [token, setToken] = useState(() => savedToken(code));
  if (!token) return <Join code={code} onJoined={setToken} />;
  return (
    <Room
      code={code}
      token={token}
      onRemoved={() => {
        forgetSession(code);
        setToken(null);
      }}
    />
  );
}

export default function App() {
  const [, page, rawCode] = window.location.pathname.split('/');
  const code = rawCode?.toUpperCase();
  if (page === 'host') return <Host />;
  if (page === 'r' && code) return <RoomRoute code={code} />;
  if (page === 'tv' && code) return <Room code={code} token={null} />;
  return <Home />;
}
