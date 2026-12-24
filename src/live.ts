import { supabase } from './api';

type Listener = (payload: Record<string, unknown>) => void;

export interface Live {
  on: (event: string, listener: Listener) => () => void;
  send: (event: string, payload: Record<string, unknown>) => void;
  close: () => void;
}

/** Phone-to-phone messages for one room: "something changed" pings and drawing strokes. */
export function openLive(code: string): Live {
  const listeners = new Map<string, Set<Listener>>();
  const emit = (event: string, payload: Record<string, unknown>) =>
    listeners.get(event)?.forEach((listener) => listener(payload));
  const on: Live['on'] = (event, listener) => {
    const set = listeners.get(event) ?? new Set();
    listeners.set(event, set.add(listener));
    return () => set.delete(listener);
  };

  if (!supabase) {
    const channel = new BroadcastChannel(`room:${code}`);
    channel.onmessage = ({ data }) => emit(data.event, data.payload);
    return {
      on,
      send: (event, payload) => channel.postMessage({ event, payload }),
      close: () => channel.close()
    };
  }

  const client = supabase;
  const channel = client
    .channel(`room:${code}`)
    .on('broadcast', { event: '*' }, ({ event, payload }) =>
      emit(event, payload ?? {})
    )
    .subscribe();
  return {
    on,
    send: (event, payload) => {
      channel.send({ type: 'broadcast', event, payload });
    },
    close: () => {
      client.removeChannel(channel);
    }
  };
}
