-- Stores each accepted run's recording, so any leaderboard entry can be replayed
-- (and watched) before prizes. game-api writes these columns from the replay version on.
alter table public.game_run
  add column if not exists engine_version integer,
  add column if not exists seed bigint,
  add column if not exists desktop_start boolean,
  add column if not exists steps integer,
  add column if not exists inputs jsonb,
  add column if not exists claimed_score bigint;

comment on column public.game_run.inputs is
  'Run-length encoded per-step inputs [code, count, ...]; see src/game/replay.ts';
comment on column public.game_run.claimed_score is
  'Score the client computed. The stored score is the server replay''s; a difference means a modified client or an engine determinism bug.';
