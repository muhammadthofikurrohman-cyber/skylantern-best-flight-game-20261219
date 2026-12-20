// Canvas2D instruments: speed and altitude tapes, heading compass, throttle
// and fuel bars, a minimap with the ring course, and big readable banners.
// Sized from the viewport so the HUD stays legible shrunk to a contact sheet.

import { COURSE, TUNING } from './config.js';
import { clamp, headingDeg } from './math3d.js';

const INK = '#fff7e8';
const DIM = 'rgba(255,247,232,0.72)';
const PANEL = 'rgba(24,16,38,0.72)'; // opaque enough that dawn cloud never bleeds through
const GOLD = '#ffc233';
const TEAL = '#2ee6c8';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,194,51,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(canvas, flight, ui) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth, H = window.innerHeight;
  if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
    canvas.width = W * dpr; canvas.height = H * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const u = clamp(Math.min(W, H) / 720, 0.62, 1.25); // HUD scale unit

  drawTopBar(ctx, W, flight, ui, u);
  drawCompass(ctx, W, flight, u);
  drawTape(ctx, 26 * u, H / 2, flight.speed * 3.6, 'KM/H', 40, u, flight.stall ? '#ff5a4e' : TEAL);
  drawTape(ctx, W - 26 * u, H / 2, Math.max(0, flight.pos[1] - 7), 'ALT M', 50, u, GOLD, true);
  drawThrottleFuel(ctx, H, flight, u);
  drawMinimap(ctx, W, H, flight, u);
  drawRingLabels(ctx, W, H, flight, ui, u);
  drawReticle(ctx, W, H, flight, u);
  if (!ui.title) {
    // Control hints on a dark pill at >=14 px so they survive bright terrain.
    const hint = 'ARROWS pitch/bank · W/S throttle · B drop mail · C camera · R restart';
    ctx.font = `600 ${15 * u}px system-ui, sans-serif`;
    const hw = ctx.measureText(hint).width + 36 * u;
    panel(ctx, W / 2 - hw / 2, H - 118 * u, hw, 28 * u, 14 * u);
    text(ctx, hint, W / 2, H - 103 * u, 15 * u, INK, 'center', 600);
  }
  if (ui.popup) {
    // Score popup floating above the reticle after threading a ring.
    text(ctx, ui.popup, W / 2, H * 0.36, 44 * u, GOLD, 'center', 800);
    text(ctx, 'RING CLEAR', W / 2, H * 0.36 + 36 * u, 17 * u, TEAL, 'center', 800);
  }
  if (ui.banner) drawBanner(ctx, W, H, ui.banner, u);
  if (flight.stall && flight.state === 'flying') {
    text(ctx, 'STALL — NOSE DOWN, ADD POWER', W / 2, H * 0.68, 26 * u, '#ff5a4e', 'center', 800);
  }
  if (ui.title) drawTitle(ctx, W, H, u);
  if (ui.help) drawHelp(ctx, W, H, u);
  if (flight.state !== 'flying') drawEndCard(ctx, W, H, flight, u);
}

function drawTopBar(ctx, W, flight, ui, u) {
  panel(ctx, 18 * u, 16 * u, 330 * u, 64 * u);
  text(ctx, 'SKYLANTERN', 36 * u, 38 * u, 25 * u, GOLD, 'left', 800);
  text(ctx, 'COURIER · RINGS · MAIL DROPS · THERMALS', 36 * u, 63 * u, 14 * u, DIM, 'left', 600);
  const mins = Math.floor(flight.time / 60), secs = Math.floor(flight.time % 60);
  panel(ctx, W - 348 * u, 16 * u, 330 * u, 64 * u);
  text(ctx, `SCORE ${flight.score}`, W - 36 * u, 38 * u, 25 * u, INK, 'right', 800);
  text(ctx, `TIME ${mins}:${String(secs).padStart(2, '0')}  RINGS ${Math.min(flight.ring, 8)}/8  MAIL ${flight.delivered || 0}/3`,
    W - 36 * u, 63 * u, 16 * u, DIM, 'right', 600);
  if (ui.cameraLabel) {
    text(ctx, ui.cameraLabel, W / 2, 30 * u, 15 * u, DIM, 'center', 600);
  }
}

function drawCompass(ctx, W, flight, u) {
  const w = 380 * u, x = W / 2 - w / 2, y = 52 * u;
  panel(ctx, x, y, w, 44 * u);
  const hdg = headingDeg(flight.yaw);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, 44 * u, 12); ctx.clip();
  for (let d = -60; d <= 60; d += 15) {
    const degMark = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const px = W / 2 + (degMark - hdg + 540) % 360 - 180 > 180
      ? W / 2 + (((degMark - hdg) % 360 + 540) % 360 - 180) * (w / 130)
      : W / 2 + (((degMark - hdg) % 360 + 540) % 360 - 180) * (w / 130);
    const label = degMark === 0 ? 'N' : degMark === 90 ? 'E' : degMark === 180 ? 'S' : degMark === 270 ? 'W'
      : degMark % 30 === 0 ? String(degMark / 10) : '·';
    text(ctx, label, px, y + 22 * u, (degMark % 90 === 0 ? 20 : 15) * u,
      degMark % 90 === 0 ? GOLD : DIM, 'center', 700);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8 * u, y + 2 * u); ctx.lineTo(W / 2 + 8 * u, y + 2 * u); ctx.lineTo(W / 2, y + 13 * u);
  ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
  text(ctx, `${String(Math.round(hdg) % 360).padStart(3, '0')}°`, W / 2, y + 62 * u, 19 * u, INK, 'center', 800);
  // Crosswind chip: live gust strength so the pilot can crab the approach.
  const windKt = Math.round(Math.hypot(flight.wind?.[0] || 0, flight.wind?.[1] || 0) * 1.94);
  if (windKt > 0) {
    const label = `WIND ${windKt} KT`;
    ctx.font = `700 ${13 * u}px system-ui, sans-serif`;
    const cw = ctx.measureText(label).width + 24 * u;
    panel(ctx, W / 2 - cw / 2, y + 72 * u, cw, 24 * u, 12 * u);
    text(ctx, label, W / 2, y + 88 * u, 13 * u, TEAL, 'center', 700);
    // Courier + thermal chips flank the wind readout: crates remaining
    // (B to drop) and live lift when riding a thermal column.
    const cargo = `MAIL ${flight.cargoLeft ?? 3} · B DROP`;
    ctx.font = `700 ${13 * u}px system-ui, sans-serif`;
    const kw = ctx.measureText(cargo).width + 24 * u;
    panel(ctx, W / 2 - cw / 2 - kw - 8 * u, y + 72 * u, kw, 24 * u, 12 * u);
    text(ctx, cargo, W / 2 - cw / 2 - kw / 2 - 8 * u, y + 88 * u, 13 * u, GOLD, 'center', 700);
    if (flight.inThermal) {
      const lift = `THERMAL +${flight.thermalLift.toFixed(1)} M/S`;
      const lw = ctx.measureText(lift).width + 24 * u;
      panel(ctx, W / 2 + cw / 2 + 8 * u, y + 72 * u, lw, 24 * u, 12 * u);
      text(ctx, lift, W / 2 + cw / 2 + 8 * u + lw / 2, y + 88 * u, 13 * u, '#ffb35c', 'center', 700);
    }
  }
}

function drawTape(ctx, x, cy, value, label, step, u, color, right = false) {
  const w = 86 * u, h = 248 * u; // bottom clears the minimap by >=12 px
  const px = right ? x - w : x;
  panel(ctx, px, cy - h / 2, w, h);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(px, cy - h / 2, w, h, 12); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let d = -3; d <= 3; d++) {
    const v = base + d * step;
    if (v < 0) continue;
    const py = cy - (v - value) * (h / (step * 7));
    // Hide labels the value box would cover: within +-20 of the reading,
    // or close enough on screen that the box edge clips the text.
    if (Math.abs(v - value) <= 20 || Math.abs(py - cy) < 30 * u) continue;
    if (py < cy - h / 2 + 14 * u || py > cy + h / 2 - 14 * u) continue; // no half-clipped end labels
    text(ctx, String(Math.round(v)), px + w / 2, py, 17 * u, DIM, 'center', 600);
    ctx.fillStyle = DIM;
    ctx.fillRect(right ? px + 6 * u : px + w - 16 * u, py - 1, 10 * u, 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(px + 4 * u, cy - 24 * u, w - 8 * u, 48 * u, 8);
  ctx.fillStyle = 'rgba(10,8,20,0.85)'; ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, String(Math.round(value)), px + w / 2, cy - 6 * u, 27 * u, color, 'center', 800);
  text(ctx, label, px + w / 2, cy + 15 * u, 13 * u, DIM, 'center', 700);
}

function drawThrottleFuel(ctx, H, flight, u) {
  const x = 26 * u, y = H - 118 * u, w = 220 * u;
  panel(ctx, x, y, w, 92 * u);
  text(ctx, 'THROTTLE', x + 16 * u, y + 22 * u, 14 * u, DIM, 'left', 700);
  text(ctx, `${Math.round(flight.throttle * 100)}%`, x + w - 16 * u, y + 22 * u, 17 * u, TEAL, 'right', 800);
  bar(ctx, x + 16 * u, y + 36 * u, w - 32 * u, 12 * u, flight.throttle, TEAL);
  text(ctx, 'FUEL', x + 16 * u, y + 64 * u, 14 * u, DIM, 'left', 700);
  const fuelFrac = flight.fuel / TUNING.fuelSeconds;
  text(ctx, `${Math.ceil(flight.fuel)}s`, x + w - 16 * u, y + 64 * u, 17 * u,
    fuelFrac < 0.18 ? '#ff5a4e' : GOLD, 'right', 800);
  bar(ctx, x + 16 * u, y + 78 * u, w - 32 * u, 9 * u, fuelFrac, fuelFrac < 0.18 ? '#ff5a4e' : GOLD);
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,247,232,0.18)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
  ctx.fillStyle = color; ctx.fill();
}

function drawMinimap(ctx, W, H, flight, u) {
  const size = 196 * u, x = W - size - 26 * u, y = H - size - 26 * u;
  panel(ctx, x, y, size, size, 16);
  const map = (wx, wz) => [x + size / 2 + (wx / 1250) * size / 2, y + size / 2 + (wz / 1250) * size / 2];
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size * 0.40, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(46,140,90,0.5)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,194,51,0.5)'; ctx.stroke();
  const [rx, ry] = map(COURSE.runway.x, COURSE.runway.z);
  ctx.fillStyle = INK;
  ctx.fillRect(rx - 3 * u, ry - 14 * u, 6 * u, 28 * u);
  COURSE.rings.forEach((r, i) => {
    const [px, py] = map(r.x, r.z);
    ctx.beginPath(); ctx.arc(px, py, (i === flight.ring ? 8 : 5.5) * u, 0, Math.PI * 2);
    ctx.fillStyle = i < flight.ring ? '#59f28c' : i === flight.ring ? GOLD : 'rgba(255,247,232,0.65)';
    ctx.fill();
    text(ctx, String(i + 1), px, py + 0.5, 10 * u, '#241a30', 'center', 800);
  });
  const [px, py] = map(flight.pos[0], flight.pos[2]);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(flight.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -11 * u); ctx.lineTo(7 * u, 8 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-7 * u, 8 * u);
  ctx.closePath(); ctx.fillStyle = '#ff5a4e'; ctx.fill();
  ctx.restore();
  text(ctx, 'COURSE', x + size / 2, y + 16 * u, 13 * u, DIM, 'center', 700);
}

// Ring labels projected onto the hoops themselves: the active ring carries
// "RING n · dist m" just above it; the next three recede numbered and dimmer.
function drawRingLabels(ctx, W, H, flight, ui, u) {
  if (!ui.viewProj) return;
  const m = ui.viewProj;
  const project = (x, y, z) => {
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0) return null;
    return [(cx / cw * 0.5 + 0.5) * W, (0.5 - cy / cw * 0.5) * H];
  };
  for (let ahead = 3; ahead >= 0; ahead--) {
    const i = flight.ring + ahead;
    if (i >= COURSE.rings.length) continue;
    const r = COURSE.rings[i];
    const top = project(r.x, r.y + r.r + 4, r.z);
    if (!top || top[0] < -80 || top[0] > W + 80 || top[1] < -40 || top[1] > H + 40) continue;
    const dist = Math.round(Math.hypot(r.x - flight.pos[0], r.z - flight.pos[2]));
    if (ahead === 0) {
      const label = `RING ${i + 1} · ${dist} m`;
      ctx.font = `800 ${19 * u}px system-ui, sans-serif`;
      const w = ctx.measureText(label).width + 28 * u;
      panel(ctx, top[0] - w / 2, top[1] - 34 * u, w, 32 * u, 16 * u);
      text(ctx, label, top[0], top[1] - 17 * u, 19 * u, GOLD, 'center', 800);
    } else {
      const alpha = [0, 0.85, 0.65, 0.5][ahead];
      ctx.beginPath();
      ctx.arc(top[0], top[1] - 14 * u, 13 * u, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(24,16,38,${0.45 * alpha + 0.35})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255,194,51,${alpha})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(ctx, String(i + 1), top[0], top[1] - 13 * u, 15 * u,
        `rgba(255,247,232,${alpha})`, 'center', 800);
    }
  }
}

function drawReticle(ctx, W, H, flight, u) {
  const cx = W / 2, cy = H / 2;
  ctx.strokeStyle = 'rgba(255,247,232,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 17 * u, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34 * u, cy); ctx.lineTo(cx - 22 * u, cy);
  ctx.moveTo(cx + 22 * u, cy); ctx.lineTo(cx + 34 * u, cy);
  ctx.stroke();
  // Arrow toward the next ring relative to the nose.
  const target = flight.ring < COURSE.rings.length ? COURSE.rings[flight.ring] : COURSE.runway;
  const bearing = Math.atan2(target.x - flight.pos[0], -(target.z - flight.pos[2]));
  let rel = bearing - flight.yaw;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  ctx.save();
  ctx.translate(cx, cy - 64 * u); ctx.rotate(rel);
  ctx.beginPath();
  ctx.moveTo(0, -13 * u); ctx.lineTo(9 * u, 8 * u); ctx.lineTo(-9 * u, 8 * u);
  ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
  ctx.restore();
  // Artificial horizon: wing bars parallel to the real horizon, rolling
  // with the aircraft and sinking as the nose rises, with small pitch
  // ticks above and below. The bars start clear of the reticle ring so
  // they never strike through the gold hoop ahead.
  ctx.save();
  ctx.translate(cx, cy + clamp(flight.pitch, -0.35, 0.35) * 120 * u);
  ctx.rotate(-flight.roll);
  ctx.strokeStyle = 'rgba(46,230,200,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-150 * u, 0); ctx.lineTo(-88 * u, 0);
  ctx.moveTo(88 * u, 0); ctx.lineTo(150 * u, 0);
  // Inner end ticks drop toward the ground side of the horizon.
  ctx.moveTo(-88 * u, 0); ctx.lineTo(-88 * u, 10 * u);
  ctx.moveTo(88 * u, 0); ctx.lineTo(88 * u, 10 * u);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(46,230,200,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const dy of [-22, 22]) {
    ctx.moveTo(-128 * u, dy * u); ctx.lineTo(-110 * u, dy * u);
    ctx.moveTo(110 * u, dy * u); ctx.lineTo(128 * u, dy * u);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBanner(ctx, W, H, banner, u) {
  ctx.font = `800 ${22 * u}px system-ui, sans-serif`;
  const w = ctx.measureText(banner).width + 56 * u;
  panel(ctx, W / 2 - w / 2, H - 86 * u, w, 48 * u, 24 * u);
  text(ctx, banner, W / 2, H - 61 * u, 22 * u, GOLD, 'center', 800);
}

function drawTitle(ctx, W, H, u) {
  ctx.fillStyle = 'rgba(20,12,34,0.38)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'SKYLANTERN', W / 2, H * 0.30, 76 * u, GOLD, 'center', 800);
  text(ctx, 'D A W N   R I N G   R U N', W / 2, H * 0.30 + 58 * u, 26 * u, INK, 'center', 700);
  text(ctx, 'Fly the 8 gold rings in order, then land on the strip before the fuel runs dry.',
    W / 2, H * 0.30 + 104 * u, 21 * u, DIM, 'center', 600);
  panel(ctx, W / 2 - 300 * u, H * 0.58, 600 * u, 118 * u, 16);
  text(ctx, '↑ ↓  pitch      ← →  bank      A / D  rudder', W / 2, H * 0.58 + 32 * u, 20 * u, INK, 'center', 700);
  text(ctx, 'W / S  throttle      C  camera      R  restart      M  sound', W / 2, H * 0.58 + 64 * u, 20 * u, INK, 'center', 700);
  text(ctx, 'PRESS ENTER OR TAP TO FLY', W / 2, H * 0.58 + 96 * u, 20 * u, TEAL, 'center', 800);
}

function drawHelp(ctx, W, H, u) {
  panel(ctx, W / 2 - 320 * u, H / 2 - 170 * u, 640 * u, 340 * u, 18);
  text(ctx, 'HOW TO FLY', W / 2, H / 2 - 128 * u, 30 * u, GOLD, 'center', 800);
  const lines = [
    'Gold ring is next. Rings only count in order, through the hoop.',
    'Bank with ← → to turn; rudder A / D lines up the runway.',
    'W / S works the throttle. Slow + nose-up = stall: lower the nose.',
    'C swaps chase and cockpit cameras. Mouse drag also steers.',
    'Land gently on the strip, wings level, after ring 8 for the bonus.',
    'Fuel burns faster at full throttle. H closes this card.',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, H / 2 - 78 * u + i * 38 * u, 19 * u, INK, 'center', 600));
}

function drawEndCard(ctx, W, H, flight, u) {
  panel(ctx, W / 2 - 330 * u, H * 0.34, 660 * u, 190 * u, 18);
  const title = flight.state === 'finished' ? 'DAWN RUN COMPLETE'
    : flight.state === 'crashed' ? 'THE SKYLANTERN IS DOWN' : 'FLIGHT OVER';
  text(ctx, title, W / 2, H * 0.34 + 44 * u, 34 * u, GOLD, 'center', 800);
  text(ctx, flight.message, W / 2, H * 0.34 + 92 * u, 19 * u, INK, 'center', 600);
  text(ctx, `SCORE ${flight.score}   ·   RINGS ${Math.min(flight.ring, 8)}/8   ·   PRESS R TO FLY AGAIN`,
    W / 2, H * 0.34 + 140 * u, 20 * u, TEAL, 'center', 800);
}
