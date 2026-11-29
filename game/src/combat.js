// combat.js — hits, block/parry, hit-stop, sparks and damage numbers.
// Pure simulation: no drawing here, only state changes the renderer reads.
import { FIELD, STEP, makeRng } from './config.js';
import { MOVES, moveDuration, moveIsActive } from './moves.js';
import { bodyBox } from './fighters.js';

export const PARRY_WINDOW = 0.14; // seconds after block starts: a parry
export const BLOCK_CHIP = 0; // a clean block takes no damage, only pushback
export const GRAVITY = 2400;

export function createCombat(seed) {
  return {
    hitstop: 0, // seconds the whole sim freezes on a landed hit
    sparks: [], // {x, y, t, life, kind: 'hit'|'block'|'parry', dmg}
    numbers: [], // floating damage numbers {x, y, t, life, text, color}
    projectiles: [], // {x, y, vx, owner, move, r, spent, life, dead}
    rng: makeRng(seed || 1),
    shake: 0,
  };
}

// Signed gap between the attacker's chest front and the defender's body,
// measured along the attacker's facing direction.
function facingGap(a, b) {
  const front = a.x + a.facing * (a.def.width / 2);
  const edge = b.x - a.facing * (b.def.width / 2);
  return (edge - front) * a.facing;
}

function applyHit(combat, atk, def, move) {
  const isBlock = def.blocking && def.state !== 'ko' && def.facing === -atk.facing;
  const isParry = isBlock && def.blockT <= PARRY_WINDOW;
  const cx = def.x - atk.facing * (def.def.width / 2);
  const cy = def.y - def.def.height * 0.62;
  if (isParry) {
    // Parry: no damage, the attacker is stunned, big parry spark.
    atk.state = 'hurt'; atk.stateT = 0; atk.hurtT = 0.55; atk.move = null;
    atk.vx = -atk.facing * 120;
    combat.sparks.push({ x: cx, y: cy, t: 0, life: 0.35, kind: 'parry', dmg: 0 });
    combat.numbers.push({ x: cx, y: cy - 46, t: 0, life: 0.7, text: 'PARRY!', color: '#f0abfc' });
    combat.hitstop = Math.max(combat.hitstop, 0.12);
    combat.shake = 5;
    return 'parry';
  }
  if (isBlock) {
    def.vx = atk.facing * 130;
    combat.sparks.push({ x: cx, y: cy, t: 0, life: 0.22, kind: 'block', dmg: 0 });
    combat.numbers.push({ x: cx, y: cy - 40, t: 0, life: 0.55, text: 'BLOCK', color: '#7dd3fc' });
    combat.hitstop = Math.max(combat.hitstop, 0.05);
    return 'block';
  }
  def.hp = Math.max(0, def.hp - move.dmg);
  def.state = 'hurt'; def.stateT = 0; def.hurtT = move.dmg >= 13 ? 0.34 : 0.22;
  def.move = null; def.flashT = 0.16;
  def.vx = atk.facing * move.knockback;
  combat.sparks.push({ x: cx, y: cy, t: 0, life: 0.3, kind: 'hit', dmg: move.dmg });
  combat.numbers.push({ x: cx, y: cy - 44, t: 0, life: 0.7, text: '-' + move.dmg, color: '#ffe45c' });
  combat.hitstop = Math.max(combat.hitstop, move.hitstop);
  combat.shake = move.dmg >= 13 ? 7 : 4;
  if (def.hp <= 0) { def.state = 'ko'; def.koT = 0; def.vx = 0; }
  return 'hit';
}

// Melee hit check during a move's active frames (once per swing).
// Projectile moves never melee-hit: their damage comes from the orb only.
export function checkMeleeHit(combat, atk, def) {
  if (!atk.move || atk.moveHitDone) return null;
  if (atk.move.kind === 'projectile') return null;
  if (!moveIsActive(atk.move, atk.moveT)) return null;
  if (def.state === 'ko') return null;
  const gap = facingGap(atk, def);
  if (gap > atk.move.reach || gap < -30) return null;
  atk.moveHitDone = true;
  return applyHit(combat, atk, def, atk.move);
}

export function spawnProjectile(combat, owner, move) {
  const y = owner.y - owner.def.height * 0.62;
  combat.projectiles.push({
    x: owner.x + owner.facing * (owner.def.width / 2 + move.projSize),
    y, vx: owner.facing * move.projSpeed, owner, move, r: move.projSize / 2,
    spent: false, life: 0, dead: false,
  });
}

export function stepProjectiles(combat, a, b, dt) {
  for (const p of combat.projectiles) {
    if (p.spent) {
      // A spent orb hangs at the impact point, fading with its spark.
      p.life -= dt;
      if (p.life <= 0) p.dead = true;
      continue;
    }
    p.x += p.vx * dt;
    const target = p.owner === a ? b : a;
    const box = bodyBox(target);
    if (target.state !== 'ko' && p.x + p.r > box.x && p.x - p.r < box.x + box.w
      && p.y + p.r > box.y && p.y - p.r < box.y + box.h) {
      p.spent = true; p.life = 0.25;
      applyHit(combat, p.owner, target, p.move);
    }
    if (p.x < -60 || p.x > FIELD.width + 60) p.dead = true;
  }
  combat.projectiles = combat.projectiles.filter((p) => !p.dead);
}

// Start a move; returns false when the fighter cannot act right now.
export function startMove(f, key) {
  if (f.state === 'ko' || f.state === 'hurt' || f.state === 'attack') return false;
  if (!f.onGround && key === 'sweep') return false;
  const move = MOVES[f.def.id][key];
  f.move = move; f.moveT = 0; f.moveHitDone = false;
  f.state = 'attack'; f.stateT = 0; f.vx = 0;
  if (move.kind === 'projectile') f.projSpawned = false;
  return true;
}

export function stepMove(f, dt, combat) {
  if (f.state !== 'attack' || !f.move) return;
  f.moveT += dt;
  if (f.move.kind === 'projectile' && !f.projSpawned && f.moveT >= f.move.startup) {
    f.projSpawned = true;
    spawnProjectile(combat, f, f.move);
  }
  if (f.moveT >= moveDuration(f.move)) {
    f.move = null; f.state = 'idle'; f.stateT = 0;
  }
}

// Cosmetic timers: sparks, damage numbers, shake decay.
export function stepFx(combat, dt) {
  for (const s of combat.sparks) s.t += dt;
  combat.sparks = combat.sparks.filter((s) => s.t < s.life);
  for (const n of combat.numbers) { n.t += dt; n.y -= 34 * dt; }
  combat.numbers = combat.numbers.filter((n) => n.t < n.life);
  combat.shake = Math.max(0, combat.shake - 30 * dt);
  if (combat.hitstop > 0) combat.hitstop = Math.max(0, combat.hitstop - dt);
}
export { STEP };
