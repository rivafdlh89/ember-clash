// moves.js — every move: name, damage, reach, startup / active / recovery.
// Each fighter has 4 moves with clearly different reach and recovery:
// jab (fast, short), sweep (mid, low), heavy (slow, long, big damage),
// special (projectile, longest reach, longest recovery).
// Move function names are explicit so the source outline reads as a moveset.
export const MOVES = {
  bruno: {
    jab:   { key: 'jab',   name: 'Ember Jab',    dmg: 6,  reach: 92,  startup: 0.08, active: 0.08, recovery: 0.14, hitstop: 0.06, knockback: 90,  kind: 'punch' },
    sweep: { key: 'sweep', name: 'Coal Sweep',   dmg: 9,  reach: 118, startup: 0.14, active: 0.10, recovery: 0.24, hitstop: 0.08, knockback: 170, kind: 'kick' },
    heavy: { key: 'heavy', name: 'Furnace Slam', dmg: 15, reach: 138, startup: 0.26, active: 0.10, recovery: 0.38, hitstop: 0.14, knockback: 320, kind: 'slam' },
    special:{ key: 'special', name: 'Ember Blast', dmg: 12, reach: 999, startup: 0.22, active: 0.06, recovery: 0.45, hitstop: 0.10, knockback: 240, kind: 'projectile', projSpeed: 560, projSize: 26 },
  },
  kira: {
    jab:   { key: 'jab',   name: 'Needle Jab',   dmg: 5,  reach: 84,  startup: 0.06, active: 0.07, recovery: 0.11, hitstop: 0.05, knockback: 70,  kind: 'punch' },
    sweep: { key: 'sweep', name: 'Tide Sweep',   dmg: 8,  reach: 112, startup: 0.11, active: 0.09, recovery: 0.20, hitstop: 0.07, knockback: 150, kind: 'kick' },
    heavy: { key: 'heavy', name: 'Cyclone Kick', dmg: 13, reach: 132, startup: 0.22, active: 0.10, recovery: 0.32, hitstop: 0.12, knockback: 300, kind: 'kick' },
    special:{ key: 'special', name: 'Cyan Wave',  dmg: 11, reach: 999, startup: 0.18, active: 0.06, recovery: 0.40, hitstop: 0.10, knockback: 220, kind: 'projectile', projSpeed: 640, projSize: 24 },
  },
};

export function moveDuration(m) { return m.startup + m.active + m.recovery; }
export function moveIsActive(m, t) { return t >= m.startup && t < m.startup + m.active; }
export function moveName(fighterId, key) { return MOVES[fighterId][key].name; }

// Reach in px from the attacker's chest to the tip of the strike.
export function jabPunch() { return 'jab'; }
export function sweepKick() { return 'sweep'; }
export function heavyStrike() { return 'heavy'; }
export function specialBlast() { return 'special'; }
