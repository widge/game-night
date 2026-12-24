import { useCallback, useEffect, useRef, useState } from 'react';
import type { View } from '../supabase/functions/game/engine.ts';
import { call, getView, Refused } from './api';
import { openLive } from './live';
import type { Live } from './live';

export type Act = (
  type: string,
  payload?: Record<string, unknown>
) => Promise<void>;

export interface RoomState {
  view: View | null;
  /** Server clock minus this phone's clock, in milliseconds. */
  offset: number;
  live: Live | null;
  act: Act;
  /** The session is over, with the server's reason. */
  gone: string | null;
  offline: boolean;
  notice: string | null;
}

export function useRoom(code: string, token: string | null): RoomState {
  const [view, setView] = useState<View | null>(null);
  const [offset, setOffset] = useState(0);
  const [live, setLive] = useState<Live | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sent = useRef(0);
  const shown = useRef(0);

  // Replies can arrive out of order, so an older one never replaces a newer one.
  const track = useCallback(async (request: Promise<View>) => {
    sent.current += 1;
    const turn = sent.current;
    const next = await request;
    setOffline(false);
    if (turn < shown.current) return;
    shown.current = turn;
    setView(next);
    // A paused room reports the moment it stopped, which says nothing about the clock.
    if (!next.paused) setOffset(next.now - Date.now());
  }, []);

  const refresh = useCallback(async () => {
    try {
      await track(getView(code, token));
    } catch (error) {
      if (error instanceof Refused) setGone(error.message);
      else setOffline(true);
    }
  }, [code, token, track]);

  const act = useCallback<Act>(
    async (type, payload = {}) => {
      try {
        await track(call<View>({ op: 'act', code, token, type, payload }));
      } catch (error) {
        setNotice((error as Error).message);
      }
    },
    [code, token, track]
  );

  useEffect(() => {
    const channel = openLive(code);
    setLive(channel);
    const stop = channel.on('sync', refresh);
    const onWake = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onWake);
    refresh();
    return () => {
      stop();
      channel.close();
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [code, refresh]);

  // Pings do most of the work. Polling covers a missed one, and Time Bomb's hidden clock.
  const ticking = view?.game?.kind === 'bomb' && view.game.phase === 'play';
  useEffect(() => {
    if (gone) return undefined;
    const timer = setInterval(
      refresh,
      import.meta.env.DEV || ticking ? 700 : 2500
    );
    return () => clearInterval(timer);
  }, [refresh, ticking, gone]);

  const deadline = view?.paused ? null : view?.game?.deadline;
  useEffect(() => {
    if (!deadline) return undefined;
    const timer = setTimeout(
      refresh,
      Math.max(0, deadline - Date.now() - offset) + 120
    );
    return () => clearTimeout(timer);
  }, [deadline, offset, refresh]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  return { view, offset, live, act, gone, offline, notice };
}

/** Stops the phone going to sleep. Browsers drop the lock when the page is hidden. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let unmounted = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock?.request('screen');
        if (unmounted) lock?.release();
      } catch {
        // Refused, usually because of low battery. The game still works.
      }
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      unmounted = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release();
    };
  }, []);
}
