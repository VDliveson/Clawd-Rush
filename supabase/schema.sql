-- Claude Rush leaderboard table. Run once: Supabase dashboard > SQL Editor, or psql (see README in this folder).
create table if not exists public.scores (
  id bigint generated always as identity primary key,
  player uuid unique, -- private per-device id from the game; lets a player rename their row
  name text not null check (char_length(name) between 1 and 16),
  score integer not null check (score between 1 and 1000000),
  version text not null default '' check (char_length(version) <= 20),
  device text check (device in ('phone', 'laptop')), -- shown as an icon on the board
  created_at timestamptz not null default now()
);
create index if not exists scores_top on public.scores (score desc);

-- Row level security on, with no policies: the public anon key can neither read nor write this table.
-- Only the leaderboard Edge Function (which holds the service-role key on Supabase's side) touches it.
alter table public.scores enable row level security;

-- Upgrading a table made before player ids existed: run this once.
alter table public.scores add column if not exists player uuid unique;
alter table public.scores add column if not exists device text check (device in ('phone', 'laptop'));
