// All drawing: pseudo-3D road, karts, scenery, HUD and menu screens.
import {
  CAM_DEPTH, CAM_H, DRAW_SEGMENTS, ITEMS, MAX_SPEED, ROAD_W, SEG_LEN,
  START_SEGMENT, START_Z, TOTAL_LAPS, TRACKS, VIEW_H, VIEW_W,
} from './config.js';
import { formatTime } from './race.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}

// Clickable regions, shared with the input handling in main.js.
export const TITLE_BUTTONS = {
  track0: { x: 28, y: 196, w: 292, h: 62 },
  track1: { x: 28, y: 266, w: 292, h: 62 },
  rookie: { x: 28, y: 344, w: 142, h: 36 },
  pro: { x: 178, y: 344, w: 142, h: 36 },
  start: { x: 28, y: 392, w: 292, h: 52 },
};
export const RESULT_BUTTONS = {
  again: { x: 596, y: 452, w: 156, h: 44 },
  menu: { x: 766, y: 452, w: 156, h: 44 },
};
export const RACE_BUTTONS = {
  left: { x: 22, y: 448, w: 62, h: 62 },
  right: { x: 96, y: 448, w: 62, h: 62 },
  item: { x: 758, y: 448, w: 62, h: 62 },
  gas: { x: 834, y: 448, w: 62, h: 62 },
};

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function project(point, cameraX, cameraY, cameraZ) {
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = point.world.y - cameraY;
  point.camera.z = point.world.z - cameraZ;
  point.screen.scale = CAM_DEPTH / Math.max(1, point.camera.z);
  point.screen.x = Math.round(VIEW_W / 2 + point.screen.scale * point.camera.x * VIEW_W / 2);
  point.screen.y = Math.round(VIEW_H / 2 - point.screen.scale * point.camera.y * VIEW_H / 2);
  point.screen.w = Math.round(point.screen.scale * ROAD_W * VIEW_W / 2);
}

// ---------------------------------------------------------------- sky & hills
function drawSky(ctx, state, time) {
  const pal = state.track.def.palette;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  grad.addColorStop(0, pal.skyTop);
  grad.addColorStop(0.55, pal.skyMid);
  grad.addColorStop(1, pal.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(-160, 0, VIEW_W + 320, VIEW_H);

  const night = state.track.def.id === 'mesa';
  if (night) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 173.3) % (VIEW_W + 200)) - 100;
      const sy = (i * 97.7) % 210;
      ctx.globalAlpha = 0.35 + ((i * 37) % 10) / 16;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Sun (or moon) drifting slowly against the curves.
  const sunX = VIEW_W * 0.72 - (state.skyOffset * 26) % 60;
  const sunY = night ? 86 : 150;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  glow.addColorStop(0, pal.sun);
  glow.addColorStop(0.35, pal.sun + '88');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, night ? 30 : 44, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = pal.skyMid;
    ctx.beginPath();
    ctx.arc(sunX + 14, sunY - 8, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  // Clouds.
  ctx.fillStyle = night ? 'rgba(120,130,200,0.25)' : 'rgba(255,220,190,0.5)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 260 + time * 4 - state.skyOffset * 40) % (VIEW_W + 320)) - 160;
    const cy = 52 + i * 26;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 66, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 38, cy + 5, 44, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Two mesa layers with parallax.
  const horizon = VIEW_H * 0.5;
  for (const [color, shift, base, amp] of [
    [pal.mesaFar, state.skyOffset * 60, horizon - 6, 58],
    [pal.mesaNear, state.skyOffset * 130, horizon + 4, 38],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-180, base);
    for (let x = -180; x <= VIEW_W + 180; x += 60) {
      const wx = x + shift;
      const h = amp * (0.45 + 0.55 * Math.abs(Math.sin(wx * 0.011) * Math.cos(wx * 0.0043)));
      ctx.lineTo(x, base - h);
      ctx.lineTo(x + 34, base - h);
    }
    ctx.lineTo(VIEW_W + 180, base);
    ctx.closePath();
    ctx.fill();
  }
}

// ------------------------------------------------------------------- sprites
function drawSpriteShape(ctx, sprite, x, y, w, time, segIndex) {
  const h = w; // most shapes are authored in a square box, anchored bottom-centre
  ctx.save();
  ctx.translate(x, y);
  const u = w / 100; // unit
  switch (sprite.type) {
    case 'cactus': {
      ctx.fillStyle = '#2e7d4f';
      roundRect(ctx, -9 * u, -86 * u, 18 * u, 86 * u, 9 * u); ctx.fill();
      roundRect(ctx, -30 * u, -64 * u, 12 * u, 34 * u, 6 * u); ctx.fill();
      roundRect(ctx, -30 * u, -40 * u, 24 * u, 11 * u, 5 * u); ctx.fill();
      roundRect(ctx, 18 * u, -74 * u, 12 * u, 40 * u, 6 * u); ctx.fill();
      roundRect(ctx, 6 * u, -46 * u, 24 * u, 11 * u, 5 * u); ctx.fill();
      ctx.fillStyle = '#ff8fab';
      ctx.beginPath(); ctx.arc(0, -88 * u, 6 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rock': {
      ctx.fillStyle = '#8a5a44';
      ctx.beginPath();
      ctx.moveTo(-48 * u, 0); ctx.lineTo(-30 * u, -44 * u); ctx.lineTo(2 * u, -62 * u);
      ctx.lineTo(38 * u, -40 * u); ctx.lineTo(50 * u, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a06a4e';
      ctx.beginPath();
      ctx.moveTo(-30 * u, -44 * u); ctx.lineTo(2 * u, -62 * u); ctx.lineTo(16 * u, -18 * u);
      ctx.lineTo(-14 * u, -10 * u); ctx.closePath(); ctx.fill();
      break;
    }
    case 'spire': {
      ctx.fillStyle = '#6e3b52';
      ctx.beginPath();
      ctx.moveTo(-42 * u, 0); ctx.lineTo(-16 * u, -96 * u); ctx.lineTo(10 * u, -96 * u);
      ctx.lineTo(42 * u, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a4a5e';
      ctx.fillRect(-16 * u, -96 * u, 26 * u, 9 * u);
      break;
    }
    case 'lantern': {
      ctx.fillStyle = '#3a2c28';
      ctx.fillRect(-2.5 * u, -92 * u, 5 * u, 92 * u);
      ctx.fillRect(-14 * u, -96 * u, 28 * u, 5 * u);
      const glow = ctx.createRadialGradient(0, -78 * u, 2, 0, -78 * u, 30 * u);
      glow.addColorStop(0, 'rgba(255,214,120,0.95)');
      glow.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-32 * u, -110 * u, 64 * u, 64 * u);
      ctx.fillStyle = '#ffd678';
      roundRect(ctx, -9 * u, -90 * u, 18 * u, 24 * u, 5 * u); ctx.fill();
      ctx.strokeStyle = '#3a2c28'; ctx.lineWidth = 2.4 * u;
      roundRect(ctx, -9 * u, -90 * u, 18 * u, 24 * u, 5 * u); ctx.stroke();
      break;
    }
    case 'billboard': {
      ctx.fillStyle = '#4a3226';
      ctx.fillRect(-38 * u, -52 * u, 8 * u, 52 * u);
      ctx.fillRect(30 * u, -52 * u, 8 * u, 52 * u);
      ctx.fillStyle = '#fff3d6';
      roundRect(ctx, -62 * u, -104 * u, 124 * u, 56 * u, 7 * u); ctx.fill();
      ctx.strokeStyle = '#d93b3b'; ctx.lineWidth = 5 * u;
      roundRect(ctx, -62 * u, -104 * u, 124 * u, 56 * u, 7 * u); ctx.stroke();
      if (w > 56) text(ctx, sprite.text || '', 0, -76 * u, Math.min(19 * u, 30), '#8a2c2c', 'center', 900);
      break;
    }
    case 'sign': {
      ctx.fillStyle = '#4a3226';
      ctx.fillRect(-3 * u, -58 * u, 6 * u, 58 * u);
      ctx.fillStyle = '#0f7a6d';
      roundRect(ctx, -58 * u, -96 * u, 116 * u, 42 * u, 7 * u); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4 * u;
      roundRect(ctx, -58 * u, -96 * u, 116 * u, 42 * u, 7 * u); ctx.stroke();
      if (w > 52) text(ctx, sprite.text || '', 0, -75 * u, Math.min(16.5 * u, 26), '#ffffff', 'center', 900);
      break;
    }
    case 'grandstand': {
      ctx.fillStyle = '#5a3a5e';
      ctx.fillRect(-70 * u, -58 * u, 140 * u, 58 * u);
      const crowd = ['#ffd23e', '#e63b3b', '#37e0c8', '#ffffff', '#ff8fab', '#7c4dff'];
      for (let row = 0; row < 4; row++)
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = crowd[(i * 7 + row * 3 + segIndex) % crowd.length];
          ctx.beginPath();
          ctx.arc((-62 + i * 8.2) * u, (-48 + row * 11) * u, 3.1 * u, 0, Math.PI * 2);
          ctx.fill();
        }
      ctx.fillStyle = '#d93b3b';
      ctx.beginPath();
      ctx.moveTo(-78 * u, -58 * u); ctx.lineTo(0, -86 * u); ctx.lineTo(78 * u, -58 * u);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'crate': {
      const bob = Math.sin(time * 3.4 + segIndex) * 5 * u;
      ctx.translate(0, bob - 26 * u);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52 * u);
      glow.addColorStop(0, 'rgba(55,224,200,0.55)');
      glow.addColorStop(1, 'rgba(55,224,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-54 * u, -54 * u, 108 * u, 108 * u);
      ctx.fillStyle = '#123f4a';
      roundRect(ctx, -30 * u, -30 * u, 60 * u, 60 * u, 10 * u); ctx.fill();
      ctx.strokeStyle = '#37e0c8'; ctx.lineWidth = 5 * u;
      roundRect(ctx, -30 * u, -30 * u, 60 * u, 60 * u, 10 * u); ctx.stroke();
      text(ctx, '?', 0, 2 * u, 44 * u, '#aef7ec', 'center', 900);
      break;
    }
    case 'coin': {
      const squash = Math.abs(Math.cos(time * 4 + segIndex * 0.7));
      const bob = Math.sin(time * 3 + segIndex) * 4 * u;
      ctx.translate(0, bob - 30 * u);
      ctx.fillStyle = '#ffc21c';
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(4 * u, 26 * u * squash), 30 * u, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d98a00'; ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(3 * u, 19 * u * squash), 23 * u, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (squash > 0.45) text(ctx, '★', 0, 1 * u, 26 * u, '#d98a00', 'center', 900);
      break;
    }
    default:
      break;
  }
  void h;
  ctx.restore();
}

function drawArch(ctx, seg, time) {
  const p = seg.p1.screen;
  const half = p.w * 1.18;
  const topY = p.y - p.w * 0.84;
  if (p.w < 26) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-160, 0, VIEW_W + 320, seg.clip);
  ctx.clip();
  for (const side of [-1, 1]) {
    const px = p.x + side * half;
    ctx.fillStyle = '#3a2c4a';
    ctx.fillRect(px - p.w * 0.07, topY, p.w * 0.14, p.y - topY);
    ctx.fillStyle = '#ffd23e';
    for (let i = 0; i < 5; i++)
      ctx.fillRect(px - p.w * 0.07, topY + (p.y - topY) * (i / 5), p.w * 0.14, p.w * 0.045);
  }
  const bannerH = Math.max(14, p.w * 0.3);
  ctx.fillStyle = '#c92c4a';
  roundRect(ctx, p.x - half - p.w * 0.1, topY - bannerH * 0.4, half * 2 + p.w * 0.2, bannerH, 8);
  ctx.fill();
  // Chequered trim along the banner.
  const sq = bannerH / 2;
  for (let i = 0; i < Math.floor((half * 2) / sq); i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#22222e';
    ctx.fillRect(p.x - half + i * sq, topY - bannerH * 0.4, sq, sq * 0.55);
  }
  if (p.w > 70)
    text(ctx, 'EMBERLINE GP', p.x, topY + bannerH * 0.28, Math.min(34, p.w * 0.19), '#ffffff', 'center', 900);
  // Bunting flags.
  const flagColors = ['#ffd23e', '#37e0c8', '#ff5fa2', '#ffffff'];
  for (let i = 0; i <= 12; i++) {
    const fx = p.x - half + (i / 12) * half * 2;
    const fy = topY + bannerH * 0.62 + Math.sin(i / 12 * Math.PI) * p.w * 0.05 + Math.sin(time * 5 + i) * 2;
    ctx.fillStyle = flagColors[i % flagColors.length];
    ctx.beginPath();
    ctx.moveTo(fx - p.w * 0.035, fy);
    ctx.lineTo(fx + p.w * 0.035, fy);
    ctx.lineTo(fx, fy + p.w * 0.09);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// --------------------------------------------------------------------- karts
export function drawKart(ctx, x, y, w, racer, opts = {}) {
  const u = w / 100;
  ctx.save();
  ctx.translate(x, y);
  if (opts.angle) ctx.rotate(opts.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(20,10,20,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2 * u, 52 * u, 10 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  // Boost flames.
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const flick = 0.8 + Math.random() * 0.55;
      const grad = ctx.createLinearGradient(side * 16 * u, -12 * u, side * 16 * u, 34 * u * flick);
      grad.addColorStop(0, '#aef7ec');
      grad.addColorStop(0.4, '#37b6e0');
      grad.addColorStop(1, 'rgba(255,120,71,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * 16 * u - 8 * u, -12 * u);
      ctx.lineTo(side * 16 * u + 8 * u, -12 * u);
      ctx.lineTo(side * 16 * u, 24 * u * flick);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Rear wheels with hub marks.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1c1c24';
    roundRect(ctx, side * 40 * u - 13 * u, -34 * u, 26 * u, 36 * u, 8 * u);
    ctx.fill();
    ctx.fillStyle = '#3c3c4c';
    roundRect(ctx, side * 40 * u - 13 * u, -34 * u, 26 * u, 9 * u, 5 * u);
    ctx.fill();
    ctx.fillStyle = racer.trim;
    ctx.beginPath();
    ctx.arc(side * 40 * u, -15 * u, 6.5 * u, 0, Math.PI * 2);
    ctx.fill();
    // Front wheels peeking out.
    ctx.fillStyle = '#26262f';
    roundRect(ctx, side * 33 * u - 8 * u, -46 * u, 16 * u, 24 * u, 6 * u);
    ctx.fill();
  }
  // Body, side pods and centre spine.
  ctx.fillStyle = racer.body;
  ctx.beginPath();
  ctx.moveTo(-40 * u, -6 * u);
  ctx.lineTo(-33 * u, -38 * u);
  ctx.lineTo(-15 * u, -46 * u);
  ctx.lineTo(15 * u, -46 * u);
  ctx.lineTo(33 * u, -38 * u);
  ctx.lineTo(40 * u, -6 * u);
  ctx.closePath();
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = racer.body;
    roundRect(ctx, side * 30 * u - 11 * u, -30 * u, 22 * u, 22 * u, 7 * u);
    ctx.fill();
    ctx.fillStyle = racer.trim;
    roundRect(ctx, side * 30 * u - 11 * u, -30 * u, 22 * u, 6 * u, 3 * u);
    ctx.fill();
  }
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.moveTo(-7 * u, -8 * u);
  ctx.lineTo(-5 * u, -46 * u);
  ctx.lineTo(5 * u, -46 * u);
  ctx.lineTo(7 * u, -8 * u);
  ctx.closePath();
  ctx.fill();
  // Exhausts.
  ctx.fillStyle = '#9aa3b2';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * 16 * u - 6 * u, -18 * u, 12 * u, 9 * u, 3 * u);
    ctx.fill();
  }
  // Seat back behind the driver.
  ctx.fillStyle = '#26262f';
  roundRect(ctx, -18 * u, -74 * u, 36 * u, 40 * u, 10 * u);
  ctx.fill();
  ctx.fillStyle = '#3c3c4c';
  roundRect(ctx, -18 * u, -74 * u, 36 * u, 9 * u, 5 * u);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = '#26262f';
  ctx.fillRect(-28 * u, -52 * u, 5 * u, 14 * u);
  ctx.fillRect(23 * u, -52 * u, 5 * u, 14 * u);
  ctx.fillStyle = racer.body;
  roundRect(ctx, -44 * u, -62 * u, 88 * u, 11 * u, 5 * u);
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-44 * u, -54 * u, 88 * u, 3.5 * u);
  // Driver: body-coloured suit, arms to the wheel, striped helmet.
  ctx.strokeStyle = racer.body;
  ctx.lineWidth = 7 * u;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11 * u, -58 * u); ctx.lineTo(-21 * u, -44 * u);
  ctx.moveTo(11 * u, -58 * u); ctx.lineTo(21 * u, -44 * u);
  ctx.stroke();
  ctx.fillStyle = racer.body;
  roundRect(ctx, -13 * u, -68 * u, 26 * u, 30 * u, 9 * u);
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-3 * u, -68 * u, 6 * u, 30 * u);
  ctx.fillStyle = racer.helmet;
  ctx.beginPath();
  ctx.arc(0, -80 * u, 14.5 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.ellipse(0, -81 * u, 5 * u, 14 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(38,38,47,0.85)';
  ctx.beginPath();
  ctx.ellipse(0, -68.5 * u, 11 * u, 3.6 * u, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(-6 * u, -87 * u, 4 * u, 6.5 * u, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Number plate.
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, -11 * u, -34 * u, 22 * u, 17 * u, 4 * u);
  ctx.fill();
  if (w > 44) text(ctx, opts.plate || '★', 0, -25 * u, 15 * u, '#26262f', 'center', 900);
  ctx.restore();

  if (opts.name && w > 52) {
    const label = opts.name;
    ctx.font = `800 ${clamp(w * 0.13, 11, 17)}px "Trebuchet MS", Verdana, sans-serif`;
    const tw = ctx.measureText(label).width + 16;
    pill(ctx, x - tw / 2, y - w * 1.02 - 22, tw, 20, 'rgba(18,16,38,0.72)');
    text(ctx, label, x, y - w * 1.02 - 12, clamp(w * 0.13, 11, 17), '#ffffff', 'center');
  }
}

function drawItemIcon(ctx, item, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const u = size / 100;
  if (item === 'comet') {
    const grad = ctx.createLinearGradient(0, -42 * u, 0, 42 * u);
    grad.addColorStop(0, '#ffe9a8');
    grad.addColorStop(0.5, '#ff7847');
    grad.addColorStop(1, '#d93b3b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -46 * u);
    ctx.quadraticCurveTo(30 * u, -6 * u, 14 * u, 34 * u);
    ctx.quadraticCurveTo(0, 46 * u, -14 * u, 34 * u);
    ctx.quadraticCurveTo(-30 * u, -6 * u, 0, -46 * u);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.ellipse(0, 8 * u, 11 * u, 22 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'bubble') {
    const grad = ctx.createRadialGradient(-14 * u, -16 * u, 4, 0, 0, 44 * u);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(140,220,255,0.45)');
    grad.addColorStop(1, 'rgba(70,150,255,0.55)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 42 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3.5 * u;
    ctx.beginPath();
    ctx.arc(0, 0, 42 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(-16 * u, -20 * u, 10 * u, 6 * u, -0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'static') {
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#d98a00';
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.moveTo(14 * u, -48 * u);
    ctx.lineTo(-24 * u, 6 * u);
    ctx.lineTo(-2 * u, 6 * u);
    ctx.lineTo(-14 * u, 48 * u);
    ctx.lineTo(26 * u, -10 * u);
    ctx.lineTo(2 * u, -10 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item === 'magnet') {
    ctx.lineWidth = 21 * u;
    ctx.strokeStyle = '#d93b3b';
    ctx.beginPath();
    ctx.arc(0, -8 * u, 27 * u, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#d93b3b';
    ctx.fillRect(-37.5 * u, -10 * u, 21 * u, 34 * u);
    ctx.fillRect(16.5 * u, -10 * u, 21 * u, 34 * u);
    ctx.fillStyle = '#e8ecff';
    ctx.fillRect(-37.5 * u, 12 * u, 21 * u, 15 * u);
    ctx.fillRect(16.5 * u, 12 * u, 21 * u, 15 * u);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ road pass
function drawRoad(ctx, state, time) {
  const track = state.track;
  const pal = track.def.palette;
  const segments = track.segments;
  const kartZ = START_Z + state.player.dist;
  const posZ = ((kartZ - CAM_H * CAM_DEPTH) % track.length + track.length) % track.length;
  const base = segments[Math.floor(posZ / SEG_LEN) % segments.length];
  const basePercent = (posZ % SEG_LEN) / SEG_LEN;
  const playerSeg = segments[Math.floor(((kartZ % track.length) + track.length) % track.length / SEG_LEN)];
  const playerPercent = (((kartZ % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPercent);

  let maxY = VIEW_H;
  let x = 0;
  let dx = -(base.curve * basePercent);
  const drawn = [];
  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const seg = segments[(base.index + n) % segments.length];
    const looped = seg.index < base.index;
    seg.clip = maxY;
    seg.fog = Math.pow(n / DRAW_SEGMENTS, 2.1);
    const camZ = posZ - (looped ? track.length : 0);
    project(seg.p1, state.player.x * ROAD_W - x, CAM_H + playerY, camZ);
    project(seg.p2, state.player.x * ROAD_W - (x + dx), CAM_H + playerY, camZ);
    x += dx;
    dx += seg.curve;
    seg.hidden = seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY;
    if (seg.hidden) continue;
    drawn.push(seg);

    const band = Math.floor(seg.index / 3) % 2 === 0;
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    // Ground band.
    ctx.fillStyle = band ? pal.groundA : pal.groundB;
    ctx.fillRect(-180, p2.y, VIEW_W + 360, p1.y - p2.y + 1);
    // Shortcut lane on the inside of the hairpin.
    if (seg.cut) {
      const side = track.cutSide;
      const inner1 = p1.x + side * 1.0 * p1.w, outer1 = p1.x + side * 2.42 * p1.w;
      const inner2 = p2.x + side * 1.0 * p2.w, outer2 = p2.x + side * 2.42 * p2.w;
      polygon(ctx, inner1, p1.y, outer1, p1.y, outer2, p2.y, inner2, p2.y, pal.cut);
      // Painted edge lines and the odd direction arrow, not stripes.
      const edge = (off1, off2) => polygon(ctx,
        p1.x + off1 * p1.w - Math.max(1, p1.w * 0.02), p1.y,
        p1.x + off1 * p1.w + Math.max(1, p1.w * 0.02), p1.y,
        p2.x + off2 * p2.w + Math.max(1, p2.w * 0.02), p2.y,
        p2.x + off2 * p2.w - Math.max(1, p2.w * 0.02), p2.y, 'rgba(255,255,255,0.75)');
      edge(side * 1.06, side * 1.06);
      edge(side * 2.36, side * 2.36);
      if (seg.index % 14 === 0) {
        const c1 = p1.x + side * 1.7 * p1.w, c2 = p2.x + side * 1.7 * p2.w;
        polygon(ctx, c1 - p1.w * 0.13, p1.y, c1 + p1.w * 0.13, p1.y,
          c2, p2.y, c2, p2.y, 'rgba(255,255,255,0.65)');
      }
    }
    // Rumble strips and road.
    const r1 = p1.w * 1.16, r2 = p2.w * 1.16;
    polygon(ctx, p1.x - r1, p1.y, p1.x + r1, p1.y, p2.x + r2, p2.y, p2.x - r2, p2.y,
      band ? pal.rumbleA : pal.rumbleB);
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
      band ? pal.roadA : pal.roadB);
    if (seg.index === START_SEGMENT || seg.index === START_SEGMENT + 1) {
      // Chequered start/finish line.
      const cols = 8;
      for (let c = 0; c < cols; c++) {
        const t1 = -1 + (c / cols) * 2, t2 = -1 + ((c + 1) / cols) * 2;
        polygon(ctx,
          p1.x + t1 * p1.w, p1.y, p1.x + t2 * p1.w, p1.y,
          p2.x + t2 * p2.w, p2.y, p2.x + t1 * p2.w, p2.y,
          (c + seg.index) % 2 ? '#f4f1e8' : '#22222e');
      }
    } else if (band) {
      for (const lane of [-0.34, 0.34]) {
        const lw1 = Math.max(1, p1.w * 0.018), lw2 = Math.max(1, p2.w * 0.018);
        polygon(ctx,
          p1.x + lane * p1.w - lw1, p1.y, p1.x + lane * p1.w + lw1, p1.y,
          p2.x + lane * p2.w + lw2, p2.y, p2.x + lane * p2.w - lw2, p2.y, pal.lane);
      }
    }
    if (seg.fog > 0.04) {
      ctx.globalAlpha = seg.fog * 0.5;
      ctx.fillStyle = pal.fog;
      ctx.fillRect(-180, p2.y, VIEW_W + 360, p1.y - p2.y + 1);
      ctx.globalAlpha = 1;
    }
    maxY = p1.y;
  }

  // Sprites and rival karts, far to near.
  const rivalsBySegment = new Map();
  for (const rival of state.rivals) {
    const dz = rival.dist - state.player.dist;
    if (dz < 180 || dz > DRAW_SEGMENTS * SEG_LEN) continue;
    const idx = Math.floor((((START_Z + rival.dist) % track.length) + track.length) % track.length / SEG_LEN);
    if (!rivalsBySegment.has(idx)) rivalsBySegment.set(idx, []);
    rivalsBySegment.get(idx).push(rival);
  }
  const spriteWidths = {
    cactus: 640, rock: 760, spire: 1500, lantern: 300, billboard: 1750,
    sign: 1050, grandstand: 2200, crate: 560, coin: 320,
  };
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-180, 0, VIEW_W + 360, seg.clip);
    ctx.clip();
    for (const sprite of seg.sprites) {
      if (sprite.taken) continue;
      if (sprite.type === 'arch') { drawArch(ctx, seg, time); continue; }
      if (sprite.type === 'pad') {
        const o = sprite.offset;
        const wHalf = 0.34;
        polygon(ctx,
          p1.x + (o - wHalf) * p1.w, p1.y, p1.x + (o + wHalf) * p1.w, p1.y,
          p2.x + (o + wHalf) * p2.w, p2.y, p2.x + (o - wHalf) * p2.w, p2.y, '#123f4a');
        const pulse = 0.55 + 0.45 * Math.sin(time * 6 + seg.index);
        ctx.globalAlpha = pulse;
        polygon(ctx,
          p1.x + (o - wHalf * 0.62) * p1.w, p1.y, p1.x + (o + wHalf * 0.62) * p1.w, p1.y,
          p2.x + (o + wHalf * 0.62) * p2.w, p2.y, p2.x + (o - wHalf * 0.62) * p2.w, p2.y, '#37e0c8');
        ctx.globalAlpha = 1;
        continue;
      }
      const worldW = spriteWidths[sprite.type] || 600;
      const destW = worldW * p1.scale * VIEW_W / 2;
      if (destW < 3) continue;
      const destX = p1.x + sprite.offset * p1.w;
      ctx.globalAlpha = 1 - seg.fog * 0.55;
      drawSpriteShape(ctx, sprite, destX, p1.y, destW, time, seg.index);
      ctx.globalAlpha = 1;
    }
    const rivalsHere = rivalsBySegment.get(seg.index) || [];
    for (const rival of rivalsHere) {
      const percent = (((START_Z + rival.dist) % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
      const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, percent);
      const kartW = 780 * scale * VIEW_W / 2;
      if (kartW < 5) continue;
      const kx = lerp(p1.x, p2.x, percent) + rival.x * lerp(p1.w, p2.w, percent);
      const ky = lerp(p1.y, p2.y, percent);
      const wobbleAngle = rival.wobble > 0 ? Math.sin(time * 26) * 0.14 * rival.wobble : 0;
      const spinAngle = rival.spin > 0 ? (1.25 - rival.spin) * 5.2 : 0;
      ctx.globalAlpha = 1 - seg.fog * 0.4;
      drawKart(ctx, kx, ky, kartW, rival.racer, {
        name: rival.racer.name,
        plate: String(state.rivals.indexOf(rival) + 2),
        angle: wobbleAngle + spinAngle,
        boost: rival.spin <= 0 && rival.speed > MAX_SPEED * 0.97,
      });
      ctx.globalAlpha = 1;
      rival.screenX = kx;
      rival.screenY = ky - kartW * 0.7;
    }
    ctx.restore();
  }
}

// ----------------------------------------------------------------------- HUD
function drawMinimap(ctx, state) {
  const box = { x: 18, y: 76, w: 124, h: 124 };
  ctx.fillStyle = 'rgba(16,14,36,0.55)';
  roundRect(ctx, box.x, box.y, box.w, box.h, 14);
  ctx.fill();
  const pts = state.track.minimap;
  const px = p => box.x + 14 + p.x * (box.w - 28);
  const py = p => box.y + 14 + p.y * (box.h - 28);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p), py(p)) : ctx.lineTo(px(p), py(p))));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,28,60,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const dotAt = (dist, color, r, ring) => {
    const frac = (((dist % state.track.length) + state.track.length) % state.track.length) / state.track.length;
    const p = pts[Math.floor(frac * pts.length) % pts.length];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px(p), py(p), r, 0, Math.PI * 2);
    ctx.fill();
    if (ring) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(p), py(p), r + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
  for (const rival of state.rivals) dotAt(rival.dist, rival.racer.body, 3.4, false);
  dotAt(state.player.dist, '#12b5a5', 4.6, true);
  text(ctx, state.track.def.name.toUpperCase(), box.x + box.w / 2, box.y + box.h - 11, 10.5, 'rgba(255,255,255,0.85)', 'center');
}

function drawHUD(ctx, state, time) {
  // Lap and clock, top left.
  pill(ctx, 16, 14, 196, 52, 'rgba(16,14,36,0.62)');
  text(ctx, `LAP ${state.lap}/${TOTAL_LAPS}`, 32, 32, 24, '#ffffff');
  text(ctx, `${formatTime(state.raceTime)}${state.bestLap ? '  ·  best ' + formatTime(state.bestLap) : ''}`,
    32, 54, 14, '#ffe9a8');
  drawMinimap(ctx, state);

  // Position and coins, top right.
  pill(ctx, VIEW_W - 212, 14, 196, 52, 'rgba(16,14,36,0.62)');
  text(ctx, ordinal(state.position), VIEW_W - 196, 40, 36, '#ffd23e');
  text(ctx, `/ 8`, VIEW_W - 128, 44, 20, 'rgba(255,255,255,0.8)');
  ctx.fillStyle = '#ffc21c';
  ctx.beginPath();
  ctx.arc(VIEW_W - 78, 40, 11, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, '★', VIEW_W - 78, 41, 13, '#d98a00', 'center', 900);
  text(ctx, `× ${state.coins}`, VIEW_W - 60, 40, 20, '#ffffff');

  // Item slot, bottom left above the touch buttons.
  const slot = { x: 20, y: 330, w: 104, h: 104 };
  ctx.fillStyle = 'rgba(16,14,36,0.62)';
  roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 16);
  ctx.fill();
  ctx.strokeStyle = state.item ? '#37e0c8' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 16);
  ctx.stroke();
  if (state.roulette > 0) {
    drawItemIcon(ctx, state.rouletteShown, slot.x + slot.w / 2, slot.y + 42, 62);
    text(ctx, '…', slot.x + slot.w / 2, slot.y + 86, 18, '#ffffff', 'center');
  } else if (state.item) {
    const pulse = 1 + Math.sin(time * 5) * 0.05;
    drawItemIcon(ctx, state.item, slot.x + slot.w / 2, slot.y + 42, 62 * pulse);
    text(ctx, ITEMS[state.item].label.split(' ')[0].toUpperCase(), slot.x + slot.w / 2, slot.y + 86, 14, '#aef7ec', 'center');
  } else {
    text(ctx, 'ITEM', slot.x + slot.w / 2, slot.y + 36, 16, 'rgba(255,255,255,0.55)', 'center');
    text(ctx, 'grab a ?', slot.x + slot.w / 2, slot.y + 62, 14, 'rgba(255,255,255,0.55)', 'center');
    text(ctx, 'crate', slot.x + slot.w / 2, slot.y + 82, 14, 'rgba(255,255,255,0.55)', 'center');
  }
  // Active effects.
  let effectY = slot.y - 34;
  if (state.shield > 0) {
    pill(ctx, slot.x, effectY, 104, 28, 'rgba(70,150,255,0.75)');
    text(ctx, `🫧 ${Math.ceil(state.shield)}s`, slot.x + 52, effectY + 15, 15, '#ffffff', 'center');
    effectY -= 34;
  }
  if (state.magnet > 0) {
    pill(ctx, slot.x, effectY, 104, 28, 'rgba(217,59,59,0.8)');
    text(ctx, `🧲 ${Math.ceil(state.magnet)}s`, slot.x + 52, effectY + 15, 15, '#ffffff', 'center');
  }

  // Speed, bottom right.
  const kmh = Math.round(state.player.speed / MAX_SPEED * 148);
  pill(ctx, VIEW_W - 196, 356, 176, 66, 'rgba(16,14,36,0.62)');
  text(ctx, `${kmh}`, VIEW_W - 176, 382, 38, state.boost > 0 ? '#37e0c8' : '#ffffff');
  text(ctx, 'km/h', VIEW_W - 104, 390, 16, 'rgba(255,255,255,0.8)');
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, VIEW_W - 180, 406, 144, 8, 4);
  ctx.fill();
  ctx.fillStyle = state.boost > 0 ? '#37e0c8' : '#ffb02e';
  roundRect(ctx, VIEW_W - 180, 406, 144 * clamp(state.player.speed / (MAX_SPEED * 1.42), 0, 1), 8, 4);
  ctx.fill();

  // Drift charge.
  if (state.drift.active) {
    const charge = clamp(state.drift.charge / 1.35, 0, 1);
    pill(ctx, VIEW_W / 2 - 110, 428, 220, 26, 'rgba(16,14,36,0.62)');
    ctx.fillStyle = charge >= 1 ? '#37e0c8' : charge > 0.4 ? '#ffd23e' : '#ff9a3d';
    roundRect(ctx, VIEW_W / 2 - 102, 435, 204 * charge, 12, 6);
    ctx.fill();
    text(ctx, charge >= 1 ? 'TURBO READY — RELEASE!' : 'DRIFTING…', VIEW_W / 2, 441, 13, '#26262f', 'center', 900);
  }

  // Touch / mouse buttons.
  const labels = { left: '◀', right: '▶', item: 'ITEM', gas: 'GAS' };
  for (const [key, rect] of Object.entries(RACE_BUTTONS)) {
    ctx.fillStyle = 'rgba(16,14,36,0.45)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
    ctx.stroke();
    text(ctx, labels[key], rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, key === 'left' || key === 'right' ? 26 : 15, '#ffffff', 'center', 900);
  }

  // Centre message.
  if (state.message) {
    const alpha = clamp(state.message.ttl / 0.5, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.font = '900 44px "Trebuchet MS", Verdana, sans-serif';
    const tw = ctx.measureText(state.message.text).width;
    pill(ctx, VIEW_W / 2 - tw / 2 - 30, 92, tw + 60, state.message.sub ? 84 : 64, 'rgba(16,14,36,0.66)');
    text(ctx, state.message.text, VIEW_W / 2, 126, 44, '#ffd23e', 'center', 900);
    if (state.message.sub) text(ctx, state.message.sub, VIEW_W / 2, 158, 17, '#ffffff', 'center', 700);
    ctx.globalAlpha = 1;
  }
  if (state.zapWarning > 0 && Math.floor(time * 8) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255,210,62,0.9)';
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, VIEW_W - 8, VIEW_H - 8);
  }
}

// ------------------------------------------------------------------- screens
export function drawScene(ctx, state, time, opts = {}) {
  ctx.save();
  if (opts.offsetX) ctx.translate(opts.offsetX, 0);
  if (state.shake > 0 && state.phase === 'racing')
    ctx.translate((Math.random() - 0.5) * state.shake * 7, (Math.random() - 0.5) * state.shake * 5);
  drawSky(ctx, state, time);
  drawRoad(ctx, state, time);

  // Lightning effects toward zapped rivals.
  for (const effect of state.effects) {
    if (effect.type !== 'lightning' || effect.rival.screenX === undefined) continue;
    const x2 = effect.rival.screenX, y2 = effect.rival.screenY;
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#ffd23e';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    let lx = VIEW_W / 2, ly = 430;
    ctx.moveTo(lx, ly);
    for (let i = 1; i <= 5; i++) {
      lx = lerp(VIEW_W / 2, x2, i / 5) + (i < 5 ? (Math.random() - 0.5) * 46 : 0);
      ly = lerp(430, y2, i / 5);
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // The player's kart, big at the bottom centre.
  if (!opts.hidePlayer) {
    const p = state.player;
    const bounce = state.phase === 'racing'
      ? Math.sin(time * 26) * clamp(p.speed / MAX_SPEED, 0, 1) * (p.offroad ? 4.5 : 1.6)
      : Math.sin(time * 7) * 1.2;
    const kartW = opts.playerWidth || 232;
    const kartX = VIEW_W / 2 + p.steerVisual * 20;
    const kartY = (opts.playerY || 508) + bounce;
    const driftAngle = state.drift.active ? state.drift.dir * 0.22 : p.steerVisual * 0.07;
    const angle = p.spin > 0 ? p.spinAngle * Math.PI / 180 : driftAngle;
    drawKart(ctx, kartX, kartY, kartW, p.racer, {
      plate: '1',
      angle,
      boost: state.boost > 0 && state.phase === 'racing',
    });
    if (state.shield > 0) {
      ctx.fillStyle = 'rgba(140,220,255,0.2)';
      ctx.strokeStyle = 'rgba(190,240,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(kartX, kartY - kartW * 0.42, kartW * 0.62, kartW * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(kartX - kartW * 0.3, kartY - kartW * 0.72, kartW * 0.13, kartW * 0.07, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.magnet > 0) {
      ctx.strokeStyle = `rgba(255,210,62,${0.35 + 0.3 * Math.sin(time * 7)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(kartX, kartY - kartW * 0.3, kartW * (0.78 + 0.08 * Math.sin(time * 7)), kartW * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Particles.
  for (const particle of state.particles) {
    ctx.globalAlpha = clamp(particle.life, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size * 0.72);
  }
  ctx.globalAlpha = 1;

  // Boost speed lines.
  if (state.boost > 0 && state.phase === 'racing') {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const y = 60 + ((i * 83 + time * 900) % 420);
      const x = VIEW_W / 2 + side * (300 + (i * 37) % 150);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * 34, y + 52);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawCountdown(ctx, state) {
  const count = Math.ceil(state.countdown);
  const label = count > 0 ? String(count) : 'GO!';
  ctx.fillStyle = 'rgba(10,8,28,0.28)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Start lights.
  for (let i = 0; i < 3; i++) {
    const lit = count <= 3 - i;
    ctx.fillStyle = '#26262f';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 64 + i * 64, 108, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lit ? (count === 0 ? '#3fae4a' : '#e63b3b') : '#4a4a58';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 64 + i * 64, 108, 21, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, label, VIEW_W / 2 + 3, 243, 128, 'rgba(20,10,30,0.55)', 'center', 900);
  text(ctx, label, VIEW_W / 2, 238, 128, count === 0 ? '#7be382' : '#ffd23e', 'center', 900);
  text(ctx, 'Hold ↑ / W for a rocket start!', VIEW_W / 2, 330, 22, '#ffffff', 'center');
}

export function drawTitle(ctx, state, selection, time) {
  drawScene(ctx, state, time, { offsetX: 120, playerWidth: 208, playerY: 502 });
  // Left menu panel.
  const grad = ctx.createLinearGradient(0, 0, 392, 0);
  grad.addColorStop(0, 'rgba(14,12,38,0.95)');
  grad.addColorStop(0.88, 'rgba(14,12,38,0.93)');
  grad.addColorStop(1, 'rgba(14,12,38,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 392, VIEW_H);
  text(ctx, 'EMBERLINE', 30, 52, 47, '#ffd23e', 'left', 900);
  text(ctx, 'GRAND PRIX', 30, 98, 47, '#ffffff', 'left', 900);
  text(ctx, '8 karts · 3 laps · items, drifts & one brave shortcut', 30, 132, 14.5, '#bfe3ff');
  text(ctx, 'CHOOSE YOUR CIRCUIT', 30, 172, 15, '#37e0c8', 'left', 900);

  TRACKS.forEach((track, i) => {
    const rect = i === 0 ? TITLE_BUTTONS.track0 : TITLE_BUTTONS.track1;
    const selected = selection.trackIndex === i;
    ctx.fillStyle = selected ? 'rgba(55,224,200,0.22)' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? '#37e0c8' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = selected ? 3.5 : 2;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.stroke();
    text(ctx, `${i === 0 ? '🌅' : '🌙'} ${track.name}`, rect.x + 16, rect.y + 22, 21, '#ffffff');
    text(ctx, track.tagline, rect.x + 16, rect.y + 46, 12.5, 'rgba(255,255,255,0.78)');
  });

  ['rookie', 'pro'].forEach((id, i) => {
    const rect = TITLE_BUTTONS[id];
    const selected = selection.difficultyIndex === i;
    ctx.fillStyle = selected ? '#ffb02e' : 'rgba(255,255,255,0.1)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    text(ctx, id === 'rookie' ? '🌱 Rookie' : '🔥 Pro', rect.x + rect.w / 2, rect.y + 19, 17,
      selected ? '#26262f' : '#ffffff', 'center', 900);
  });

  const start = TITLE_BUTTONS.start;
  const pulse = 1 + Math.sin(time * 4) * 0.012;
  ctx.save();
  ctx.translate(start.x + start.w / 2, start.y + start.h / 2);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e63b3b';
  roundRect(ctx, -start.w / 2, -start.h / 2, start.w, start.h, 16);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, -start.w / 2, -start.h / 2, start.w, start.h / 2, 16);
  ctx.fill();
  text(ctx, '🏁  START RACE', 0, 2, 26, '#ffffff', 'center', 900);
  ctx.restore();

  text(ctx, '←→ / A D steer · ↑ gas · ↓ brake', 30, 468, 14.5, 'rgba(255,255,255,0.88)');
  text(ctx, 'SHIFT drift (release for boost) · SPACE item', 30, 492, 14.5, 'rgba(255,255,255,0.88)');
  text(ctx, 'P pause · M mute · mouse & touch work too', 30, 516, 14.5, 'rgba(255,255,255,0.88)');
}

export function drawResults(ctx, state, time) {
  drawScene(ctx, state, time, { hidePlayer: true });
  ctx.fillStyle = 'rgba(12,10,34,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const place = state.finishPlace || 8;
  const headline = place === 1 ? '🏆 YOU WIN!' : place <= 3 ? `🏆 ${ordinal(place)} — PODIUM!` : `FINISH — ${ordinal(place)}`;
  text(ctx, headline, 288, 66, 52, '#ffd23e', 'center', 900);
  text(ctx, `${state.track.def.name} · ${state.difficulty.label} · best lap ${state.bestLap ? formatTime(state.bestLap) : '—'} · ${state.coins} coins`,
    288, 106, 17, '#ffffff', 'center');

  // Podium with the top three karts.
  const rows = state.standings || [];
  const podium = [
    { row: rows[1], x: 150, h: 74, label: '2nd' },
    { row: rows[0], x: 288, h: 118, label: '1st' },
    { row: rows[2], x: 426, h: 52, label: '3rd' },
  ];
  for (const step of podium) {
    if (!step.row) continue;
    const baseY = 452;
    ctx.fillStyle = step.label === '1st' ? '#c9922e' : step.label === '2nd' ? '#8a93a5' : '#a86a42';
    roundRect(ctx, step.x - 62, baseY - step.h, 124, step.h, 8);
    ctx.fill();
    text(ctx, step.label, step.x, baseY - step.h / 2, 30, '#ffffff', 'center', 900);
    drawKart(ctx, step.x, baseY - step.h - 6, step.label === '1st' ? 168 : 138, step.row.racer, {
      plate: step.row.you ? '1' : '★',
    });
    text(ctx, step.row.you ? 'YOU' : step.row.racer.name, step.x, baseY - step.h - (step.label === '1st' ? 196 : 166),
      19, '#ffffff', 'center', 900);
  }

  // Full standings table.
  const table = { x: 556, y: 128, w: 376, rowH: 38 };
  ctx.fillStyle = 'rgba(16,14,36,0.82)';
  roundRect(ctx, table.x, table.y, table.w, table.rowH * 8 + 18, 16);
  ctx.fill();
  rows.forEach((row, i) => {
    const y = table.y + 28 + i * table.rowH;
    if (row.you) {
      ctx.fillStyle = 'rgba(55,224,200,0.25)';
      roundRect(ctx, table.x + 8, y - 16, table.w - 16, 32, 9);
      ctx.fill();
    }
    text(ctx, ordinal(i + 1), table.x + 24, y, 19, i === 0 ? '#ffd23e' : '#ffffff');
    ctx.fillStyle = row.racer.body;
    ctx.beginPath();
    ctx.arc(table.x + 92, y, 10, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, row.you ? 'You' : row.racer.name, table.x + 114, y, 19, '#ffffff');
    text(ctx, formatTime(row.time), table.x + table.w - 22, y, 18, '#ffe9a8', 'right');
  });

  for (const [key, label] of [['again', '↻ Race again'], ['menu', 'Change track']]) {
    const rect = RESULT_BUTTONS[key];
    ctx.fillStyle = key === 'again' ? '#e63b3b' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13);
    ctx.fill();
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 18, '#ffffff', 'center', 900);
  }
  text(ctx, 'ENTER races again · ESC returns to the menu', 288, 508, 15, 'rgba(255,255,255,0.9)', 'center');
}

export function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(12,10,34,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '⏸ PAUSED', VIEW_W / 2, 208, 54, '#ffffff', 'center', 900);
  text(ctx, `${state.track.def.name} · lap ${state.lap}/${TOTAL_LAPS} · ${ordinal(state.position)} of 8`,
    VIEW_W / 2, 262, 20, '#ffe9a8', 'center');
  text(ctx, 'P / ESC resume · R restart race · Q quit to menu', VIEW_W / 2, 306, 18, '#ffffff', 'center');
}

export { drawHUD };
