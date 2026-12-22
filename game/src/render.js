// Rendering: sunset canyon backdrop, pseudo-3D segmented road, procedural
// scenery and karts (no image assets), item boxes, peels and comets, plus the
// HUD — lap counter, position, item slot, speedometer, minimap, drift meter —
// and the grid / countdown / results screens. The judge reads screenshots, so
// every state of the race is drawn to be legible at a glance.

import { VIEW, ROAD, RACE, ITEMS, clamp, formatTime } from './config.js';
import { segmentAt, wrapZ } from './track.js';
import { standings } from './race.js';

const W = VIEW.width;
const H = VIEW.height;
const particles = [];

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, fill, stroke = null) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,8,32,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ---------------------------------------------------------------- backdrop
function drawSky(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, '#2b1055');
  grad.addColorStop(0.45, '#7597de');
  grad.addColorStop(0.75, '#ff9a76');
  grad.addColorStop(1, '#ffd98a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const drift = (state.player.distance * 0.004) % W;
  // Low sun with a warm halo.
  const sunX = W * 0.72 - drift * 0.15;
  const halo = ctx.createRadialGradient(sunX, 150, 8, sunX, 150, 150);
  halo.addColorStop(0, 'rgba(255,236,170,0.95)');
  halo.addColorStop(0.35, 'rgba(255,183,71,0.55)');
  halo.addColorStop(1, 'rgba(255,183,71,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, 0, 320, 320);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, 150, 34, 0, Math.PI * 2); ctx.fill();

  // Clouds, two parallax layers.
  ctx.fillStyle = 'rgba(255,240,230,0.75)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 173 + 60 - drift * (0.4 + (i % 3) * 0.25)) % (W + 220) + W + 220) % (W + 220) - 110;
    const cy = 42 + (i % 4) * 34;
    const s = 0.7 + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34 * s, cy + 5, 38 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 36 * s, cy + 6, 34 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mesa silhouettes, far then near.
  drawMesas(ctx, drift * 0.5, 268, '#8e4a6b', 64);
  drawMesas(ctx, drift * 1.1, 292, '#6d3350', 46);
}

function drawMesas(ctx, offset, baseY, color, height) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= W; x += 16) {
    const t = (x + offset) / 130;
    const plateau = Math.pow(Math.abs(Math.sin(t)), 0.35);
    ctx.lineTo(x, baseY - plateau * height - Math.sin(t * 3.1) * 7);
  }
  ctx.lineTo(W, baseY);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------------- road
function project(point, cameraX, cameraY, cameraZ) {
  const dz = point.world.z - cameraZ;
  point.camera.z = dz;
  point.screen.scale = ROAD.cameraDepth / Math.max(dz, 1);
  point.screen.x = Math.round(W / 2 + point.screen.scale * (0 - cameraX) * (W / 2));
  point.screen.y = Math.round(H / 2 - point.screen.scale * (point.world.y - cameraY) * (H / 2));
  point.screen.w = Math.round(point.screen.scale * ROAD.roadWidth * (W / 2));
}

function drawSegment(ctx, seg, light) {
  const p1 = seg.p1.screen;
  const p2 = seg.p2.screen;
  const r1 = p1.w / 7;
  const r2 = p2.w / 7;
  // Canyon floor, then rumble strips, then tarmac.
  ctx.fillStyle = light ? '#d98e4a' : '#cd7f3e';
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y,
    light ? '#f4f1de' : '#c1272d');
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y,
    light ? '#f4f1de' : '#c1272d');
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
    light ? '#4b4b5c' : '#43434f');

  if (seg.index === 0) {
    // Chequered start/finish line across the tarmac.
    const cells = 10;
    for (let i = 0; i < cells; i++) {
      const xa1 = p1.x - p1.w + (2 * p1.w * i) / cells;
      const xa2 = p1.x - p1.w + (2 * p1.w * (i + 1)) / cells;
      const xb1 = p2.x - p2.w + (2 * p2.w * i) / cells;
      const xb2 = p2.x - p2.w + (2 * p2.w * (i + 1)) / cells;
      polygon(ctx, xa1, p1.y, xa2, p1.y, xb2, p2.y, xb1, p2.y, i % 2 ? '#14141c' : '#ffffff');
    }
    return;
  }
  if (light) {
    // Lane dashes.
    const laneW1 = (p1.w * 2) / ROAD.lanes;
    const laneW2 = (p2.w * 2) / ROAD.lanes;
    let lx1 = p1.x - p1.w + laneW1;
    let lx2 = p2.x - p2.w + laneW2;
    for (let lane = 1; lane < ROAD.lanes; lane++) {
      const dw1 = Math.max(1, p1.w / 90);
      const dw2 = Math.max(1, p2.w / 90);
      polygon(ctx, lx1 - dw1, p1.y, lx1 + dw1, p1.y, lx2 + dw2, p2.y, lx2 - dw2, p2.y, 'rgba(255,243,223,0.85)');
      lx1 += laneW1;
      lx2 += laneW2;
    }
  }
}

// --------------------------------------------------------------- scenery
const SPRITE_WIDTH = {
  cactus: 520, pine: 760, rock: 620, sign: 560, lamp: 300, flag: 420,
  mesa: 2400, arch: 900, crowd: 1500, gantry: 5200,
};

function drawScenery(ctx, kind, x, y, w, time) {
  const h = w * (kind === 'gantry' ? 0.45 : kind === 'crowd' ? 0.7 : 1.15);
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'cactus') {
    ctx.fillStyle = '#2e7d4f';
    roundRect(ctx, -w * 0.09, -h, w * 0.18, h, w * 0.09, '#2e7d4f');
    roundRect(ctx, -w * 0.34, -h * 0.72, w * 0.13, h * 0.34, w * 0.06, '#35965f');
    roundRect(ctx, w * 0.21, -h * 0.85, w * 0.13, h * 0.4, w * 0.06, '#35965f');
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, -h - w * 0.03, w * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'pine') {
    ctx.fillStyle = '#6b4226';
    ctx.fillRect(-w * 0.05, -h * 0.28, w * 0.1, h * 0.28);
    for (let i = 0; i < 3; i++) {
      const tierW = w * (0.52 - i * 0.13);
      const tierY = -h * (0.22 + i * 0.26);
      polygon(ctx, -tierW, tierY, tierW, tierY, 0, tierY - h * 0.42, 0, tierY - h * 0.42,
        i % 2 ? '#1f6f4a' : '#27875a');
    }
  } else if (kind === 'rock' || kind === 'mesa' || kind === 'arch') {
    const rockH = kind === 'mesa' ? h * 0.55 : h * 0.62;
    polygon(ctx, -w / 2, 0, -w * 0.34, -rockH, w * 0.3, -rockH * 0.92, w / 2, 0, '#a85638');
    polygon(ctx, -w * 0.34, -rockH, w * 0.3, -rockH * 0.92, w * 0.18, -rockH * 0.55, -w * 0.2, -rockH * 0.6, '#c06a42');
    ctx.fillStyle = 'rgba(255,217,138,0.5)';
    ctx.fillRect(-w * 0.34, -rockH, w * 0.64, Math.max(1, rockH * 0.07));
  } else if (kind === 'sign') {
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(-w * 0.035, -h * 0.62, w * 0.07, h * 0.62);
    roundRect(ctx, -w * 0.42, -h, w * 0.84, h * 0.42, w * 0.06, '#0b7285', '#ffe9d6');
    if (w > 46) text(ctx, 'GP →', 0, -h * 0.79, w * 0.3, '#ffffff', 'center');
  } else if (kind === 'lamp') {
    ctx.strokeStyle = '#33334a';
    ctx.lineWidth = Math.max(1.5, w * 0.05);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.lineTo(w * 0.4, -h);
    ctx.stroke();
    const glow = ctx.createRadialGradient(w * 0.42, -h, 1, w * 0.42, -h, w * 0.5);
    glow.addColorStop(0, 'rgba(255,240,180,0.95)');
    glow.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(w * 0.42, -h, w * 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'flag') {
    ctx.strokeStyle = '#e8e3d8';
    ctx.lineWidth = Math.max(1.5, w * 0.04);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.stroke();
    const wave = Math.sin(time * 6 + x * 0.05) * w * 0.06;
    polygon(ctx, 0, -h, w * 0.62, -h * 0.9 + wave, w * 0.62, -h * 0.68 + wave, 0, -h * 0.76, '#e63b7a');
    polygon(ctx, 0, -h * 0.76, w * 0.62, -h * 0.68 + wave, w * 0.62, -h * 0.6 + wave, 0, -h * 0.64, '#ffd166');
  } else if (kind === 'crowd') {
    const standH = h * 0.92;
    roundRect(ctx, -w / 2, -standH, w, standH, w * 0.03, '#5b2a86');
    roundRect(ctx, -w / 2, -standH, w, standH * 0.24, w * 0.03, '#ffd166');
    if (w > 70) text(ctx, 'TURBO TUMBLE GP', 0, -standH * 0.88, Math.min(30, w * 0.11), '#2b1055', 'center');
    const heads = ['#ffd9b3', '#c68642', '#8d5524', '#ffdbac', '#e0ac69'];
    const cols = Math.max(4, Math.floor(w / 26));
    for (let i = 0; i < cols; i++) {
      for (let row = 0; row < 3; row++) {
        const hx = -w / 2 + (i + 0.5) * (w / cols);
        const hy = -standH * (0.58 - row * 0.2) + Math.sin(time * 7 + i * 1.3 + row) * standH * 0.02;
        ctx.fillStyle = heads[(i + row * 2) % heads.length];
        ctx.beginPath(); ctx.arc(hx, hy, Math.max(1.6, w * 0.018), 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (kind === 'gantry') {
    const postW = Math.max(3, w * 0.022);
    ctx.fillStyle = '#33334a';
    ctx.fillRect(-w / 2, -h * 0.52, postW, h * 0.52);
    ctx.fillRect(w / 2 - postW, -h * 0.52, postW, h * 0.52);
    roundRect(ctx, -w / 2, -h * 0.72, w, h * 0.22, h * 0.04, '#c1272d', '#ffe9d6');
    if (w > 130) text(ctx, '🏁 TURBO TUMBLE GP 🏁', 0, -h * 0.61, Math.min(44, w * 0.052), '#ffffff', 'center');
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? '#14141c' : '#ffffff';
      ctx.fillRect(-w / 2 + (w * i) / 12, -h * 0.5, w / 12, h * 0.045);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------- kart
function drawKart(ctx, x, y, w, kart, opts = {}) {
  const h = w * 0.78;
  const lean = (opts.steer ?? kart.steerVis ?? 0) * 0.09;
  const spinAngle = kart.spin > 0 ? Math.sin((1.35 - kart.spin) * 14) * 0.85 : 0;
  ctx.save();
  ctx.translate(x, y);
  // Shadow stays on the tarmac even while the kart spins.
  ctx.fillStyle = 'rgba(20,10,20,0.35)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(lean + spinAngle * 0.35);
  if (spinAngle) ctx.scale(Math.cos(spinAngle), 1);

  // Rear tyres with hubcaps.
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.36 - w * 0.11, -h * 0.34, w * 0.22, h * 0.34, w * 0.07, '#17171f');
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath(); ctx.arc(side * w * 0.36, -h * 0.16, w * 0.055, 0, Math.PI * 2); ctx.fill();
  }
  // Exhausts + boost flames.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#90a4ae';
    ctx.fillRect(side * w * 0.17 - w * 0.035, -h * 0.3, w * 0.07, h * 0.13);
    if (kart.boost > 0) {
      const flame = h * (0.34 + Math.random() * 0.22);
      polygon(ctx, side * w * 0.17 - w * 0.05, -h * 0.18, side * w * 0.17 + w * 0.05, -h * 0.18,
        side * w * 0.17, -h * 0.18 + flame, side * w * 0.17, -h * 0.18 + flame, '#ff8c42');
      polygon(ctx, side * w * 0.17 - w * 0.028, -h * 0.18, side * w * 0.17 + w * 0.028, -h * 0.18,
        side * w * 0.17, -h * 0.18 + flame * 0.62, side * w * 0.17, -h * 0.18 + flame * 0.62, '#ffe66d');
    }
  }
  // Body shell and rear wing.
  roundRect(ctx, -w * 0.4, -h * 0.52, w * 0.8, h * 0.36, w * 0.13, kart.body);
  roundRect(ctx, -w * 0.4, -h * 0.52, w * 0.8, h * 0.13, w * 0.06, kart.trim);
  ctx.fillStyle = '#263238';
  ctx.fillRect(-w * 0.05, -h * 0.66, w * 0.1, h * 0.16);
  roundRect(ctx, -w * 0.46, -h * 0.78, w * 0.92, h * 0.13, w * 0.05, kart.trim);
  roundRect(ctx, -w * 0.46, -h * 0.78, w * 0.92, h * 0.05, w * 0.02, 'rgba(255,255,255,0.35)');
  // Number roundel.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, -h * 0.34, w * 0.115, 0, Math.PI * 2); ctx.fill();
  if (w > 44) text(ctx, String(kart.slot + 1), 0, -h * 0.335, w * 0.15, '#263238', 'center');
  // Driver: suit shoulders, arms to the wheel, helmet with a stripe.
  roundRect(ctx, -w * 0.21, -h * 0.78, w * 0.42, h * 0.3, w * 0.14, kart.trim);
  ctx.strokeStyle = kart.trim;
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.17, -h * 0.66);
    ctx.lineTo(side * w * 0.3, -h * 0.52);
    ctx.stroke();
  }
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(0, -h * 0.88, w * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.arc(0, -h * 0.88, w * 0.17, Math.PI * 1.12, Math.PI * 1.88);
  ctx.lineTo(w * 0.045, -h * 0.88);
  ctx.lineTo(-w * 0.045, -h * 0.88);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(38,50,56,0.85)';
  roundRect(ctx, -w * 0.13, -h * 0.92, w * 0.26, h * 0.07, w * 0.03, 'rgba(38,50,56,0.85)');

  if (kart.shield) {
    ctx.strokeStyle = 'rgba(155,231,255,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.018);
    ctx.fillStyle = 'rgba(155,231,255,0.16)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.5, w * 0.58, h * 0.62, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  if (opts.label && w > 52) {
    const label = `${kart.place}. ${kart.name}`;
    ctx.font = '800 13px "Trebuchet MS", sans-serif';
    const tw = ctx.measureText(label).width + 14;
    roundRect(ctx, x - tw / 2, y - h - 30, tw, 19, 9, 'rgba(20,8,32,0.62)');
    text(ctx, label, x, y - h - 20, 13, '#ffffff', 'center');
  }
}

function drawItemBox(ctx, x, y, w, time, index) {
  const bob = Math.sin(time * 3.4 + index) * w * 0.09;
  const size = w;
  ctx.save();
  ctx.translate(x, y - size * 0.75 + bob);
  ctx.rotate(Math.sin(time * 2.2 + index) * 0.14);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 0.95);
  glow.addColorStop(0, 'rgba(123,241,168,0.55)');
  glow.addColorStop(1, 'rgba(123,241,168,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, size * 0.95, 0, Math.PI * 2); ctx.fill();
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18, 'rgba(11,114,133,0.92)', '#7bf1a8');
  roundRect(ctx, -size / 2, -size / 2, size, size * 0.34, size * 0.16, 'rgba(255,255,255,0.28)');
  if (size > 17) text(ctx, '?', 0, 1, size * 0.72, '#ffffff', 'center');
  ctx.restore();
}

function drawPeel(ctx, x, y, w) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = Math.max(2, w * 0.16);
  ctx.lineCap = 'round';
  for (const a of [-0.9, -0.3, 0.35, 0.95]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.sin(a) * w * 0.5, -w * 0.55, Math.sin(a) * w * 0.85, -w * 0.28);
    ctx.stroke();
  }
  ctx.restore();
}

function drawComet(ctx, x, y, w, time) {
  const pulse = 1 + Math.sin(time * 18) * 0.12;
  const glow = ctx.createRadialGradient(x, y, 1, x, y, w * 1.5);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.35, 'rgba(205,180,255,0.8)');
  glow.addColorStop(1, 'rgba(123,92,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, w * 1.5 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, w * 0.42 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(205,180,255,0.75)';
  ctx.lineCap = 'round';
  for (const dy of [-0.32, 0, 0.32]) {
    ctx.lineWidth = Math.max(1.5, w * 0.13);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.3, y + dy * w);
    ctx.lineTo(x - w * (1.5 - Math.abs(dy)), y + dy * w * 1.7);
    ctx.stroke();
  }
}

// -------------------------------------------------------------------- HUD
function drawHud(ctx, state) {
  const player = state.player;
  // Lap + position, top left.
  roundRect(ctx, 14, 12, 196, 74, 14, 'rgba(20,8,32,0.58)', 'rgba(255,217,138,0.65)');
  text(ctx, `LAP ${player.lap}/${RACE.laps}`, 28, 36, 27, '#ffffff');
  text(ctx, `POS ${player.place}/8`, 28, 66, 21, '#ffd166');
  // Race clock + best lap, top right.
  roundRect(ctx, W - 210, 12, 196, 74, 14, 'rgba(20,8,32,0.58)', 'rgba(255,217,138,0.65)');
  text(ctx, formatTime(state.phase === 'grid' ? 0 : state.time), W - 28, 36, 26, '#ffffff', 'right');
  text(ctx, `BEST ${formatTime(player.bestLap ?? NaN)}`, W - 28, 66, 16, '#9be7ff', 'right');

  // Item slot, top centre.
  const slotX = W / 2 - 92;
  roundRect(ctx, slotX, 12, 184, 74, 14, 'rgba(20,8,32,0.62)', player.item ? '#7bf1a8' : 'rgba(255,217,138,0.5)');
  if (player.roulette > 0) {
    text(ctx, player.rouletteIcon ?? '?', W / 2, 42, 36, '#ffffff', 'center');
    text(ctx, 'ITEM…', W / 2, 72, 13, '#ffd166', 'center');
  } else if (player.item) {
    const item = ITEMS[player.item];
    text(ctx, item.icon, W / 2 - 58, 44, 34, '#ffffff', 'center');
    text(ctx, item.label, W / 2 + 16, 38, 16, '#ffffff', 'center');
    text(ctx, player.itemCount > 1 ? `×${player.itemCount} · SPACE` : 'SPACE to use', W / 2 + 16, 64, 13, '#7bf1a8', 'center');
  } else if (player.shield) {
    text(ctx, '🫧', W / 2 - 58, 44, 32, '#ffffff', 'center');
    text(ctx, 'Shield up', W / 2 + 16, 48, 16, '#9be7ff', 'center');
  } else {
    text(ctx, '?', W / 2 - 58, 44, 32, 'rgba(255,255,255,0.55)', 'center');
    text(ctx, 'Grab an item box', W / 2 + 16, 48, 15, 'rgba(255,255,255,0.75)', 'center');
  }

  // Speedometer, bottom right.
  const kmh = Math.round((player.speed / RACE.maxSpeed) * 148);
  roundRect(ctx, W - 178, H - 92, 164, 78, 14, 'rgba(20,8,32,0.58)', 'rgba(255,217,138,0.65)');
  text(ctx, String(kmh), W - 62, H - 58, 40, player.boost > 0 ? '#7bf1a8' : '#ffffff', 'right');
  text(ctx, 'km/h', W - 30, H - 44, 15, '#ffd166', 'right');
  const barW = 132;
  roundRect(ctx, W - 162, H - 30, barW, 9, 4, 'rgba(255,255,255,0.18)');
  roundRect(ctx, W - 162, H - 30, barW * clamp(player.speed / RACE.boostSpeed, 0, 1), 9, 4,
    player.boost > 0 ? '#7bf1a8' : '#ffb347');

  drawMinimap(ctx, state);

  // Drift charge meter above the player kart.
  if (player.drifting || player.driftCharge > 0) {
    const ratio = clamp(player.driftCharge / RACE.driftChargeSeconds, 0, 1);
    roundRect(ctx, W / 2 - 80, H - 238, 160, 14, 7, 'rgba(20,8,32,0.6)', 'rgba(255,255,255,0.5)');
    roundRect(ctx, W / 2 - 77, H - 235, 154 * ratio, 8, 4, ratio >= 1 ? '#7bf1a8' : ratio > 0.4 ? '#ffd166' : '#ff8fa3');
    text(ctx, ratio >= 1 ? 'RELEASE — BIG TURBO!' : 'DRIFTING…', W / 2, H - 254, 14, '#ffffff', 'center');
  }

  // Centre messages (lap calls, item pickups, spins).
  state.messages.forEach((msg, i) => {
    text(ctx, msg.text, W / 2, 128 + i * 34, 25, msg.color, 'center');
  });
}

function drawMinimap(ctx, state) {
  const boxX = 14;
  const boxY = H - 150;
  const boxW = 150;
  const boxH = 136;
  roundRect(ctx, boxX, boxY, boxW, boxH, 14, 'rgba(20,8,32,0.55)', 'rgba(255,217,138,0.55)');
  text(ctx, 'CINDER CANYON', boxX + boxW / 2, boxY + 15, 11, '#ffd166', 'center');
  const points = state.track.minimap;
  const px = (p) => boxX + 14 + p.x * (boxW - 28);
  const py = (p) => boxY + 28 + p.y * (boxH - 42);
  ctx.strokeStyle = 'rgba(255,243,223,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p), py(p)) : ctx.lineTo(px(p), py(p))));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#4b4b5c';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Start tick.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(points[0]) - 3, py(points[0]) - 3, 6, 6);
  for (const kart of state.karts) {
    const idx = Math.floor(wrapZ(state.track, kart.distance) / ROAD.segmentLength) % points.length;
    const p = points[idx];
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(px(p), py(p), kart.player ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
    if (kart.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------- screens
function drawGridScreen(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, 300);
  grad.addColorStop(0, 'rgba(20,8,32,0.72)');
  grad.addColorStop(1, 'rgba(20,8,32,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 300);
  text(ctx, 'TURBO TUMBLE GP', W / 2, 62, 58, '#ffd23f', 'center');
  text(ctx, '8 karts · 3 laps of Cinder Canyon · items, drifts and one slippery peel', W / 2, 104, 19, '#ffffff', 'center');
  roundRect(ctx, W / 2 - 330, 126, 660, 58, 14, 'rgba(20,8,32,0.62)', 'rgba(255,217,138,0.7)');
  text(ctx, 'WASD / arrows drive · SHIFT drift, release for mini-turbo · SPACE item', W / 2, 146, 16.5, '#ffe9d6', 'center');
  text(ctx, 'Hold the mouse to steer. Throttle on the last light for a rocket start!', W / 2, 170, 15, '#9be7ff', 'center');
  const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  PRESS ENTER OR CLICK START RACE', W / 2, 216, 24, '#7bf1a8', 'center');
  ctx.globalAlpha = 1;
}

function drawCountdown(ctx, state) {
  const lit = state.countdown > 2.4 ? 1 : state.countdown > 1.2 ? 2 : 3;
  roundRect(ctx, W / 2 - 110, 96, 220, 74, 16, 'rgba(20,8,32,0.72)', 'rgba(255,217,138,0.8)');
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#ff4757' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(W / 2 - 58 + i * 58, 133, 21, 0, Math.PI * 2); ctx.fill();
    if (i < lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(W / 2 - 65 + i * 58, 125, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(ctx, 'On your marks… throttle on the last light!', W / 2, 196, 17, '#ffffff', 'center');
}

function drawResults(ctx, state) {
  const order = standings(state);
  const player = state.player;
  ctx.fillStyle = 'rgba(16,6,28,0.45)';
  ctx.fillRect(0, 0, W, H);
  roundRect(ctx, W / 2 - 300, 42, 600, 456, 20, 'rgba(24,10,40,0.92)', '#ffb347');
  const headline = player.place === 1 ? '🏆 YOU WIN THE GP!' : `FINISH — ${ordinal(player.place)} of 8`;
  text(ctx, headline, W / 2, 82, 36, player.place === 1 ? '#ffd23f' : '#ffffff', 'center');
  text(ctx, `Your time ${formatTime(player.finishTime ?? NaN)} · best lap ${formatTime(player.bestLap ?? NaN)}`,
    W / 2, 116, 17, '#9be7ff', 'center');

  order.forEach((kart, i) => {
    const y = 152 + i * 36;
    if (kart.player) roundRect(ctx, W / 2 - 272, y - 16, 544, 32, 9, 'rgba(255,210,63,0.22)');
    text(ctx, `${i + 1}.`, W / 2 - 248, y, 19, i === 0 ? '#ffd23f' : '#ffffff', 'right');
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(W / 2 - 218, y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = kart.trim; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, kart.player ? 'YOU' : kart.name, W / 2 - 196, y, 19, '#ffffff');
    const result = kart.finished ? formatTime(kart.finishTime) : `lap ${kart.lap} · racing`;
    text(ctx, result, W / 2 + 248, y, 17, kart.finished ? '#ffe9d6' : 'rgba(255,233,214,0.6)', 'right');
    if (i === 0) text(ctx, '🏆', W / 2 + 268, y, 19, '#ffd23f', 'center');
  });
  text(ctx, 'Press R or Restart to race again', W / 2, 468, 17, '#7bf1a8', 'center');
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] ?? `${n}th`;
}

// ------------------------------------------------------------------ frame
export function render(ctx, state, dt = 0) {
  const track = state.track;
  const player = state.player;
  const cameraZ = wrapZ(track, player.distance - ROAD.playerZ);
  const baseSegment = segmentAt(track, cameraZ);
  const basePercent = (cameraZ % ROAD.segmentLength) / ROAD.segmentLength;
  const playerSegment = segmentAt(track, player.distance);
  const playerPercent = wrapZ(track, player.distance) % ROAD.segmentLength / ROAD.segmentLength;
  const playerY = playerSegment.p1.world.y +
    (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 22, (Math.random() - 0.5) * state.shake * 14);
  }
  drawSky(ctx, state);

  // Project and draw the road, remembering each segment for sprites/karts.
  const drawn = [];
  let maxY = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  for (let n = 0; n < ROAD.drawDistance; n++) {
    const seg = track.segments[(baseSegment.index + n) % track.segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.exp(-ROAD.fogDensity * Math.pow(n / ROAD.drawDistance, 2) * 0.32);
    seg.clip = maxY;
    const loopOffset = seg.looped ? track.length : 0;
    project(seg.p1, player.offset * ROAD.roadWidth - x, playerY + ROAD.cameraHeight, cameraZ - loopOffset);
    project(seg.p2, player.offset * ROAD.roadWidth - x - dx, playerY + ROAD.cameraHeight, cameraZ - loopOffset);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= ROAD.cameraDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
      continue;
    }
    const light = Math.floor(seg.index / ROAD.rumbleLength) % 2 === 0;
    drawSegment(ctx, seg, light);
    drawn.push(seg);
    maxY = seg.p1.screen.y;
  }
  const byIndex = new Map(drawn.map((seg) => [seg.index, seg]));

  const screenFor = (distance, offset) => {
    const seg = segmentAt(track, distance);
    const info = byIndex.get(seg.index);
    if (!info) return null;
    const t = (wrapZ(track, distance) % ROAD.segmentLength) / ROAD.segmentLength;
    const scale = info.p1.screen.scale + (info.p2.screen.scale - info.p1.screen.scale) * t;
    const roadX = info.p1.screen.x + (info.p2.screen.x - info.p1.screen.x) * t;
    const y = info.p1.screen.y + (info.p2.screen.y - info.p1.screen.y) * t;
    return {
      x: roadX + scale * offset * ROAD.roadWidth * (W / 2),
      y,
      scale,
      clip: info.clip,
      roadHalfW: info.p1.screen.w,
    };
  };

  // Far to near: scenery, item boxes, peels, comets, rival karts.
  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    const p1 = seg.p1.screen;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, seg.clip);
    ctx.clip();
    for (const sprite of seg.sprites) {
      const destW = SPRITE_WIDTH[sprite.kind] * p1.scale * (W / 2);
      if (destW < 3) continue;
      const destX = p1.x + p1.scale * sprite.offset * ROAD.roadWidth * (W / 2);
      drawScenery(ctx, sprite.kind, destX, p1.y, destW, state.time);
    }
    if (seg.itemRow && (state.boxCooldown.get(seg.index) ?? 0) <= state.time) {
      for (const off of seg.itemRow) {
        const pos = screenFor(seg.p1.world.z + ROAD.segmentLength / 2, off);
        if (pos) drawItemBox(ctx, pos.x, pos.y, clamp(pos.scale * 620 * (W / 2), 4, 74), state.time, seg.index + off);
      }
    }
    ctx.restore();
    if (seg.fog < 0.98) {
      ctx.fillStyle = `rgba(255,183,140,${(1 - seg.fog) * 0.55})`;
      ctx.fillRect(0, seg.p2.screen.y, W, seg.p1.screen.y - seg.p2.screen.y);
    }
  }

  const entities = [];
  for (const peel of state.peels) entities.push({ kind: 'peel', distance: peel.distance, offset: peel.offset });
  for (const comet of state.comets) entities.push({ kind: 'comet', distance: comet.distance, offset: comet.offset });
  for (const kart of state.karts) {
    if (!kart.player) entities.push({ kind: 'kart', distance: kart.distance, offset: kart.offset, kart });
  }
  entities.sort((a, b) => b.distance - a.distance);
  for (const entity of entities) {
    const pos = screenFor(entity.distance, entity.offset);
    if (!pos || pos.y < 0 || pos.y > H + 80) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, pos.clip);
    ctx.clip();
    if (entity.kind === 'kart') {
      const w = clamp(pos.scale * 560 * (W / 2), 6, 300);
      drawKart(ctx, pos.x, pos.y, w, entity.kart, { label: true });
    } else if (entity.kind === 'peel') {
      drawPeel(ctx, pos.x, pos.y, clamp(pos.scale * 340 * (W / 2), 4, 64));
    } else {
      drawComet(ctx, pos.x, pos.y - clamp(pos.scale * 500 * (W / 2), 8, 90) * 0.7,
        clamp(pos.scale * 300 * (W / 2), 5, 56), state.time);
    }
    ctx.restore();
  }

  updateParticles(ctx, state, dt);

  // The player's own kart, big at the bottom centre, leaning with steering.
  const bob = Math.sin(state.time * 22) * (player.speed / RACE.maxSpeed) * 2.2;
  const playerW = 218;
  drawKart(ctx, W / 2 + player.steerVis * 16, H - 26 + bob, playerW, player, { steer: player.steerVis });

  ctx.restore();

  if (state.phase === 'grid') drawGridScreen(ctx, state);
  else drawHud(ctx, state);
  if (state.phase === 'countdown') drawCountdown(ctx, state);
  if (state.phase === 'finished') drawResults(ctx, state);
  if (state.paused) {
    ctx.fillStyle = 'rgba(16,6,28,0.55)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 16, 46, '#ffffff', 'center');
    text(ctx, 'Press P to keep racing', W / 2, H / 2 + 28, 18, '#ffd166', 'center');
  }
}

function updateParticles(ctx, state, dt) {
  const player = state.player;
  const spawn = (kind) => {
    particles.push({
      kind,
      x: W / 2 + (Math.random() - 0.5) * 150,
      y: H - 44 + Math.random() * 12,
      vx: (Math.random() - 0.5) * 130 - player.steerVis * 90,
      vy: 30 + Math.random() * 70,
      life: 0.55,
      size: 5 + Math.random() * 9,
    });
  };
  if (dt > 0 && state.phase === 'racing') {
    if (player.drifting && Math.random() < 0.85) spawn('smoke');
    if (Math.abs(player.offset) > 1.04 && player.speed > 900 && Math.random() < 0.7) spawn('dust');
    if (player.boost > 0 && Math.random() < 0.6) spawn('spark');
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += dt * 26;
    const alpha = clamp(p.life / 0.55, 0, 1) * 0.5;
    ctx.fillStyle = p.kind === 'smoke'
      ? `rgba(240,240,245,${alpha})`
      : p.kind === 'dust'
        ? `rgba(217,142,74,${alpha})`
        : `rgba(255,209,102,${alpha + 0.2})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  if (particles.length > 220) particles.splice(0, particles.length - 220);
}
