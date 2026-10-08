# Score verification by replay

Based on `s2s-igrica-izmene` @ `5b8f87b`, the commit the live `public/igrica` bundle
(`index-ahXoujrx.js`) was built from (verified byte for byte).

The server no longer accepts a score from the client. The client records its inputs
(one entry per 60 Hz physics step, run-length encoded) and the `game-api` edge
function replays them with the same engine code (`src/game`) to compute the score.

## Why

The old check took `score / maxFloor / maxCombo` from the client and only rejected
numbers that were physically impossible. A modified client (jump in mid-air, never
die) produced numbers inside those limits and was accepted, around 150k per 30 s.
A curl request with invented numbers needed only to wait long enough.

## What the server checks (`verifyRun` in `src/game/replay.ts`)

| Check | Rejects |
|---|---|
| engine version matches | recordings from an older/newer game build |
| seed equals the one signed into the run token | runs on a layout the client picked |
| inputs well formed, at most 30 min of steps | garbage / oversized payloads |
| steps / 60 s <= time since `start-run` (+3 s) | precomputed or sped-up recordings |
| replay dies exactly on the last recorded step | modified physics: the real engine kills the player earlier (`inputs_after_death`), or the recording was cut (`no_death`) |

The stored score/floor/combo are the replay's. The client's own numbers are only
logged (`claimed_score`); a difference means a modified client or an engine bug.

## Determinism rules (keep these or replays break)

- Gameplay randomness only from the seeded `rng` (`src/game/rng.ts`), never `Math.random`.
- The simulation always uses `SIM_VIEW` (480x640). Taller screens only draw more above.
- Engine code uses only `+ - * /`, `Math.sqrt/floor/round/min/max/abs/sign` and integer ops.
  No `Math.pow/sin/cos/exp/log` in anything the engine runs: those can differ between browsers.
- `GameWorld.step(input)` takes nothing else. `InputState` holds only discrete values
  (tilt is an integer, quantized on the client in `quantizeTilt`).
- **Any gameplay change: bump `ENGINE_VERSION` in `src/game/config.ts`**, then
  `npm run test:replay`, then redeploy both the site and `game-api` together.

## Deploy

1. Apply `supabase/migrations/20261007120000_game_run_replay.sql` (SQL editor or `supabase db push`).
   Without it, scores still work; runs are logged without their recording.
2. `npm run deploy:api` (bundles `src/game` into `supabase/functions/game-api/engine.js`, then deploys).
3. Build the game the same way as before and put it into the site, deploying both at the
   same time as the function:
   `VITE_SUPABASE_URL=... VITE_SUPABASE_PUBLISHABLE_KEY=... npx vite build --base=/igrica/ --outDir dist-igrica`,
   then replace `s2s-2026/public/igrica` with `dist-igrica`. Clients still on the old build
   get "Igra je ažurirana. Osvežite stranicu." until they reload.
4. Scores on the leaderboard from before this cannot be verified.

## Tests

- `npm run test:replay`: 300 bot runs replay identically; a simulated modified client
  (mid-air jumps, no death) is rejected; tampered recordings are rejected.
- Also verified (not in the repo): the real edge function under Deno against a stub
  database (honest run accepted, cheat / instant submit / curl numbers / wrong seed /
  second recording on a used token rejected), and identical replay results in Chromium and Node.

## Local sandbox

`npm run sandbox` starts the real `game-api` (under Deno) against an in-memory fake
database and the game on http://localhost:3000, with test codes `PETAR234`,
`HACKME22`, `TESTCDE2`. Every submission's verdict is printed in that terminal.
Nothing touches production. It does not test the real database's SQL functions or
permissions.

## Not covered

- **Bots** playing the real game in real time produce genuine recordings. Watch the top
  runs before prizes: every accepted run's seed and inputs are in `game_run`.
- The session token payload is the access code in plain base64 (readable by anyone who
  sees a token). Put the row id in it instead.
- Database grants/RLS: make sure `anon`/`authenticated` cannot read `Result` or execute
  `submit_game_score` / `rate_limit_hit` directly, or all of the above can be bypassed.
