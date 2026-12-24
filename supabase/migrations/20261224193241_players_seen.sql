-- When each player's phone last checked in, by player id, to show who has dropped out.
alter table public.rooms add column players_seen jsonb not null default '{}'::jsonb;
