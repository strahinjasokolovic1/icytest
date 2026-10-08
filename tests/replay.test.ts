// Run: npm run test:replay
import assert from 'node:assert/strict';
import { GameWorld } from '../src/game/engine';
import { InputRecorder, simulateRun, verifyRun, ENGINE_VERSION } from '../src/game/replay';
import { quantizeTilt } from '../src/game/player';
import type { InputState } from '../src/game/types';

const MAX_STEPS = 30 * 60 * 60;

/** A deterministic "player": weaves left and right, sometimes tilts. */
function botInput(step: number, seed: number): InputState {
  const phase = Math.floor(step / (20 + (seed % 17))) % 4;
  const useTilt = seed % 3 === 0;
  return {
    left: !useTilt && phase === 0,
    right: !useTilt && phase === 2,
    jump: step % 7 === 0,
    autoJump: seed % 2 === 0,
    tilt: useTilt ? quantizeTilt(true, Math.sin(step / 25)) : 0,
  };
}

/** Plays like the browser does: record each input, step the world, stop at death. */
function playLive(seed: number, desktopStart: boolean, mod?: (w: GameWorld, i: InputState) => void) {
  const world = new GameWorld('default');
  world.reset({ seed, desktopStart });
  const rec = new InputRecorder();
  for (let step = 0; step < MAX_STEPS; step++) {
    const input = botInput(step, seed);
    rec.push(input);
    mod?.(world, input);
    const events = world.step(input);
    if (events.some((e) => e.type === 'death')) break;
  }
  return { world, header: { v: ENGINE_VERSION, seed, desktopStart }, inputs: rec.toArray(), steps: rec.steps };
}

let checked = 0;
const durations: number[] = [];
const scores: number[] = [];
for (let seed = 1; seed <= 300; seed++) {
  const live = playLive(seed * 2654435761 >>> 0, seed % 2 === 0);
  const replay = simulateRun(live.header, live.inputs);
  assert.equal(replay.score, live.world.score, `score seed ${seed}`);
  assert.equal(replay.maxFloor, live.world.maxFloorReached, `floor seed ${seed}`);
  assert.equal(replay.maxCombo, live.world.maxCombo, `combo seed ${seed}`);
  assert.equal(replay.diedAtStep, live.steps - 1, `death step seed ${seed}`);
  const v = verifyRun({ header: live.header, inputs: live.inputs, seed: live.header.seed, elapsedMs: live.steps * 1000 / 60, maxSteps: MAX_STEPS });
  assert.ok(v.ok, `verify seed ${seed}: ${!v.ok && v.reason}`);
  checked++;
  durations.push(live.steps / 60);
  scores.push(live.world.score);
}
const sorted = (xs: number[]) => [...xs].sort((p, q) => p - q);
const med = (xs: number[]) => sorted(xs)[Math.floor(xs.length / 2)];
console.log(`    bot runs: median ${med(durations).toFixed(1)}s / ${med(scores)} pts, longest ${Math.max(...durations).toFixed(1)}s, best ${Math.max(...scores)} pts`);
console.log(`ok  ${checked} bot runs replay to identical score/floor/combo/death step and verify`);

// ---------------------------------------------------------------------------
// The pentester's cheat: a modified client where you can jump in mid-air and
// cannot die. Its own score is huge; the server's replay with the real engine
// must reject it.
function playModded(seed: number, seconds: number) {
  const world = new GameWorld('default');
  world.reset({ seed, desktopStart: true });
  const rec = new InputRecorder();
  const w = world as unknown as { triggerJump(p: boolean): void };
  let goLeft = true;
  for (let step = 0; step < seconds * 60; step++) {
    // Run at a wall, bounce, run at the other one, jumping whenever it likes (grounded or not).
    const input: InputState = { left: goLeft, right: !goLeft, jump: step % 20 === 0, autoJump: true, tilt: 0 };
    rec.push(input);
    if (input.jump && !world.player.isGrounded) w.triggerJump(false); // the mod: mid-air jump
    const events = world.step(input); // the mod: death events are ignored
    if (events.some((e) => e.type === 'wallHit')) goLeft = !goLeft;
    if (world.player.y > world.cameraY + 400) world.player.vy = -900; // the mod: never sink
  }
  return { score: world.score, header: { v: ENGINE_VERSION, seed, desktopStart: true }, inputs: rec.toArray(), steps: rec.steps };
}

const cheat = playModded(12345, 60);
const cheatVerdict = verifyRun({ header: cheat.header, inputs: cheat.inputs, seed: 12345, elapsedMs: 61_000, maxSteps: MAX_STEPS });
assert.equal(cheatVerdict.ok, false);
assert.equal(!cheatVerdict.ok && cheatVerdict.reason, 'inputs_after_death');
console.log(`ok  modded client (mid-air jumps, no death): claimed ${cheat.score}, replay died at step ${cheatVerdict.result?.diedAtStep} of ${cheat.steps}, score ${cheatVerdict.result?.score} -> rejected: inputs_after_death`);

// ---------------------------------------------------------------------------
// Tampering with a genuine recording.
const real = playLive(777, true);
const base = { header: real.header, inputs: real.inputs, seed: 777, elapsedMs: real.steps * 1000 / 60 + 500, maxSteps: MAX_STEPS };
const reasonOf = (v: ReturnType<typeof verifyRun>) => (v.ok ? 'ok' : v.reason);
assert.equal(reasonOf(verifyRun(base)), 'ok');
assert.equal(reasonOf(verifyRun({ ...base, seed: 778 })), 'seed_mismatch');
assert.equal(reasonOf(verifyRun({ ...base, header: { ...real.header, v: ENGINE_VERSION - 1 } })), 'engine_version');
assert.equal(reasonOf(verifyRun({ ...base, elapsedMs: 0 })), 'faster_than_real_time');
assert.equal(reasonOf(verifyRun({ ...base, elapsedMs: base.elapsedMs + 20_000, inputs: [...real.inputs, 0, 600] })), 'inputs_after_death');
assert.equal(reasonOf(verifyRun({ ...base, inputs: real.inputs.slice(0, -2) })), 'no_death');
assert.equal(reasonOf(verifyRun({ ...base, inputs: [1, 2, 3] })), 'inputs_shape');
assert.equal(reasonOf(verifyRun({ ...base, inputs: [99999, 1] })), 'inputs_code');
assert.equal(reasonOf(verifyRun({ ...base, inputs: [0, 1.5] })), 'inputs_count');
assert.equal(reasonOf(verifyRun({ ...base, inputs: [0, MAX_STEPS + 1] })), 'inputs_too_long');
assert.equal(reasonOf(verifyRun({ ...base, header: null })), 'header_shape');
assert.equal(reasonOf(verifyRun({ ...base, inputs: 'x' })), 'inputs_shape');
console.log('ok  tampered recordings rejected: seed, version, too fast, extra/missing steps, malformed');

// Platform layout is a function of the seed only.
const a = new GameWorld(); a.reset({ seed: 42, desktopStart: true });
const b = new GameWorld(); b.reset({ seed: 42, desktopStart: true });
const c = new GameWorld(); c.reset({ seed: 43, desktopStart: true });
const layout = (w: GameWorld) => JSON.stringify(w.platforms.map((p) => [p.x, p.y, p.type]));
assert.equal(layout(a), layout(b));
assert.notEqual(layout(a), layout(c));
console.log('ok  same seed -> same platforms, different seed -> different platforms');
