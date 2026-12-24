-- Everything here is reached only through the `game` edge function (service role).
-- RLS is on with no policies, so the public key can read and write nothing.

create table public.hosts (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.cards (
  game text not null check (game in ('tongue', 'bomb', 'emoji', 'dont', 'draw')),
  id text not null,
  data jsonb not null,
  primary key (game, id)
);

create table public.rooms (
  code text primary key,
  host_user uuid not null references auth.users (id) on delete cascade,
  state jsonb not null,
  version integer not null default 1,
  host_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index rooms_host_user_idx on public.rooms (host_user);

alter table public.hosts enable row level security;
alter table public.cards enable row level security;
alter table public.rooms enable row level security;

revoke all on public.hosts, public.cards, public.rooms from anon, authenticated;
grant all on public.hosts, public.cards, public.rooms to service_role;

-- Tells phones that something changed. Carries no game data; each phone then asks for its own view.
create function public.ping_room() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'sync', 'room:' || new.code, false);
  return null;
end;
$$;

revoke execute on function public.ping_room() from public, anon, authenticated;

create trigger rooms_ping
after update of version on public.rooms
for each row execute function public.ping_room();
