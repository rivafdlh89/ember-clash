// combat.js — strikes, guards, projectiles and on-screen hit effects.
// A strike is resolved the moment a move's active window overlaps the
// other fighter: clean hit, block, or parry. Everything here is pure
// simulation (no drawing); the renderer reads combat.sparks / numbers /
// shake to show what happened. Durations below are the measured rules:
// hurt is a countdown (light 0.22s, heavy 0.34s, parry stun 0.55s),
// a parry only lands inside the first 0.15s of a block.
import { FIELD, STEP, PALETTE, makeRng } from './config.js';
import { sfx } from './audio.js';

export const PUSH_DIST = 55; // fighters are never closer than this, centre to centre
export const WALL_LEFT = 30; // arena edge the fighters' bodies cannot cross
export const WALL_RIGHT = 1250;
export const GRAVITY = 2400; // px/s^2, pulls every fighter down
export const HURT_LIGHT = 0.22; // seconds of stun after a light hit
export const HURT_HEAVY = 0.34; // seconds of stun after a heavy hit
export const PARRY_STUN = 0.55; // seconds the parried attacker is stunned
export const PARRY_WINDOW = 0.15; // a block this fresh turns a hit into a parry
export const BLOCK_PUSH = 130; // speed a blocked fighter is shoved (then braced)
export const PARRY_PUSH = 120; // speed a parried attacker is shoved back
export const BLOCK_HITSTOP = 0.05; // freeze after a blocked hit
export const PARRY_HITSTOP = 0.12; // freeze after a parry
export const FLASH_TIME = 0.16; // white hit-flash length
export const ORB_MARGIN = 64; // how far past the screen an orb flies before it dies

export function createCombat(seed) {
  return {
    projectiles: [], // live orbs: {x, y, vx, owner, move, r, spent, life, dead}
    sparks: [], // impact stars: {x, y, t, life, kind, dmg}
    numbers: [], // floating text: {x, y, t, life, text, color}
    hitstop: 0, // freeze timer; while > 0 the fighters do not step
    shake: 0, // screen shake left; decays 0.5 per step
    rng: makeRng(seed === undefined ? 1 : seed),
  };
}

// Keep a body inside the arena walls. The clamp is on the feet centre,
// so the visible edge stops at WALL_LEFT / WALL_RIGHT. Velocity is left
// alone: a fighter held against a wall keeps pushing into it.
export function clampToWalls(f) {
  const half = f.def.width / 2;
  if (f.x < WALL_LEFT + half) f.x = WALL_LEFT + half;
  if (f.x > WALL_RIGHT - half) f.x = WALL_RIGHT - half;
}

// Push two overlapping bodies apart until their centres are PUSH_DIST
// apart, splitting the overlap evenly. This runs after the wall clamp,
// so a fighter shoved into a wall can end up a little past it until the
// next step's clamp pulls them back in.
export function separateBodies(a, b) {
  const dist = b.x - a.x;
  const overlap = PUSH_DIST - Math.abs(dist);
  if (overlap <= 0) return;
  const dir = dist >= 0 ? 1 : -1;
  const half = overlap / 2;
  a.x -= dir * half;
  b.x += dir * half;
}

// --- hit effects -------------------------------------------------------

function chestPoint(target) {
  return {
    x: target.x + target.facing * (target.def.width / 2),
    y: target.y - target.def.height * 0.62,
  };
}

function addSpark(combat, x, y, kind, dmg, life) {
  combat.sparks.push({ x, y, t: STEP, life, kind, dmg });
}

function addNumber(combat, x, y, text, color, life) {
  combat.numbers.push({ x, y: y - 34 * STEP, t: STEP, life, text, color });
}

// A clean hit: damage, stun, knockback, flash, freeze and shake.
function landHit(w, striker, victim, move) {
  const combat = w.combat;
  victim.hp = Math.max(0, victim.hp - move.dmg);
  victim.state = 'hurt';
  victim.stateT = 0;
  victim.hurtT = move.key === 'heavy' ? HURT_HEAVY : HURT_LIGHT;
  victim.flashT = FLASH_TIME;
  victim.move = null;
  victim.blocking = false;
  const away = victim.x >= striker.x ? 1 : -1;
  victim.vx = away * move.knockback;
  if (victim.hp <= 0) victim.vx = 0; // a killing blow plants the loser
  combat.hitstop = move.hitstop;
  combat.shake = move.key === 'heavy' ? 6.5 : 3.5;
  const p = chestPoint(victim);
  addSpark(combat, p.x, p.y, 'hit', move.dmg, 0.3);
  addNumber(combat, p.x, p.y - 44, '-' + move.dmg, PALETTE.spark, 0.7);
  sfx.hit(w.audio, move.key === 'heavy');
  return 'hit';
}

// A held guard absorbs the blow: no damage, a fixed shove, a short freeze.
function landBlock(w, striker, victim, move) {
  const combat = w.combat;
  const away = victim.x >= striker.x ? 1 : -1;
  victim.vx = away * BLOCK_PUSH;
  victim.flashT = 0;
  combat.hitstop = BLOCK_HITSTOP;
  combat.shake = 0;
  const p = chestPoint(victim);
  addSpark(combat, p.x, p.y, 'block', 0, 0.22);
  addNumber(combat, p.x, p.y - 40, 'BLOCK', PALETTE.block, 0.55);
  sfx.block(w.audio);
  return 'block';
}

// A fresh guard turns the blow back on the striker: the attacker is
// cancelled mid-move and stunned, the defender keeps their guard.
function landParry(w, striker, victim, move) {
  const combat = w.combat;
  striker.state = 'hurt';
  striker.stateT = 0;
  striker.hurtT = PARRY_STUN;
  striker.move = null;
  striker.blocking = false;
  const away = striker.x >= victim.x ? 1 : -1;
  striker.vx = away * PARRY_PUSH;
  striker.flashT = 0;
  victim.vx = 0;
  victim.flashT = 0;
  combat.hitstop = PARRY_HITSTOP;
  combat.shake = 4.5;
  const p = chestPoint(victim);
  addSpark(combat, p.x, p.y, 'parry', 0, 0.35);
  addNumber(combat, p.x, p.y - 46, 'PARRY!', PALETTE.parry, 0.7);
  sfx.parry(w.audio);
  return 'parry';
}

// Resolve one strike against one fighter. Returns 'hit' | 'block' |
// 'parry' (never null: the caller already checked contact). The strike
// is a move def; for an orb the move is the orb owner's special.
export function strikeTarget(w, striker, victim, move) {
  if (victim.blocking && victim.state === 'block') {
    if (victim.blockT < PARRY_WINDOW) return landParry(w, striker, victim, move);
    return landBlock(w, striker, victim, move);
  }
  return landHit(w, striker, victim, move);
}

// --- melee -------------------------------------------------------------

// Edge gap between two bodies, in px. A strike lands when the gap is
// inside the move's reach; height is ignored, so a ground strike can
// catch a jumping fighter and an air strike can catch a grounded one.
export function edgeGap(a, b) {
  return Math.abs(b.x - a.x) - (a.def.width + b.def.width) / 2;
}

export function moveIsLive(move, t) {
  return t >= move.startup && t < move.startup + move.active;
}

export function checkMeleeHit(w, attacker, target) {
  const move = attacker.move;
  if (!move || attacker.state !== 'attack' || attacker.moveHitDone) return null;
  if (move.kind === 'projectile') return null; // specials hurt through the orb
  if (!moveIsLive(move, attacker.moveT)) return null;
  if (edgeGap(attacker, target) > move.reach) return null;
  attacker.moveHitDone = true;
  return strikeTarget(w, attacker, target, move);
}

// --- projectiles -------------------------------------------------------

export function spawnProjectile(w, fighter) {
  const move = fighter.move;
  if (!move || move.kind !== 'projectile') return null;
  const size = move.projSize;
  const orb = {
    x: fighter.x + fighter.facing * (fighter.def.width / 2 + size),
    y: fighter.y - fighter.def.height * 0.62,
    vx: fighter.facing * move.projSpeed,
    owner: fighter,
    move,
    r: size / 2,
    spent: false,
    life: 0,
    dead: false,
  };
  w.combat.projectiles.push(orb);
  fighter.projSpawned = true;
  return orb;
}

function orbHits(orb, target) {
  return orb.x + orb.r >= target.x - target.def.width / 2
    && orb.x - orb.r <= target.x + target.def.width / 2;
}

export function stepProjectiles(w, dt) {
  const combat = w.combat;
  const fighters = [w.a, w.b];
  for (const orb of combat.projectiles) {
    if (orb.dead) continue;
    if (orb.spent) {
      orb.life -= dt;
      if (orb.life <= 0) orb.dead = true;
      continue;
    }
    orb.x += orb.vx * dt;
    const target = orb.owner === w.a ? w.b : w.a;
    if (target.state !== 'ko' && target.state !== 'win' && orbHits(orb, target)) {
      strikeTarget(w, orb.owner, target, orb.move);
      orb.spent = true;
      orb.life = 0.25;
      continue;
    }
    if (orb.x < -ORB_MARGIN || orb.x > FIELD.width + ORB_MARGIN) orb.dead = true;
  }
  combat.projectiles = combat.projectiles.filter((o) => !o.dead);
  // New orbs appear after the old ones moved, so a fresh orb does not
  // travel or land on the step it spawns.
  for (const f of fighters) {
    if (f.state === 'attack' && f.move && f.move.kind === 'projectile'
      && !f.projSpawned && f.moveT >= f.move.startup) {
      const orb = spawnProjectile(w, f);
      if (orb) sfx.whoosh(w.audio);
    }
  }
}

// --- frame effects -----------------------------------------------------

// Age sparks and floating numbers, decay the shake. Runs every step,
// frozen ones included, so effects keep fading through hitstop.
export function stepFx(combat, dt) {
  combat.shake = Math.max(0, combat.shake - 0.5);
  for (const s of combat.sparks) s.t += dt;
  combat.sparks = combat.sparks.filter((s) => s.t < s.life);
  for (const n of combat.numbers) {
    n.t += dt;
    n.y -= 34 * dt;
  }
  combat.numbers = combat.numbers.filter((n) => n.t < n.life);
}
