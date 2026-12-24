import { createClient } from '@supabase/supabase-js';
import type { View } from '../supabase/functions/game/engine.ts';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

/** Null under `pnpm dev`, where the game runs in the dev server instead. */
export const supabase = url && key ? createClient(url, key) : null;

/** The server understood the request and said no, as opposed to the network failing. */
export class Refused extends Error {}

export interface Session {
  code: string;
  token: string;
}

export async function call<T>(body: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (key) headers.apikey = key;
  if (supabase && (body.op === 'create' || body.op === 'mine')) {
    const { data } = await supabase.auth.getSession();
    if (data.session)
      headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch(url ? `${url}/functions/v1/game` : '/api/game', {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.status === 400) throw new Refused(data.error);
  if (!res.ok) throw new Error(data.error ?? 'Could not reach the game');
  return data as T;
}

export const getView = (code: string, token: string | null) =>
  call<View>({ op: 'view', code, token });

// Dev tabs each get their own player; real phones remember theirs after a refresh.
const storage = import.meta.env.DEV ? sessionStorage : localStorage;
export const savedToken = (code: string) =>
  storage.getItem(`game-night:${code}`);
export const saveSession = ({ code, token }: Session) =>
  storage.setItem(`game-night:${code}`, token);
export const forgetSession = (code: string) =>
  storage.removeItem(`game-night:${code}`);
