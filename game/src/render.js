// render.js — all drawing: HUD, fighters (flat-vector, thick outline),
// hit sparks, damage numbers, projectiles, banners, title and end screens.
// Art is code only: no external images, fonts or assets.
import { FIELD, PALETTE, FONT, FONT_BODY } from './config.js';
import { PHASE } from './rounds.js';
import { drawStage } from './stage.js';

function bar(ctx, x, y, w, h, frac, color, flip) {
  ctx.fillStyle = PALETTE.barBack;
  ctx.fillRect(x, y, w, h);
  const fw = Math.max(0, Math.min(1, frac)) * w;
  ctx.fillStyle = color;
  if (flip) ctx.fillRect(x + w - fw, y, fw, h);
  else ctx.fillRect(x, y, fw, h);
  ctx.strokeStyle = PALETTE.barBorder;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
}

function drawHud(ctx, a, b, m) {
  const W = FIELD.width;
  // Health bars.
  bar(ctx, 28, 26, 500, 30, a.hp / a.def.hp, a.def.main, false);
  bar(ctx, W - 528, 26, 500, 30, b.hp / b.def.hp, b.def.main, true);
  // Names + titles.
  ctx.fillStyle = PALETTE.text;
  ctx.font = '900 26px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText(a.def.name, 30, 84);
  ctx.textAlign = 'right';
  ctx.fillText(b.def.name, W - 30, 84);
  ctx.font = '600 15px ' + FONT_BODY;
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'left';
  ctx.fillText(a.def.title, 30, 104);
  ctx.textAlign = 'right';
  ctx.fillText(b.def.title, W - 30, 104);
  // Round-win pips under each bar.
  for (let i = 0; i < 2; i += 1) {
    ctx.fillStyle = i < a.wins ? '#ffd23e' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(44 + i * 26, 118, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i < b.wins ? '#ffd23e' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(W - 44 - i * 26, 118, 8, 0, Math.PI * 2); ctx.fill();
  }
  // Timer in the middle.
  ctx.fillStyle = '#241d33';
  ctx.beginPath(); ctx.arc(W / 2, 46, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = PALETTE.timer;
  ctx.font = '900 30px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.ceil(Math.max(0, m.timeLeft))), W / 2, 57);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '700 13px ' + FONT_BODY;
  ctx.fillText('ROUND ' + m.round + '  •  FIRST TO 2', W / 2, 100);
  // Controls hints: P1 left-aligned, P2 right-aligned — never overlapping.
  ctx.font = '700 14px ' + FONT_BODY;
  ctx.fillStyle = 'rgba(245,241,232,0.9)';
  ctx.textAlign = 'left';
  ctx.fillText('P1  A/D move · W jump · S block · F jab · G sweep · H heavy · T blast', 28, FIELD.height - 14);
  ctx.textAlign = 'right';
  ctx.fillText('P2  ←/→ move · ↑ jump · ↓ block · K jab · L sweep · O heavy · P wave', W - 28, FIELD.height - 14);
}

// --- fighter drawing ------------------------------------------------------
// A pose is a set of limb angles derived from state + time; the body is
// drawn from thick round-capped strokes (limbs) and filled shapes (torso,
// head), all with a dark outline so silhouettes stay bold.
function limb(ctx, x1, y1, x2, y2, w, color, outline) {
  ctx.strokeStyle = outline;
  ctx.lineWidth = w + 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

// Hit flash lightens the fighter toward white instead of painting it
// solid white, so the hit reads AND the fighter's own colour stays
// readable in the frozen screenshot frame.
function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * amt);
  const g = Math.round(((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * amt);
  const b = Math.round((n & 255) + (255 - (n & 255)) * amt);
  return `rgb(${r},${g},${b})`;
}

export function drawFighter(ctx, f, t) {
  const d = f.def;
  const dir = f.facing;
  const H = d.height;
  const flash = f.flashT > 0;
  const main = flash ? lighten(d.main, 0.55) : d.main;
  const dark = flash ? lighten(d.dark, 0.55) : d.dark;
  const accent = flash ? lighten(d.accent, 0.55) : d.accent;
  const bob = f.state === 'idle' ? Math.sin(t * 3 + (dir > 0 ? 0 : 2)) * 3 : 0;
  const feetY = f.y - bob * 0.2;
  const hipY = feetY - H * 0.52;
  const shoulderY = feetY - H * 0.82;
  const headY = feetY - H * 0.94;
  const cx = f.x;

  ctx.save();
  if (f.state === 'ko') {
    // Fallen: body flat on the floor, head to the side, X eyes.
    ctx.translate(cx, FIELD.groundY - 14);
    ctx.rotate(dir * 0.04);
    ctx.fillStyle = dark;
    ctx.strokeStyle = d.outline; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, d.width * 0.95, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = main;
    ctx.beginPath(); ctx.ellipse(0, -4, d.width * 0.9, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(d.width * 0.95, -6, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#1c0f08'; ctx.lineWidth = 3;
    const hx = d.width * 0.95;
    ctx.beginPath();
    ctx.moveTo(hx - 6, -12); ctx.lineTo(hx + 6, 0);
    ctx.moveTo(hx + 6, -12); ctx.lineTo(hx - 6, 0);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, FIELD.groundY + 8, d.width * 0.62, 8, 0, 0, Math.PI * 2); ctx.fill();

  // Pose: arm/leg extension depends on the active move.
  let frontArm = 0.35; let frontArmLen = d.width * 0.42;
  let backArm = -0.5;
  let frontLeg = 0.25; let backLeg = -0.3;
  let lean = dir * 0.06;
  if (f.state === 'walk') {
    const sw = Math.sin(t * 10) * 0.45;
    frontLeg = sw; backLeg = -sw; frontArm = -sw * 0.6; backArm = sw * 0.6;
  }
  if (f.state === 'attack' && f.move) {
    const prog = Math.min(1, f.moveT / (f.move.startup + 0.02));
    if (f.move.kind === 'punch') { frontArm = 1.35 * prog; frontArmLen = d.width * 0.42 + f.move.reach * 0.55 * prog; lean = dir * 0.16 * prog; }
    if (f.move.kind === 'kick') { frontLeg = 1.15 * prog; frontArm = -0.4; lean = dir * 0.14 * prog; }
    if (f.move.kind === 'slam') { frontArm = -1.2 + 2.6 * prog; frontArmLen = d.width * 0.5 + f.move.reach * 0.4 * prog; lean = dir * 0.2 * prog; }
    if (f.move.kind === 'projectile') { frontArm = 1.0 * prog; frontArmLen = d.width * 0.5; lean = dir * 0.12 * prog; }
  }
  if (f.state === 'hurt') { lean = -dir * 0.18; frontArm = -0.8; }
  if (f.state === 'win') { frontArm = -2.4; backArm = -2.4; lean = 0; }
  if (f.state === 'jump') { frontLeg = 0.7; backLeg = -0.6; }

  const s = Math.sin, c = Math.cos;
  // Back leg, back arm (darker). Limbs are thick on purpose: bold flat-vector
  // bodies, not stick figures.
  limb(ctx, cx, hipY, cx - dir * d.width * 0.22 + s(backLeg) * 26, feetY - 4, 20, dark, d.outline);
  limb(ctx, cx, shoulderY, cx - dir * 22 + c(backArm) * -18, shoulderY + 34, 18, dark, d.outline);
  // Torso: broad for Bruno, slim for Kira.
  ctx.save();
  ctx.translate(cx, (hipY + shoulderY) / 2);
  ctx.rotate(lean);
  ctx.fillStyle = main;
  ctx.strokeStyle = d.outline; ctx.lineWidth = 5;
  const tw = d.width * 0.86, th = (shoulderY - hipY) + 26;
  ctx.beginPath();
  ctx.roundRect(-tw / 2, -th / 2, tw, th, 12);
  ctx.fill(); ctx.stroke();
  // Chest accent stripe.
  ctx.fillStyle = accent;
  ctx.fillRect(-tw / 2 + 4, -th / 2 + th * 0.42, tw - 8, 7);
  ctx.restore();
  // Front leg.
  const kickExt = f.move && f.move.kind !== 'punch' && f.state === 'attack' ? 46 : 26;
  limb(ctx, cx, hipY, cx + dir * d.width * 0.24 + s(frontLeg) * kickExt, feetY - 4, 22, main, d.outline);
  // Front arm (extended on attacks).
  const ax = cx + dir * (d.width * 0.3 + frontArmLen * Math.abs(s(frontArm)) * 0.9);
  const ay = shoulderY + 10 + c(frontArm) * 14;
  limb(ctx, cx + dir * 8, shoulderY + 6, ax, ay, f.def.id === 'bruno' ? 24 : 19, main, d.outline);
  // Fist.
  ctx.fillStyle = accent;
  ctx.strokeStyle = d.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(ax, ay, f.def.id === 'bruno' ? 17 : 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Head + crest/headband.
  ctx.fillStyle = d.skin;
  ctx.strokeStyle = d.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx + dir * 4, headY, 21, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (f.def.id === 'bruno') {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(cx - 12, headY - 12); ctx.lineTo(cx + 2, headY - 30); ctx.lineTo(cx + 16, headY - 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(cx - 17, headY - 12, 36, 6);
    ctx.beginPath(); ctx.moveTo(cx + dir * 16, headY - 9); ctx.lineTo(cx + dir * 30, headY - 2); ctx.lineTo(cx + dir * 16, headY - 2); ctx.closePath(); ctx.fill();
  }
  // Eyes.
  ctx.fillStyle = '#14100a';
  ctx.beginPath(); ctx.arc(cx + dir * 10, headY - 2, 2.6, 0, Math.PI * 2); ctx.fill();
  // Block shield: bright translucent guard in front.
  if (f.blocking && f.state !== 'ko') {
    const bx = cx + dir * (d.width * 0.62);
    ctx.fillStyle = 'rgba(125,211,252,0.28)';
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx, shoulderY - 26);
    ctx.lineTo(bx + dir * 26, shoulderY + 6);
    ctx.lineTo(bx, feetY - 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawSpark(ctx, s) {
  const p = 1 - s.t / s.life;
  const r = 10 + (1 - p) * 34;
  const cx = s.x, cy = s.y;
  const color = s.kind === 'block' ? '#7dd3fc' : s.kind === 'parry' ? '#f0abfc' : PALETTE.spark;
  ctx.save();
  ctx.globalAlpha = Math.max(0, p);
  ctx.translate(cx, cy);
  ctx.rotate(s.t * 6);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#fff7cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.38;
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, 0, Math.max(2, r * 0.22), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBanner(ctx, text, sub, color, big) {
  const W = FIELD.width;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,6,18,0.55)';
  ctx.fillRect(0, 218, W, 150);
  ctx.font = '900 ' + (big ? 110 : 84) + 'px ' + FONT;
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#140b1e';
  ctx.strokeText(text, W / 2, 318);
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, 318);
  if (sub) {
    ctx.font = '800 28px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(sub, W / 2, 356);
  }
  ctx.restore();
}

export function render(ctx, world, t) {
  const { a, b, match, combat } = world;
  ctx.save();
  if (combat.shake > 0) {
    ctx.translate((Math.random() - 0.5) * combat.shake, (Math.random() - 0.5) * combat.shake);
  }
  drawStage(ctx, t, FIELD.width, FIELD.height);
  // Reach arc: faint dashed line from attacker to max reach while attacking.
  // For a projectile, the arc reaches the live orb itself.
  for (const f of [a, b]) {
    if (f.state === 'attack' && f.move) {
      let radius = f.move.reach + f.def.width / 2;
      if (f.move.kind === 'projectile') {
        const orb = combat.projectiles.find((p) => p.owner === f);
        radius = orb ? Math.abs(orb.x - f.x) + 30 : 160;
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(255,228,92,0.85)';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(f.x, f.y - f.def.height * 0.6, radius, f.facing > 0 ? -0.5 : Math.PI - 0.5, f.facing > 0 ? 0.5 : Math.PI + 0.5);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Projectiles (a spent orb fades at its impact point).
  for (const p of combat.projectiles) {
    const col = p.owner.def.id === 'bruno' ? '#fb923c' : '#22d3ee';
    ctx.save();
    if (p.spent) ctx.globalAlpha = Math.max(0.15, p.life / 0.25);
    ctx.shadowColor = col; ctx.shadowBlur = 24;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  drawFighter(ctx, a, t);
  drawFighter(ctx, b, t);
  for (const s of combat.sparks) drawSpark(ctx, s);
  // Damage numbers.
  ctx.textAlign = 'center';
  for (const n of combat.numbers) {
    const p = 1 - n.t / n.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p);
    ctx.font = '900 26px ' + FONT;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#140b1e';
    ctx.strokeText(n.text, n.x, n.y);
    ctx.fillStyle = n.color;
    ctx.fillText(n.text, n.x, n.y);
    ctx.restore();
  }
  drawHud(ctx, a, b, match);
  // Banners by phase.
  if (match.phase === PHASE.INTRO) {
    drawBanner(ctx, match.banner, match.bannerSub, '#ffd23e', false);
  } else if (match.phase === PHASE.ROUND_END) {
    const col = match.winner === null ? '#e5e5e5' : '#ff3b30';
    drawBanner(ctx, match.banner, match.bannerSub, col, true);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 26px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('SCORE  ' + a.wins + ' – ' + b.wins, FIELD.width / 2, 402);
  } else if (match.phase === PHASE.MATCH_END) {
    drawBanner(ctx, 'WINNER', match.bannerSub, '#ffd23e', true);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 24px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('PRESS R FOR A REMATCH', FIELD.width / 2, 402);
  } else if (match.phase === PHASE.TITLE) {
    ctx.fillStyle = 'rgba(10,6,18,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = '900 92px ' + FONT;
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#140b1e';
    ctx.strokeText('EMBER CLASH', FIELD.width / 2, 210);
    const g = ctx.createLinearGradient(240, 0, 1040, 0);
    g.addColorStop(0, '#f97316'); g.addColorStop(1, '#14b8a6');
    ctx.fillStyle = g;
    ctx.fillText('EMBER CLASH', FIELD.width / 2, 210);
    ctx.font = '800 26px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('A TWO-PLAYER FIGHTING GAME  •  BEST OF 3  •  60-SECOND ROUNDS', FIELD.width / 2, 258);
    ctx.font = '700 22px ' + FONT_BODY;
    ctx.fillStyle = '#f97316';
    ctx.fillText('BRUNO — Ember Brawler', FIELD.width / 2 - 260, 330);
    ctx.fillStyle = '#14b8a6';
    ctx.fillText('KIRA — Teal Swift', FIELD.width / 2 + 260, 330);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 20px ' + FONT_BODY;
    ctx.fillText('P1   A/D move · W jump · S block · F jab · G sweep · H heavy · T ember blast', FIELD.width / 2, 420);
    ctx.fillText('P2   ←/→ move · ↑ jump · ↓ block · K jab · L sweep · O heavy · P cyan wave', FIELD.width / 2, 452);
    ctx.font = '900 26px ' + FONT;
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('PRESS ENTER TO FIGHT', FIELD.width / 2, 520);
  }
  ctx.restore();
}
