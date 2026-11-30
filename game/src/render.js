// render.js — Ember Clash renderer (re-authored from zero).
//
// Stick-figure fighters drawn from thick outlined strokes: a round head
// with a crest (Bruno) or headband (Kira), a torso, two arms, two legs,
// and a coloured fist. Poses come from the fighter state and the active
// move; everything is positioned from the fighter's own (x, y, facing)
// and its def height, so a re-shoot of the same simulation state draws
// the same picture.
//
// The stage comes from stage.js. The HUD and the round banner are drawn
// without the screen shake; the world (fighters, orbs, sparks, arc)
// shakes by combat.shake through Math.random(), exactly like the
// original, so two renders of the same frozen state differ only by the
// shake jitter.

import { FIELD, PALETTE, FONT, FONT_BODY } from './config.js';
import { PHASE } from './rounds.js';
import { drawStage } from './stage.js';

// ---- colour helpers -------------------------------------------------------

// Lighten a hex colour toward white by amt (0..1). Used for the hit
// flash: a fighter whose flashT is up is drawn 55% toward white.
function lighten(hex, amt) {
  if (amt <= 0) return hex;
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = (c) => Math.round(c + (255 - c) * amt);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

// Colours for one fighter, flash-lightened when flashT is up.
function fighterColours(f) {
  const d = f.def;
  const amt = f.flashT > 0 ? 0.55 * Math.min(1, f.flashT / 0.16) : 0;
  return {
    main: lighten(d.main, amt),
    dark: lighten(d.dark, amt),
    accent: lighten(d.accent, amt),
    trim: lighten(d.trim, amt),
    skin: lighten(d.skin, amt),
    outline: lighten(d.outline, amt),
  };
}

// ---- stroke helpers -------------------------------------------------------

// A thick round-capped line with a dark outline: draw the outline first
// (a few px wider), then the coloured core on top.
function limb(ctx, x1, y1, x2, y2, width, colour, outline) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = outline;
  ctx.lineWidth = width + 4;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function disc(ctx, x, y, r, fill, outline, outlineWidth) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline; ctx.lineWidth = outlineWidth || 3;
    ctx.stroke();
  }
}

// ---- fighter geometry -----------------------------------------------------
//
// All joints are derived from the fighter's ground position (f.x, f.y),
// its facing (+1 right, -1 left) and its def height H. The proportions
// below reproduce the entry screenshots: the head sits with its centre
// ~0.92*H above the ground, the shoulders at ~0.78*H, the hips at
// ~0.45*H. A pose is a lean (how far the shoulders sit ahead of the
// hips, in fractions of H) plus hand and foot targets.

function joints(f, pose) {
  const H = f.def.height;
  const dir = f.facing;
  const x = f.x, y = f.y;
  const headR = H * 0.107;
  const headY = y - H * 0.92;
  const shoulderY = y - H * 0.78;
  const hipY = y - H * 0.45;
  const lean = pose.lean || 0;
  const hipX = x;
  const shoulderX = x + dir * lean * H * 0.22;
  const headX = shoulderX + dir * lean * H * 0.10;
  return { H, dir, x, y, headR, headY, shoulderY, hipY, hipX, shoulderX, headX };
}

// Pose table: hand and foot targets, in px relative to the fighter, the
// hand targets as [dx, dy] from the shoulder, the feet as [dx, dy] from
// the ground position. The guard band is the folded arm drawn across the
// chest in the accent colour.
function poseFor(f) {
  const H = f.def.height;
  const s = H / 150; // scale Kira's slimmer frame off Bruno's
  const st = f.state;
  const move = f.move ? f.move.key : null;
  const base = { lean: 0.10, guard: true, fist: null, frontFoot: [30, 0], backFoot: [-26, 0], handA: [16, 26], handB: [6, 30] };
  if (st === 'ko') return { ko: true };
  if (st === 'hurt') {
    return { lean: -0.25, guard: false, fist: null, frontFoot: [4, 0], backFoot: [-4, 0], handA: [-6, -6], handB: [10, 6] };
  }
  if (st === 'block') {
    return { lean: 0.05, guard: false, fist: null, frontFoot: [24, 0], backFoot: [-22, 0], handA: [22, 10], handB: [18, 26] };
  }
  if (st === 'win') {
    return { lean: 0.08, guard: true, fist: 'up', frontFoot: [28, 0], backFoot: [-24, 0], handA: [58, -12], handB: [6, 30] };
  }
  if (st === 'jump') {
    return { lean: 0.05, guard: false, fist: null, frontFoot: [16, -26], backFoot: [-12, -18], handA: [20, 12], handB: [-14, 10] };
  }
  if (st === 'walk') {
    const ph = Math.sin(f.stateT * 9);
    return { lean: 0.16, guard: true, fist: null, frontFoot: [26 + ph * 10, 0], backFoot: [-24 - ph * 10, 0], handA: [16, 26], handB: [6, 30] };
  }
  if (st === 'attack' && move) {
    if (move === 'jab') {
      return { lean: 0.34, guard: true, fist: 'jab', frontFoot: [34, 0], backFoot: [-30, 0], handA: [78, -6], handB: [6, 30] };
    }
    if (move === 'sweep') {
      return { lean: -0.08, guard: true, fist: null, frontFoot: [72, -4], backFoot: [-22, 0], handA: [16, 26], handB: [6, 30], sweepLeg: true };
    }
    if (move === 'heavy') {
      return { lean: 0.40, guard: true, fist: 'heavy', frontFoot: [36, 0], backFoot: [-32, 0], handA: [34, -52], handB: [6, 30] };
    }
    if (move === 'special') {
      return { lean: 0.22, guard: false, fist: 'special', frontFoot: [30, 0], backFoot: [-26, 0], handA: [56, -2], handB: [-10, 24] };
    }
  }
  return base;
}

// ---- one fighter ----------------------------------------------------------

export function drawFighter(ctx, f, combat, t) {
  const c = fighterColours(f);
  const d = f.def;
  const H = d.height;
  const dir = f.facing;
  const pose = poseFor(f);

  // Shadow: a soft dark ellipse on the floor under the fighter.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(f.x, f.y + 4, H * 0.30, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // The K.O.'d fighter lies flat: a low ellipse with a circled X.
  if (pose.ko) {
    const flash = f.flashT > 0;
    const body = flash ? c.main : d.main;
    const out = flash ? c.outline : d.outline;
    ctx.fillStyle = body;
    ctx.strokeStyle = out; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(f.x, f.y - 10, 52, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const cx = f.x - dir * 42, cy = f.y - 20;
    disc(ctx, cx, cy, 18, body, out, 4);
    ctx.strokeStyle = out; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 8); ctx.lineTo(cx + 8, cy + 8);
    ctx.moveTo(cx + 8, cy - 8); ctx.lineTo(cx - 8, cy + 8);
    ctx.stroke();
    return;
  }

  const j = joints(f, pose);
  const legW = H * 0.12, armW = H * 0.085, torsoW = H * 0.13;
  // Pose offsets are tuned for Bruno's frame; scale them to this
  // fighter's height so Kira's slimmer frame keeps the same proportions.
  const ps = H / 168;

  // Legs: from the hips to the feet. A sweep extends the front leg low
  // and forward instead of planting it.
  const hip = [j.hipX, j.hipY];
  const frontFoot = [f.x + dir * pose.frontFoot[0] * ps, f.y + pose.frontFoot[1] * ps];
  const backFoot = [f.x + dir * pose.backFoot[0] * ps, f.y + pose.backFoot[1] * ps];
  // The back leg is drawn in the dark shade, the front leg in the main
  // colour, so the stance reads in depth.
  limb(ctx, hip[0], hip[1], backFoot[0], backFoot[1], legW, c.dark, c.outline);
  limb(ctx, hip[0], hip[1], frontFoot[0], frontFoot[1], legW, c.main, c.outline);

  // Torso: hips to shoulders.
  limb(ctx, hip[0], hip[1], j.shoulderX, j.shoulderY, torsoW, c.main, c.outline);

  // The guard arm: a folded forearm across the chest, the signature band
  // of the standing poses. Bruno's band is his red accent; Kira's crossed
  // arms read in her main teal.
  if (pose.guard) {
    const gy = j.shoulderY + (j.hipY - j.shoulderY) * 0.45;
    const gx0 = j.shoulderX - dir * H * 0.18;
    const gx1 = j.shoulderX + dir * H * 0.19;
    const guardCol = d.main === '#f97316' ? c.accent : c.main;
    limb(ctx, gx0, gy - 4, gx1, gy + 2, H * 0.075, guardCol, c.outline);
  }

  // Arms: shoulder to hand. The striking arm reaches out for the active
  // move; the other arm guards the chest.
  const shoulder = [j.shoulderX, j.shoulderY];
  const handA = [shoulder[0] + dir * pose.handA[0] * ps, shoulder[1] + pose.handA[1] * ps];
  const handB = [shoulder[0] + dir * pose.handB[0] * ps, shoulder[1] + pose.handB[1] * ps];
  limb(ctx, shoulder[0], shoulder[1], handB[0], handB[1], armW, c.main, c.outline);
  limb(ctx, shoulder[0], shoulder[1], handA[0], handA[1], armW, c.main, c.outline);

  // Fist: a coloured disc on the striking hand. Bruno's strikes are red,
  // Kira's special is a cyan palm; the win pose raises a red fist.
  if (pose.fist === 'jab' || pose.fist === 'heavy' || pose.fist === 'up') {
    disc(ctx, handA[0], handA[1], H * 0.085, c.accent, c.outline, 3);
  } else if (pose.fist === 'special') {
    disc(ctx, handA[0], handA[1], H * 0.085, c.accent, c.outline, 3);
  } else if (pose.guard) {
    // A small fist where the folded arm meets the chest.
    disc(ctx, handA[0], handA[1], H * 0.07, c.accent, c.outline, 3);
  }

  // Head: a skin disc with a dark rim, an eye toward the facing side,
  // and the fighter's mark — Bruno's red crest, Kira's cyan headband.
  disc(ctx, j.headX, j.headY, j.headR, c.skin, c.outline, 3);
  disc(ctx, j.headX + dir * j.headR * 0.35, j.headY - j.headR * 0.05, 2.5, c.outline, null);
  if (d.main === '#f97316') {
    // Bruno's crest: a red triangle on top of the head.
    ctx.fillStyle = c.accent;
    ctx.strokeStyle = c.outline; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(j.headX - j.headR * 0.55, j.headY - j.headR * 0.75);
    ctx.lineTo(j.headX + j.headR * 0.55, j.headY - j.headR * 0.75);
    ctx.lineTo(j.headX, j.headY - j.headR * 1.55);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    // Kira's headband: a cyan band across the head with a tail at the back.
    ctx.strokeStyle = c.accent; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(j.headX - dir * (j.headR + 5), j.headY - j.headR * 0.25);
    ctx.lineTo(j.headX + dir * (j.headR + 5), j.headY - j.headR * 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(j.headX - dir * (j.headR + 5), j.headY - j.headR * 0.25);
    ctx.lineTo(j.headX - dir * (j.headR + 14), j.headY - j.headR * 0.05);
    ctx.stroke();
  }

  // Block shield: a tall translucent leaf in front of the blocker.
  if (f.state === 'block') {
    const sx = f.x + dir * H * 0.22;
    const topY = j.headY - j.headR * 0.4;
    const botY = f.y + 4;
    const midY = (topY + botY) / 2;
    const wTop = 6, wMid = 26, wBot = 4;
    ctx.beginPath();
    ctx.moveTo(sx, topY);
    ctx.quadraticCurveTo(sx + dir * wMid, midY - 30, sx + dir * wMid * 0.9, midY);
    ctx.quadraticCurveTo(sx + dir * wMid * 0.8, midY + 40, sx + dir * wBot, botY);
    ctx.quadraticCurveTo(sx - dir * wMid * 0.5, midY + 30, sx - dir * wTop, midY - 10);
    ctx.quadraticCurveTo(sx - dir * wTop, topY + 20, sx, topY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(125,211,252,0.20)'; ctx.fill();
    ctx.strokeStyle = PALETTE.block; ctx.lineWidth = 3; ctx.stroke();
  }
}

// ---- projectiles, arc, sparks ----------------------------------------------

function drawOrb(ctx, o) {
  const col = o.owner.def.accent;
  // Glow, body, white core.
  const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 2.4);
  g.addColorStop(0, col);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  disc(ctx, o.x, o.y, o.r, col, null);
  disc(ctx, o.x, o.y, o.r * 0.45, '#ffffff', null);
}

// The reach arc: a dashed yellow circle segment around the attacker's
// chest, spanning about +-26 degrees around the facing direction.
function drawArc(ctx, f) {
  const cx = f.x, cy = f.y - f.def.height * 0.62;
  const r = 250;
  const mid = f.facing > 0 ? 0 : Math.PI;
  const half = 0.46; // radians, ~26 degrees
  ctx.strokeStyle = 'rgba(255,210,62,0.85)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, r, mid - half, mid + half);
  ctx.stroke();
  ctx.setLineDash([]);
}

// A spark is a four-pointed star with a bright core and a few radiating
// dashes. It shrinks and fades over its short life.
function drawSpark(ctx, s) {
  const lifeFrac = Math.max(0, 1 - s.t / s.life);
  const size = 13 * (0.6 + 0.4 * lifeFrac);
  const col = s.kind === 'parry' ? PALETTE.parry : s.kind === 'block' ? PALETTE.block : PALETTE.spark;
  ctx.globalAlpha = Math.min(1, lifeFrac * 1.6);
  ctx.fillStyle = col;
  ctx.beginPath();
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    const tipX = s.x + Math.cos(a) * size * 1.6;
    const tipY = s.y + Math.sin(a) * size * 1.6;
    const side = 0.32;
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tipX + Math.cos(a + Math.PI / 2) * size * side, tipY + Math.sin(a + Math.PI / 2) * size * side);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX + Math.cos(a - Math.PI / 2) * size * side, tipY + Math.sin(a - Math.PI / 2) * size * side);
    ctx.closePath();
  }
  ctx.fill();
  disc(ctx, s.x, s.y, size * 0.35, '#ffffff', null);
  // Radiating dashes.
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const d0 = size * 1.9, d1 = size * 2.6;
    ctx.beginPath();
    ctx.moveTo(s.x + Math.cos(a) * d0, s.y + Math.sin(a) * d0);
    ctx.lineTo(s.x + Math.cos(a) * d1, s.y + Math.sin(a) * d1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawNumber(ctx, n) {
  const lifeFrac = Math.max(0, 1 - n.t / n.life);
  ctx.globalAlpha = Math.min(1, lifeFrac * 2);
  ctx.font = `800 28px ${FONT_BODY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(10,6,20,0.9)';
  ctx.strokeText(n.text, n.x, n.y);
  ctx.fillStyle = n.color;
  ctx.fillText(n.text, n.x, n.y);
  ctx.globalAlpha = 1;
}

// ---- HUD --------------------------------------------------------------------

function bar(ctx, x, y, w, h, frac, colour, alignRight) {
  ctx.fillStyle = PALETTE.barBack;
  ctx.strokeStyle = PALETTE.barBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, 3); else ctx.rect(x, y, w, h);
  ctx.fill(); ctx.stroke();
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  ctx.fillStyle = colour;
  ctx.beginPath();
  const fx = alignRight ? x + w - 2 - fw : x + 2;
  if (ctx.roundRect) ctx.roundRect(fx, y + 2, fw, h - 4, 2); else ctx.rect(fx, y + 2, fw, h - 4);
  ctx.fill();
}

export function drawHud(ctx, w) {
  const m = w.match;
  const W = FIELD.width;
  // Health bars.
  bar(ctx, 28, 28, 500, 26, w.a.hp / 100, '#f97316', false);
  bar(ctx, W - 528, 28, 500, 26, w.b.hp / 100, '#14b8a6', true);
  // Names and subtitles.
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'left';
  ctx.fillText('BRUNO', 28, 84);
  ctx.textAlign = 'right';
  ctx.fillText('KIRA', W - 32, 84);
  ctx.font = `600 15px ${FONT_BODY}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'left';
  ctx.fillText('Ember Brawler', 28, 104);
  ctx.textAlign = 'right';
  ctx.fillText('Teal Swift', W - 32, 104);
  // Round pips: gold when the round is won.
  for (let i = 0; i < 2; i += 1) {
    disc(ctx, 42 + i * 26, 116, 8, w.a.wins > i ? PALETTE.timer : '#42404f', null);
    disc(ctx, W - 42 - i * 26, 116, 8, w.b.wins > i ? PALETTE.timer : '#42404f', null);
  }
  // Timer: a ringed circle with the remaining seconds.
  const tc = { x: W / 2, y: 46 };
  disc(ctx, tc.x, tc.y, 35, PALETTE.barBack, null);
  ctx.beginPath(); ctx.arc(tc.x, tc.y, 33, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.timer; ctx.lineWidth = 4; ctx.stroke();
  ctx.font = `800 26px ${FONT}`;
  ctx.fillStyle = PALETTE.timer;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.max(0, Math.ceil(m.timeLeft))), tc.x, tc.y + 4);
  // Round line.
  ctx.font = `700 14px ${FONT_BODY}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`ROUND ${m.round} \u2022 FIRST TO ${2}`, tc.x, 100);
  // Control hints.
  ctx.font = `700 14px ${FONT_BODY}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText('P1  A/D move \u00b7 W jump \u00b7 S block \u00b7 F jab \u00b7 G sweep \u00b7 H heavy \u00b7 T blast', 28, 708);
  ctx.textAlign = 'right';
  ctx.fillText('P2  \u2190/\u2192 move \u00b7 \u2191 jump \u00b7 \u2193 block \u00b7 K jab \u00b7 L sweep \u00b7 O heavy \u00b7 P wave', W - 28, 708);
}

// The round banner: a dark band with the big banner text, the sub line,
// and the score once a round has ended.
function drawBanner(ctx, w) {
  const m = w.match;
  if (m.phase === PHASE.FIGHT) return;
  ctx.fillStyle = 'rgba(12,8,24,0.6)';
  ctx.fillRect(0, 200, FIELD.width, 200);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `900 110px ${FONT}`;
  ctx.fillStyle = m.phase === PHASE.MATCH_END ? PALETTE.timer : PALETTE.ko;
  ctx.fillText(m.banner, FIELD.width / 2, 318);
  ctx.font = `800 28px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(m.bannerSub, FIELD.width / 2, 355);
  if (m.phase === PHASE.ROUND_END || m.phase === PHASE.MATCH_END) {
    ctx.font = `800 27px ${FONT}`;
    ctx.fillText(`SCORE ${w.a.wins} \u2013 ${w.b.wins}`, FIELD.width / 2, 401);
  }
}

// ---- main render ------------------------------------------------------------

export function render(ctx, w) {
  const combat = w.combat;
  // The stage is drawn unshaken: its skyline drifts with world time, and
  // a random shake offset would misalign it against every re-shoot.
  drawStage(ctx, w.time, FIELD.width, FIELD.height);
  // Screen shake: a small random offset while the shake is up. It moves
  // the fighters and the effects only, never the stage, the HUD, or the
  // banner.
  const sh = combat.shake;
  const ox = sh > 0 ? (Math.random() * 2 - 1) * sh : 0;
  const oy = sh > 0 ? (Math.random() * 2 - 1) * sh : 0;
  ctx.save();
  ctx.translate(ox, oy);
  for (const o of combat.projectiles) {
    if (!o.spent) drawOrb(ctx, o);
  }
  drawFighter(ctx, w.a, combat, w.time);
  drawFighter(ctx, w.b, combat, w.time);
  // Reach arc while either fighter is mid-special: the arc sweeps from
  // the caster to the live orb. Melee attacks (jab/sweep/heavy) have no
  // arc — the cover frame (Bruno mid-jab) shows none.
  if (w.a.state === 'attack' && w.a.move && w.a.move.key === 'special') drawArc(ctx, w.a);
  if (w.b.state === 'attack' && w.b.move && w.b.move.key === 'special') drawArc(ctx, w.b);
  for (const s of combat.sparks) drawSpark(ctx, s);
  for (const n of combat.numbers) drawNumber(ctx, n);
  ctx.restore();
  drawHud(ctx, w);
  drawBanner(ctx, w);
}
