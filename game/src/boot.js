// boot.js — the game world, the per-step fighter update, and the
// browser entry point. The simulation is a fixed 1/60s step: the world
// advances one frame at a time, and the renderer draws whatever state
// the world is in. Input is only read while a round is actually being
// fought; during intro / round-end / match-end the fighters stand still.
import { FIELD, STEP } from './config.js';
import { FIGHTER_DEFS, createFighter } from './fighters.js';
import { MOVES, moveDuration } from './moves.js';
import { PHASE, createMatch, startMatch, stepRounds, stepPhase } from './rounds.js';
import {
  createInput, attachKeyboard, handleInput, consumeBuffer, endFrameInput,
  P1_KEYS, P2_KEYS, PENDING_FRAMES,
} from './input.js';
import { createAudio, ensureAudio, sfx } from './audio.js';
import {
  GRAVITY, createCombat, clampToWalls, separateBodies,
  checkMeleeHit, stepProjectiles, stepFx,
} from './combat.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

// An intent with nothing pressed, used when the phase ignores input.
const EMPTY_INTENT = { move: 0, jump: false, block: false, buffered: null, bufferT: 0 };

export function createWorld(seed) {
  return {
    a: createFighter(FIGHTER_DEFS[0], FIELD.width * 0.32, 1),
    b: createFighter(FIGHTER_DEFS[1], FIELD.width * 0.68, -1),
    match: createMatch(),
    combat: createCombat(seed === undefined ? 1 : seed),
    time: 0,
    audio: undefined, // set by boot(); the sim driver sets it too
    input: undefined, // set by boot()
  };
}

function startMove(w, f, action) {
  const move = MOVES[f.def.id][action];
  if (!move) return false;
  f.state = 'attack';
  f.stateT = 0;
  f.move = move;
  f.moveT = 0;
  f.moveHitDone = false;
  f.projSpawned = false;
  f.vx = 0;
  f.blocking = false;
  return true;
}

// One fighter, one fixed step. Input is a per-player intent
// {move, jump, block, buffered, bufferT}. The order inside a step is:
// read the input and change state, then advance the new state's timers
// and motion, then gravity, the wall clamp, and the facing.
function stepFighter(w, f, intent, dt) {
  const opp = f === w.a ? w.b : w.a;
  const prevState = f.state;
  const wasFree = prevState === 'idle' || prevState === 'walk' || prevState === 'jump';

  if (f.flashT > 0) f.flashT -= dt;

  // A move pressed while the fighter cannot act is held on the fighter
  // (up to PENDING_FRAMES) instead of being eaten. A second press
  // replaces the held one. Hurt / KO / win cannot queue anything.
  if ((prevState === 'attack' || prevState === 'block') && intent.buffered) {
    f.pendingMove = intent.buffered;
    f.pendingT = PENDING_FRAMES;
    consumeBuffer(intent);
  }

  // Letting go of guard drops it at once; a hit landing on the release
  // step itself is still blocked, one step later it is not.
  if (f.state === 'block' && !intent.block) {
    f.state = 'idle';
    f.blocking = false;
    f.blockT = 0;
  }

  if (f.state === 'idle' || f.state === 'walk' || f.state === 'jump') {
    if (wasFree && f.pendingMove && f.pendingT > 0) {
      // A held move fires the moment the fighter is free again. It does
      // not fire on the step the fighter was freed, but on the next one.
      startMove(w, f, f.pendingMove);
      f.pendingMove = null;
      f.pendingT = 0;
    } else if (wasFree && intent.buffered) {
      startMove(w, f, intent.buffered);
      consumeBuffer(intent);
    } else if (intent.jump && f.onGround && f.state !== 'jump') {
      f.vy = -f.def.jumpSpeed;
      f.onGround = false;
      f.state = 'jump';
      f.blocking = false;
      sfx.jump(w.audio);
    } else if (intent.block && f.onGround && f.state !== 'jump') {
      f.state = 'block';
      f.blockT = 0;
      f.blocking = true;
      f.vx = 0;
    } else if (f.state === 'jump') {
      f.vx = intent.move * f.def.walkSpeed; // full air control
    } else if (intent.move !== 0) {
      f.vx = intent.move * f.def.walkSpeed;
      f.state = 'walk';
    } else {
      f.vx = 0;
      f.state = 'idle';
    }
  }

  // Advance the state the fighter is in now.
  f.stateT += dt;
  if (f.state === 'attack') {
    f.moveT += dt;
    if (f.move && f.moveT > moveDuration(f.move)) {
      f.state = 'idle';
      f.move = null; // moveT stays frozen at its final value
    }
  } else if (f.state === 'block') {
    // The block timer starts on the step after the guard goes up, so a
    // guard that has been up 8 steps still parries and 9 steps blocks.
    if (prevState === 'block') f.blockT += dt;
    f.vx = 0;
  } else if (f.state === 'walk' || f.state === 'jump') {
    f.x += f.vx * dt;
  } else if (f.state === 'hurt') {
    f.hurtT -= dt;
    f.vx *= 0.9;
    f.x += f.vx * dt;
    if (f.hurtT < 0) {
      f.state = 'idle';
      f.vx = 0;
    }
  } else if (f.state === 'ko') {
    f.koT += dt;
  }

  // Gravity pulls every state down; the floor catches the fall. Landing
  // out of a jump returns to idle or walk, landing out of anything else
  // leaves the state alone.
  f.vy += GRAVITY * dt;
  f.y += f.vy * dt;
  if (f.y >= FIELD.groundY) {
    f.y = FIELD.groundY;
    f.vy = 0;
    f.onGround = true;
    if (f.state === 'jump') f.state = intent.move !== 0 ? 'walk' : 'idle';
  }

  clampToWalls(f);

  // Face the opponent while free; an attack, a stun or a fall locks it.
  if (f.state === 'idle' || f.state === 'walk' || f.state === 'jump' || f.state === 'block') {
    f.facing = opp.x >= f.x ? 1 : -1;
  }

  // A held move ticks down and expires.
  if (f.pendingMove) {
    f.pendingT -= 1;
    if (f.pendingT <= 0) {
      f.pendingMove = null;
      f.pendingT = 0;
    }
  }
}

// One fixed simulation step for the whole world.
export function stepWorld(w, dt, p1, p2) {
  w.time += dt;
  const combat = w.combat;

  // Hitstop freezes the fighters (but not the effects or the clock):
  // sparks keep fading, the round clock keeps running.
  if (combat.hitstop > 0) {
    combat.hitstop = Math.max(0, combat.hitstop - dt);
    stepFx(combat, dt);
    stepPhase(w.match, w.a, w.b, dt, combat);
    return;
  }

  stepFx(combat, dt);
  // Phase first: the intro becomes a fight on this step, so the input
  // below is read as a fight step (the fighters move on the very step
  // the banner flips to FIGHT!). A K.O. in this step still leaves
  // phaseT at 0, because stepRounds ends the round after the fighters.
  stepPhase(w.match, w.a, w.b, dt, combat);
  const inFight = w.match.phase === PHASE.FIGHT;
  const i1 = inFight ? (p1 || EMPTY_INTENT) : EMPTY_INTENT;
  const i2 = inFight ? (p2 || EMPTY_INTENT) : EMPTY_INTENT;
  stepFighter(w, w.a, i1, dt);
  stepFighter(w, w.b, i2, dt);
  separateBodies(w.a, w.b);
  checkMeleeHit(w, w.a, w.b);
  checkMeleeHit(w, w.b, w.a);
  stepProjectiles(w, dt);
  stepRounds(w.match, w.a, w.b, dt);
  combat.hitstop = Math.max(0, combat.hitstop - dt);
}

// Browser entry point: wire the canvas, the keyboard and the loop.
// ?shot=<name>&seed=<n> stages one deterministic screenshot scene and
// stops there instead of running the live game.
export function boot(canvas) {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || 1) || 1;
  const shot = params.get('shot');
  const world = createWorld(seed);
  world.audio = createAudio();
  world.input = createInput();
  const ctx = canvas.getContext('2d');
  window.__game = world;
  window.__input = world.input;
  const detachKeys = attachKeyboard(world.input, window);

  if (shot) {
    stageShot(shot, world);
    render(ctx, world);
    window.__shotReady = true;
    return { world, stop: detachKeys };
  }

  let raf = 0;
  let last = 0;
  let acc = 0;
  let shown = false;

  function tick() {
    const input = world.input;
    handleInput(input, P1_KEYS, input.p1);
    handleInput(input, P2_KEYS, input.p2);
    if (world.match.phase === PHASE.TITLE && input.startPressed) {
      ensureAudio(world.audio);
      startMatch(world.match, world.a, world.b, world.combat);
    } else if (world.match.phase === PHASE.MATCH_END && input.rematchPressed) {
      startMatch(world.match, world.a, world.b, world.combat);
    }
    const before = world.match.phase;
    const beforeBanner = world.match.banner;
    stepWorld(world, STEP, input.p1, input.p2);
    const after = world.match.phase;
    if (before !== after) {
      if (after === PHASE.FIGHT && before === PHASE.INTRO) sfx.bell(world.audio);
      else if (after === PHASE.ROUND_END && world.match.banner === 'K.O.!') sfx.ko(world.audio);
      else if (after === PHASE.MATCH_END) sfx.win(world.audio);
    }
    void beforeBanner;
    endFrameInput(input);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      tick();
      acc -= STEP;
      n += 1;
    }
    if (n === 5) acc = 0;
    render(ctx, world);
    if (!shown) {
      shown = true;
      window.__shotReady = true;
    }
  }

  raf = requestAnimationFrame(frame);
  return {
    world,
    stop() {
      cancelAnimationFrame(raf);
      detachKeys();
    },
  };
}
