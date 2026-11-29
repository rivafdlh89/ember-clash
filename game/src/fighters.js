// fighters.js — the two fighters: identity, silhouette, stats, state.
// BRUNO "Ember Brawler": tall, broad, warm ember-orange/red.
// KIRA "Teal Swift": slim, quick, cool teal/cyan. Silhouettes and palettes
// are deliberately opposite so they read apart even at contact-sheet size.
import { FIELD } from './config.js';

export const FIGHTER_DEFS = [
  {
    id: 'bruno',
    name: 'BRUNO',
    title: 'Ember Brawler',
    height: 168, // standing height in px (tall)
    width: 74, // body width (broad)
    walkSpeed: 230,
    jumpSpeed: 780,
    hp: 100,
    main: '#f97316', // ember orange
    dark: '#c2410c',
    accent: '#ef4444', // red
    trim: '#fde68a',
    skin: '#f2b27d',
    outline: '#1c0f08',
  },
  {
    id: 'kira',
    name: 'KIRA',
    title: 'Teal Swift',
    height: 138, // shorter, slimmer
    width: 48,
    walkSpeed: 320,
    jumpSpeed: 860,
    hp: 100,
    main: '#14b8a6', // teal
    dark: '#0f766e',
    accent: '#22d3ee', // cyan
    trim: '#a5f3fc',
    skin: '#e8c39a',
    outline: '#06231f',
  },
];

// A live fighter: position is the feet centre; x is clamped to the arena.
export function createFighter(def, x, facing) {
  return {
    def,
    x,
    y: FIELD.groundY, // feet y
    vx: 0,
    vy: 0,
    facing, // 1 = faces right, -1 = faces left
    hp: def.hp,
    wins: 0,
    state: 'idle', // idle | walk | jump | attack | hurt | block | ko | win
    stateT: 0,
    move: null, // active move def (see moves.js)
    moveT: 0,
    moveHitDone: false,
    projSpawned: false,
    blocking: false,
    blockT: 0, // how long the block has been held (parry window at start)
    hurtT: 0,
    flashT: 0, // white hit flash timer
    pendingMove: null, // buffered move held while busy (E7): fires on recovery
    pendingT: 0, // frames left before the held move expires
    onGround: true,
    koT: 0,
  };
}

export function resetFighter(f, x, facing) {
  f.x = x; f.y = FIELD.groundY; f.vx = 0; f.vy = 0; f.facing = facing;
  f.hp = f.def.hp; f.state = 'idle'; f.stateT = 0;
  f.move = null; f.moveT = 0; f.moveHitDone = false; f.projSpawned = false;
  f.blocking = false; f.blockT = 0; f.hurtT = 0; f.flashT = 0;
  f.pendingMove = null; f.pendingT = 0;
  f.onGround = true; f.koT = 0;
}

// Horizontal body box used for hit tests (feet-anchored).
export function bodyBox(f) {
  const w = f.def.width;
  const h = f.state === 'ko' ? 34 : f.def.height;
  return { x: f.x - w / 2, y: f.y - h, w, h };
}
