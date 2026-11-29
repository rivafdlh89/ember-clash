// boot.js — world creation, the fixed-step loop, and the ?shot= staging hook.
// This is the thin wiring between modules: it owns no rules itself.
import { FIELD, STEP } from './config.js';
import { FIGHTER_DEFS, createFighter } from './fighters.js';
import { createCombat, checkMeleeHit, stepMove, stepProjectiles, stepFx, startMove, GRAVITY } from './combat.js';
import { createMatch, startMatch, stepRounds, stepPhase, PHASE } from './rounds.js';
import { createInput, attachKeyboard, handleInput, consumeBuffer, endFrameInput, P1_KEYS, P2_KEYS, PENDING_FRAMES } from './input.js';
import { render } from './render.js';
import { createAudio, ensureAudio, sfx } from './audio.js';
import { stageShot } from './shots.js';

export function createWorld(seed) {
  const a = createFighter(FIGHTER_DEFS[0], FIELD.width * 0.32, 1);
  const b = createFighter(FIGHTER_DEFS[1], FIELD.width * 0.68, -1);
  return { a, b, match: createMatch(), combat: createCombat(seed || 1), time: 0 };
}

function stepFighter(world, f, other, slot, dt) {
  if (f.state === 'ko' || f.state === 'win') return;
  // Facing: always face the opponent while idle/walking.
  if (f.state === 'idle' || f.state === 'walk') f.facing = other.x >= f.x ? 1 : -1;
  // Block: hold to guard; cannot walk while guarding.
  const wasBlocking = f.blocking;
  f.blocking = !!slot.block && f.onGround && f.state !== 'attack' && f.state !== 'hurt';
  if (f.blocking) {
    f.blockT = wasBlocking ? f.blockT + dt : 0;
    f.vx = 0;
    if (f.state !== 'block') { f.state = 'block'; f.stateT = 0; }
  } else if (f.state === 'block') {
    f.state = 'idle'; f.stateT = 0;
  }
  if (f.state === 'hurt') {
    f.hurtT -= dt;
    // Knockback friction: a hurt fighter slides, then stops.
    f.vx *= Math.max(0, 1 - 6 * dt);
    if (f.hurtT <= 0) { f.state = 'idle'; f.stateT = 0; f.vx = 0; }
  }
  if (f.blocking) f.vx *= Math.max(0, 1 - 8 * dt); // block pushback decays
  if (f.flashT > 0) f.flashT -= dt;
  // Buffered move (E7): pull this frame's press out of the slot, then
  // hold it ON THE FIGHTER until the fighter can act — never eat it
  // while busy. A press made mid-attack / mid-hurt / while blocking
  // fires on recovery (or expires after PENDING_FRAMES), so inputs come
  // out when you mean them. If startMove still refuses (e.g. sweep
  // pressed mid-air), the move is handed back and retried briefly.
  const pressed = consumeBuffer(slot);
  if (pressed) { f.pendingMove = pressed; f.pendingT = PENDING_FRAMES; }
  if (f.pendingMove) {
    if (f.state !== 'attack' && f.state !== 'hurt' && !f.blocking) {
      const action = f.pendingMove;
      f.pendingMove = null; f.pendingT = 0;
      if (startMove(f, action)) {
        if (action === 'special') sfx.whoosh(world.audio);
      } else {
        f.pendingMove = action; f.pendingT = 6; // retry briefly (e.g. on landing)
      }
    } else {
      f.pendingT -= 1;
      if (f.pendingT <= 0) f.pendingMove = null;
    }
  }
  // Movement.
  if (f.state === 'idle' || f.state === 'walk') {
    f.vx = slot.move * f.def.walkSpeed;
    f.state = slot.move !== 0 ? 'walk' : 'idle';
    if (slot.jump && f.onGround) {
      f.vy = -f.def.jumpSpeed; f.onGround = false; f.state = 'jump';
      sfx.jump(world.audio);
    }
  }
  if (!f.onGround) {
    f.vy += GRAVITY * dt;
    f.y += f.vy * dt;
    if (f.y >= FIELD.groundY) { f.y = FIELD.groundY; f.vy = 0; f.onGround = true; if (f.state === 'jump') f.state = 'idle'; }
  }
  f.x += f.vx * dt;
  const half = f.def.width / 2;
  f.x = Math.max(30 + half, Math.min(FIELD.width - 30 - half, f.x));
  f.stateT += dt;
  stepMove(f, dt, world.combat);
}

// One fixed simulation step. Pure except for sound effects.
export function stepWorld(world, dt, p1, p2) {
  const { a, b, match, combat } = world;
  world.time += dt;
  stepPhase(match, a, b, dt, combat);
  if (combat.hitstop > 0) { stepFx(combat, dt); return; }
  if (match.phase === PHASE.FIGHT) {
    stepFighter(world, a, b, p1, dt);
    stepFighter(world, b, a, p2, dt);
    // Keep bodies from overlapping: push apart.
    const minGap = (a.def.width + b.def.width) / 2 - 6;
    const gap = b.x - a.x;
    if (Math.abs(gap) < minGap && a.state !== 'ko' && b.state !== 'ko') {
      const push = (minGap - Math.abs(gap)) / 2;
      const s = gap >= 0 ? 1 : -1;
      a.x -= push * s; b.x += push * s;
    }
    const r1 = checkMeleeHit(combat, a, b);
    const r2 = checkMeleeHit(combat, b, a);
    const heavyHit = (r1 === 'hit' && a.move && a.move.dmg >= 13) || (r2 === 'hit' && b.move && b.move.dmg >= 13);
    if (r1 === 'hit' || r2 === 'hit') sfx.hit(world.audio, heavyHit);
    if (r1 === 'block' || r2 === 'block') sfx.block(world.audio);
    if (r1 === 'parry' || r2 === 'parry') sfx.parry(world.audio);
    stepProjectiles(combat, a, b, dt);
    const ended = stepRounds(match, a, b, dt);
    if (ended === 'ko') sfx.ko(world.audio);
    if (ended === 'time') sfx.bell(world.audio);
  }
  stepFx(combat, dt);
}

export function boot(canvas) {
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || 1);
  const world = createWorld(seed);
  world.audio = createAudio();
  const input = createInput();
  attachKeyboard(input, window);
  window.addEventListener('pointerdown', () => ensureAudio(world.audio), { once: true });
  window.addEventListener('keydown', () => ensureAudio(world.audio), { once: true });

  if (shot) {
    // Deterministic staged scene: render once, then signal readiness.
    stageShot(shot, world);
    render(ctx, world, world.time);
    window.__shotReady = true;
    window.__game = world;
    return world;
  }

  // Live mode starts on the title screen; Enter starts the match.
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    handleInput(input, P1_KEYS, input.p1);
    handleInput(input, P2_KEYS, input.p2);
    if (input.startPressed && world.match.phase === PHASE.TITLE) {
      startMatch(world.match, world.a, world.b, world.combat);
      sfx.bell(world.audio);
    }
    if (input.rematchPressed && world.match.phase === PHASE.MATCH_END) {
      startMatch(world.match, world.a, world.b, world.combat);
    }
    while (acc >= STEP) {
      stepWorld(world, STEP, input.p1, input.p2);
      acc -= STEP;
    }
    endFrameInput(input);
    render(ctx, world, world.time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__game = world;
  window.__input = input; // debug hook for headless playtests
  window.__shotReady = true;
  return world;
}
