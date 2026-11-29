// shots.js — deterministic screenshot scenes behind ?shot=<name>&seed=<n>.
// Each scene plays the real rules forward from a fresh match with scripted
// inputs, so the frame is what a real game looks like and the same seed
// always gives the same frame. Scenes:
//   cover — mid-fight, both fighters + HUD + timer/round, Bruno mid-jab
//   range — Kira's Cyan Wave mid-flight from long range: Kira still in
//           her attack pose, reach arc sweeping to the live orb
//   ko    — round over: K.O. banner, Kira down, Bruno 1–0, his bar not empty
//   block — Bruno's Coal Sweep blocked by Kira's guard (block spark + GUARD)
import { STEP } from './config.js';
import { PHASE, startMatch } from './rounds.js';
import { stepWorld } from './boot.js';

// Scripted intent per fighter per frame: {move, jump, block, buffered}.
function intent(move, jump, block, buffered) {
  return { move: move || 0, jump: !!jump, block: !!block, buffered: buffered || null, bufferT: 0 };
}

function runSteps(world, seconds, script) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) {
    const s = script(i);
    stepWorld(world, STEP, s.p1, s.p2);
    if (world.match.phase === PHASE.ROUND_END || world.match.phase === PHASE.MATCH_END) break;
  }
}

// Step one frame at a time until `stop(world)` is true (or time runs out).
// This freezes the frame the instant a spark lands, before it fades.
function runUntil(world, seconds, script, stop) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) {
    const s = script(i);
    stepWorld(world, STEP, s.p1, s.p2);
    if (stop(world)) break;
    if (world.match.phase === PHASE.ROUND_END || world.match.phase === PHASE.MATCH_END) break;
  }
}

// Walk toward each other until in jab range, then hold.
function approach(world) {
  return () => {
    const gap = Math.abs(world.a.x - world.b.x);
    if (gap > 150) return { p1: intent(1, false, false), p2: intent(-1, false, false) };
    return { p1: intent(0, false, false), p2: intent(0, false, false) };
  };
}

function openFight(world) {
  const { a, b, match } = world;
  startMatch(match, a, b, world.combat);
  // Skip the intro banner so the frame is pure gameplay.
  match.phase = PHASE.FIGHT; match.phaseT = 0;
  match.banner = ''; match.bannerSub = '';
}

export function stageShot(name, world) {
  const { a, b, match } = world;
  openFight(world);

  if (name === 'range') {
    // Long-range staging (J2): NO approach — Kira fires Cyan Wave from
    // the opening distance (~460 px apart). Freeze mid-flight, while Kira
    // is still in her attack pose, so the reach arc sweeps from her to
    // the live orb and the shot reads as a ranged attack, not point-blank.
    // (The old staging froze on impact at point-blank range, where the
    // arc had already shrunk to a few faint dashes next to Bruno.)
    const midFlight = (w) => {
      const orb = w.combat.projectiles[0];
      return !!orb && !orb.spent && orb.x < 660 && w.b.state === 'attack';
    };
    runUntil(world, 3, (i) => ({
      p1: intent(0, false, false),
      p2: intent(0, false, false, i === 0 ? 'special' : null),
    }), midFlight);
    // Defensive fallback: if the mid-flight window was missed somehow,
    // freeze on the first live orb instead of an impact frame.
    if (!midFlight(world)) {
      openFight(world);
      runUntil(world, 3, (i) => ({
        p1: intent(0, false, false),
        p2: intent(0, false, false, i === 0 ? 'special' : null),
      }), (w) => {
        const orb = w.combat.projectiles[0];
        return !!orb && !orb.spent;
      });
    }
    match.timeLeft = 47;
    return;
  }

  if (name === 'ko') {
    // Bruno beats Kira down: approach, heavy, recover, repeat until K.O.
    runSteps(world, 1.6, approach(world));
    let guard = 0;
    while (world.match.phase === PHASE.FIGHT && guard < 12) {
      guard += 1;
      const hpBefore = b.hp;
      // Close the gap first (a heavy knocks Kira back each time).
      runUntil(world, 2.5, approach(world), (w) => Math.abs(w.a.x - w.b.x) <= 150 || w.match.phase !== PHASE.FIGHT);
      if (world.match.phase !== PHASE.FIGHT) break;
      runUntil(world, 1.2, (i) => ({
        p1: intent(0, false, false, i === 0 ? 'heavy' : null),
        p2: intent(0, false, false),
      }), (w) => w.b.hp < hpBefore || w.match.phase !== PHASE.FIGHT);
      runSteps(world, 0.45, () => ({ p1: intent(0, false, false), p2: intent(0, false, false) }));
    }
    // Safety net through the real rules: one last heavy on 1 HP.
    if (world.match.phase === PHASE.FIGHT) {
      b.hp = 1;
      runUntil(world, 2.5, approach(world), (w) => Math.abs(w.a.x - w.b.x) <= 150 || w.match.phase !== PHASE.FIGHT);
      runSteps(world, 1.2, (i) => ({ p1: intent(0, false, false, i === 0 ? 'heavy' : null), p2: intent(0, false, false) }));
    }
    return;
  }

  if (name === 'block') {
    // Kira holds guard first (past the parry window), then Bruno sweeps:
    // a clean BLOCK + guard shield, frozen on the block spark.
    runSteps(world, 1.6, approach(world));
    runSteps(world, 0.5, () => ({ p1: intent(0, false, false), p2: intent(0, false, true) }));
    runUntil(world, 1.2, (i) => ({
      p1: intent(0, false, false, i === 0 ? 'sweep' : null),
      p2: intent(0, false, true),
    }), (w) => w.combat.sparks.length > 0);
    match.timeLeft = 52;
    return;
  }

  // cover (default): mid-fight at 52s, Bruno mid-jab, Kira answering.
  runSteps(world, 1.6, approach(world));
  a.hp = 78; b.hp = 84;
  match.timeLeft = 52;
  // Bruno starts a jab; freeze one frame into its active window.
  runSteps(world, 0.12, (i) => ({ p1: intent(0, false, false, i === 0 ? 'jab' : null), p2: intent(0, false, false) }));
}
