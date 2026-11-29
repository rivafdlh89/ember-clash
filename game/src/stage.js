// stage.js — the arena: a dim, dark hall that never fights the sprites.
// Flat-vector background: gradient sky, distant skyline, dim crowd dots,
// two soft spotlights, a floor with perspective lines and a centre mark.
// A slow parallax drift (cosmetic only) keeps it alive without distraction.
import { FIELD, PALETTE } from './config.js';

export function drawStage(ctx, t, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
  g.addColorStop(0, PALETTE.backdropTop);
  g.addColorStop(1, PALETTE.backdropBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, FIELD.groundY + 2);

  // Distant skyline silhouettes (dark, low contrast).
  ctx.fillStyle = '#1e1630';
  const drift = Math.sin(t * 0.05) * 8;
  for (let i = 0; i < 14; i += 1) {
    const bx = ((i * 173 + drift) % (w + 120)) - 60;
    const bh = 90 + ((i * 53) % 130);
    ctx.fillRect(bx, FIELD.groundY - 150 - bh + 60, 96, bh);
    ctx.fillRect(bx + 30, FIELD.groundY - 150 - bh + 30, 30, 30);
  }
  // Arena wall band.
  ctx.fillStyle = '#2a2040';
  ctx.fillRect(0, FIELD.groundY - 96, w, 96);
  ctx.fillStyle = '#3a2d5c';
  ctx.fillRect(0, FIELD.groundY - 96, w, 4);

  // Dim crowd: rows of small dots, barely visible.
  ctx.fillStyle = PALETTE.crowd;
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 64; i += 1) {
      const cx = (i * 20 + row * 11) % w;
      const cy = FIELD.groundY - 78 + row * 22;
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft spotlights over the two fighter lanes.
  for (const cx of [w * 0.32, w * 0.68]) {
    const sg = ctx.createLinearGradient(cx - 150, 0, cx + 150, 0);
    sg.addColorStop(0, 'rgba(255,214,130,0)');
    sg.addColorStop(0.5, PALETTE.spotlight);
    sg.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(cx - 170, 0); ctx.lineTo(cx + 170, 0);
    ctx.lineTo(cx + 260, FIELD.groundY); ctx.lineTo(cx - 260, FIELD.groundY);
    ctx.closePath(); ctx.fill();
  }

  // Floor.
  const fg = ctx.createLinearGradient(0, FIELD.groundY, 0, h);
  fg.addColorStop(0, PALETTE.floorTop);
  fg.addColorStop(1, PALETTE.floorBottom);
  ctx.fillStyle = fg;
  ctx.fillRect(0, FIELD.groundY, w, h - FIELD.groundY);
  ctx.strokeStyle = PALETTE.floorLine;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, FIELD.groundY); ctx.lineTo(w, FIELD.groundY); ctx.stroke();
  // Perspective floor lines + centre mark.
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(74,58,104,0.7)';
  for (const fx of [w * 0.18, w * 0.36, w * 0.64, w * 0.82]) {
    ctx.beginPath(); ctx.moveTo(fx, FIELD.groundY); ctx.lineTo(fx + (fx - w / 2) * 0.35, h); ctx.stroke();
  }
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(w / 2 - 34, FIELD.groundY + 26, 68, 6);
  ctx.fillStyle = 'rgba(255,210,62,0.5)';
  ctx.fillRect(w / 2 - 18, FIELD.groundY + 44, 36, 4);
}
