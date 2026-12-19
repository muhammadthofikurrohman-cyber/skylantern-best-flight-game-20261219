// Procedural dawn island: a radial heightfield with ridges, a flattened
// runway shelf, and vertex colours by height and slope. The same height
// function drives rendering, collision and the landing check, so what the
// pilot sees is exactly what the physics feels.

import { COURSE, PALETTE } from './config.js';
import { clamp, lerp, seededRandom } from './math3d.js';

const R = COURSE.runway;

function ridge(x, z) {
  return (
    Math.sin(x * 0.0042 + 1.7) * Math.cos(z * 0.0036 - 0.6) * 46 +
    Math.sin((x + z) * 0.009) * 18 +
    Math.cos(Math.hypot(x + 380, z + 300) * 0.006) * 30
  );
}

export function terrainHeight(x, z) {
  // West coast pulled in so a turquoise sea channel separates the course
  // from the outer islets; the east shore keeps its broad shelf.
  const d = Math.hypot(x < 0 ? x * 1.28 : x, z) / COURSE.islandRadius;
  const falloff = clamp(1 - d * d, 0, 1);
  let h = -14 + falloff * falloff * 64 + ridge(x, z) * falloff * 0.5;
  // A shoulder for the western ridge the ring course banks around.
  const west = Math.exp(-(((x + 430) / 200) ** 2 + ((z - 60) / 420) ** 2));
  h += west * 38;
  // Satellite islands so the course reads as an archipelago, not one blob:
  // a cratered volcano cone to the north, a low islet south-west of the
  // strip, and two outer islands for depth on the far legs.
  const satellites = [
    { x: 220, z: -560, r: 400, h: 345, volcano: true },
    { x: -150, z: -1150, r: 300, h: 72 },
    { x: -260, z: 430, r: 250, h: 58 },
    { x: 1080, z: 620, r: 380, h: 125 },
    { x: -1180, z: -420, r: 360, h: 98 },
  ];
  for (const s of satellites) {
    const dist = Math.hypot(x - s.x, z - s.z);
    const t = dist / s.r;
    if (t >= 1) continue;
    let bump = s.volcano
      ? s.h * Math.pow(1 - t, 1.25) - 72 * Math.exp(-((dist / 82) ** 2)) // crater dip
      : s.h * (1 - t * t) * (1 - t * t);
    bump += Math.sin(x * 0.02 + z * 0.013) * 4 * (1 - t);
    h = Math.max(h, -14 + bump);
  }
  // Flatten a shelf for the runway, its apron and the approach corridor.
  // Fully flat along the whole strip so the asphalt is never buried under
  // the heightfield (it was, except near the midpoint).
  const rx = Math.abs(x - R.x);
  const dzStrip = z > R.z + R.length / 2 ? z - (R.z + R.length / 2)
    : z < R.z - R.length / 2 ? (R.z - R.length / 2) - z : 0;
  const shelf = clamp(1 - Math.max(rx / 110, dzStrip / 220), 0, 1);
  const blend = shelf * shelf * (3 - 2 * shelf);
  return lerp(h, R.height, blend);
}

function mixColor(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function terrainColor(x, z, h, slope) {
  if (h < 2) return mixColor([0.98, 0.94, 0.84], PALETTE.waterShallow, clamp((2 - h) / 7, 0, 1)); // foam line
  if (h < 7) return PALETTE.sand;
  let c = mixColor(PALETTE.grass, PALETTE.forest, clamp((h - 18) / 70, 0, 1));
  // Patchwork ground: dry clearings and dark groves break the empty green.
  const patch = Math.sin(x * 0.011 + Math.sin(z * 0.007) * 2.2) * Math.sin(z * 0.009 + Math.cos(x * 0.005) * 1.7);
  if (patch > 0.32) c = mixColor(c, [0.66, 0.63, 0.35], clamp((patch - 0.32) * 0.8, 0, 0.38));
  if (patch < -0.38) c = mixColor(c, [0.13, 0.36, 0.20], clamp((-patch - 0.38) * 0.8, 0, 0.36));
  // Second, finer octave at a rotated angle breaks the repeating blobs
  // into irregular meadow and scrub so no two hillsides pattern alike.
  const fine = Math.sin((x * 0.8 + z * 0.6) * 0.023 + Math.sin(z * 0.013) * 1.6)
    * Math.cos((z * 0.8 - x * 0.6) * 0.019);
  if (fine > 0.45) c = mixColor(c, [0.55, 0.68, 0.30], clamp((fine - 0.45) * 0.7, 0, 0.30));
  if (fine < -0.5) c = mixColor(c, [0.16, 0.40, 0.24], clamp((-fine - 0.5) * 0.7, 0, 0.28));
  const grain = Math.sin(x * 0.021) * Math.sin(z * 0.017) * 0.02;
  c = [c[0] + grain, c[1] + grain, c[2] + grain * 0.6];
  c = mixColor(c, PALETTE.rock, clamp((slope - 0.5) * 1.7, 0, 1));
  c = mixColor(c, PALETTE.snow, clamp((h - 165) / 50, 0, 1));
  // Dawn warmth on east-facing ground.
  const warm = clamp(0.5 + x / 1600, 0, 1) * 0.12;
  return [c[0] + warm, c[1] + warm * 0.35, c[2]];
}

// Builds one static vertex-coloured mesh: island, water, runway, trees,
// village houses with lit windows, lighthouse and clouds. Each vertex is
// [x,y,z, r,g,b, nx,ny,nz]; the renderer shades with a fixed dawn sun.
export function buildWorldMesh() {
  const verts = [];
  const push = (p, c, n = [0, 1, 0]) => verts.push(p[0], p[1], p[2], c[0], c[1], c[2], n[0], n[1], n[2]);
  const tri = (a, b, c, col, n) => { push(a, col, n); push(b, col, n); push(c, col, n); };
  const quad = (a, b, c, d, col, n) => { tri(a, b, c, col, n); tri(a, c, d, col, n); };

  // Island grid.
  const N = 140, S = COURSE.worldSize;
  const step = S / N;
  const heights = [];
  for (let j = 0; j <= N; j++) {
    heights.push([]);
    for (let i = 0; i <= N; i++) {
      heights[j].push(terrainHeight(-S / 2 + i * step, -S / 2 + j * step));
    }
  }
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x0 = -S / 2 + i * step, z0 = -S / 2 + j * step;
      const x1 = x0 + step, z1 = z0 + step;
      const h00 = heights[j][i], h10 = heights[j][i + 1], h01 = heights[j + 1][i], h11 = heights[j + 1][i + 1];
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      const col = terrainColor(x0 + step / 2, z0 + step / 2, (h00 + h11) / 2, slope);
      const n = normalOf([x0, h00, z0], [x1, h10, z0], [x0, h01, z1]);
      tri([x0, h00, z0], [x0, h01, z1], [x1, h10, z0], col, n);
      tri([x1, h10, z0], [x0, h01, z1], [x1, h11, z1], col, n);
    }
  }

  // Water: fine depth bands, turquoise in the shallows to deep teal
  // offshore, with a broken sun-glitter lane toward the east and a pale
  // foam fringe where the sea meets each island's shore ring.
  const seg = 96;
  const bandEdges = [0, 620, 780, 940, 1150, 1420, 1750, 2200, 3000, 4200];
  for (let b = 0; b < bandEdges.length - 1; b++) {
    const r0 = bandEdges[b], r1 = bandEdges[b + 1];
    const depth = clamp((r0 - 560) / 1500, 0, 1);
    const c = mixColor(PALETTE.waterShallow, PALETTE.waterDeep, depth);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      // Glitter breaks into sparkle cells instead of one flat lane.
      const sparkle = Math.sin(i * 12.9898 + b * 78.233) * 43758.5453;
      const cell = sparkle - Math.floor(sparkle);
      const glitter = Math.cos(a0) > 0.45 && r0 >= 620 && cell > 0.45
        ? mixColor(c, [1.0, 0.74, 0.44], 0.10 + cell * 0.14) : c;
      quad(
        [Math.cos(a0) * r0, 0, Math.sin(a0) * r0], [Math.cos(a0) * r1, 0, Math.sin(a0) * r1],
        [Math.cos(a1) * r1, 0, Math.sin(a1) * r1], [Math.cos(a1) * r0, 0, Math.sin(a1) * r0], glitter,
      );
    }
  }
  // Foam fringe: broken pale arcs hugging the main island and satellites.
  const foam = [0.78, 0.92, 0.88]; // softened toward turquoise, not paint
  const shores = [[0, 0, 905], [220, -560, 392], [-150, -1150, 292], [-260, 430, 244],
    [1080, 620, 372], [-1180, -420, 352]];
  for (const [sx, sz, sr] of shores) {
    for (let i = 0; i < 72; i++) {
      if ((i * 7 + Math.floor(sr)) % 5 === 0) continue; // broken, not a ring road
      const a0 = (i / 72) * Math.PI * 2, a1 = ((i + 0.55) / 72) * Math.PI * 2;
      const wob = Math.sin(i * 2.7 + sr) * 14;
      quad(
        [sx + Math.cos(a0) * (sr + wob), 0.35, sz + Math.sin(a0) * (sr + wob)],
        [sx + Math.cos(a0) * (sr + 13 + wob), 0.35, sz + Math.sin(a0) * (sr + 13 + wob)],
        [sx + Math.cos(a1) * (sr + 13 + wob), 0.35, sz + Math.sin(a1) * (sr + 13 + wob)],
        [sx + Math.cos(a1) * (sr + wob), 0.35, sz + Math.sin(a1) * (sr + wob)], foam,
      );
    }
  }

  buildRunway(quad, tri);
  buildTrees(tri, quad);
  buildVillage(quad, tri);
  buildLandmarks(tri, quad);
  buildClouds(tri);
  return new Float32Array(verts);
}

function normalOf(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;
  return ny < 0 ? [-nx, -ny, -nz] : [nx, ny, nz];
}

function buildRunway(quad, tri) {
  const { x, z, length, width, height } = R;
  const y = height + 0.25, hw = width / 2, hl = length / 2;
  const asphalt = [0.16, 0.16, 0.19], paint = [0.96, 0.94, 0.88], amber = [1.0, 0.72, 0.25];
  quad([x - hw, y, z - hl], [x - hw, y, z + hl], [x + hw, y, z + hl], [x + hw, y, z - hl], asphalt);
  // Threshold bars and centreline dashes the pilot aims for.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const bx = x + i * 3.2;
    quad([bx - 0.9, y + 0.06, z + hl - 16], [bx - 0.9, y + 0.06, z + hl - 4],
      [bx + 0.9, y + 0.06, z + hl - 4], [bx + 0.9, y + 0.06, z + hl - 16], paint);
  }
  for (let d = -hl + 24; d < hl - 20; d += 22) {
    quad([x - 0.7, y + 0.06, z + d], [x - 0.7, y + 0.06, z + d + 11],
      [x + 0.7, y + 0.06, z + d + 11], [x + 0.7, y + 0.06, z + d], paint);
  }
  // Edge lights: small amber posts glowing in the dawn.
  for (let d = -hl; d <= hl; d += 26) {
    for (const side of [-1, 1]) {
      const lx = x + side * (hw + 2.5), lz = z + d;
      quad([lx - 0.5, y, lz - 0.5], [lx - 0.5, y + 1.6, lz - 0.5],
        [lx + 0.5, y + 1.6, lz - 0.5], [lx + 0.5, y, lz - 0.5], amber);
    }
  }
  // Windsock pole beside the threshold.
  tri([x + hw + 9, y, z + hl - 8], [x + hw + 9.6, y, z + hl - 8], [x + hw + 9.3, y + 9, z + hl - 8], paint);
  tri([x + hw + 9.3, y + 9, z + hl - 8], [x + hw + 15, y + 8.2, z + hl - 8], [x + hw + 9.3, y + 7.6, z + hl - 8], [0.95, 0.45, 0.15]);
}

function buildTrees(tri, quad) {
  // Palms, not pines: leaning trunks with drooping frond fans, clustered on
  // every island's low ground and beaches.
  const rand = seededRandom(1907);
  const trunk = [0.42, 0.30, 0.18];
  const centres = [[0, 0, 880], [220, -560, 350], [-150, -1150, 260], [-260, 430, 210], [1080, 620, 320], [-1180, -420, 300]];
  let planted = 0;
  for (let tries = 0; tries < 5200 && planted < 760; tries++) {
    const c = centres[Math.floor(rand() * centres.length)];
    const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * c[2];
    const x = c[0] + Math.cos(a) * rr, z = c[1] + Math.sin(a) * rr;
    const h = terrainHeight(x, z);
    if (h < 5 || h > 95) continue;
    if (Math.abs(x - R.x) < 70 && Math.abs(z - R.z) < R.length / 2 + 60) continue;
    const s = 4.5 + rand() * 4.5;
    // One in four is a broadleaf: straight trunk, layered canopy blobs in
    // two greens, so groves vary instead of repeating one palm stamp.
    if (rand() < 0.26) {
      const trunkH = s * 0.85;
      quad([x - 0.4, h, z], [x - 0.28, h + trunkH, z], [x + 0.28, h + trunkH, z], [x + 0.4, h, z], trunk);
      quad([x, h, z - 0.4], [x, h + trunkH, z - 0.28], [x, h + trunkH, z + 0.28], [x, h, z + 0.4], trunk);
      const greens = [[0.14, 0.46, 0.22], [0.22, 0.58, 0.26], [0.34, 0.62, 0.28]];
      for (let blob = 0; blob < 3; blob++) {
        const bx = x + (rand() * 2 - 1) * s * 0.32, bz = z + (rand() * 2 - 1) * s * 0.32;
        const by = h + trunkH + blob * s * 0.30, br = s * (0.62 - blob * 0.13);
        const col = greens[blob % greens.length];
        for (let k = 0; k < 6; k++) {
          const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
          tri([bx, by + br * 0.75, bz],
            [bx + Math.cos(a0) * br, by, bz + Math.sin(a0) * br],
            [bx + Math.cos(a1) * br, by, bz + Math.sin(a1) * br], col);
          tri([bx, by - br * 0.45, bz],
            [bx + Math.cos(a1) * br, by, bz + Math.sin(a1) * br],
            [bx + Math.cos(a0) * br, by, bz + Math.sin(a0) * br], col);
        }
      }
      planted++;
      continue;
    }
    const lean = rand() * Math.PI * 2, leanAmt = 0.12 + rand() * 0.22;
    const topX = x + Math.cos(lean) * s * leanAmt, topZ = z + Math.sin(lean) * s * leanAmt;
    const topY = h + s;
    // Trunk as two crossed leaning quads.
    quad([x - 0.35, h, z], [topX - 0.22, topY, topZ], [topX + 0.22, topY, topZ], [x + 0.35, h, z], trunk);
    quad([x, h, z - 0.35], [topX, topY, topZ - 0.22], [topX, topY, topZ + 0.22], [x, h, z + 0.35], trunk);
    const green = [0.12 + rand() * 0.12, 0.44 + rand() * 0.20, 0.20 + rand() * 0.10];
    const fronds = 7;
    for (let k = 0; k < fronds; k++) {
      const fa = (k / fronds) * Math.PI * 2 + rand() * 0.5;
      const len = s * (0.85 + rand() * 0.4);
      const tipX = topX + Math.cos(fa) * len, tipZ = topZ + Math.sin(fa) * len;
      const tipY = topY + s * 0.18 - len * 0.42; // droop
      const sideX = Math.cos(fa + 1.57) * s * 0.16, sideZ = Math.sin(fa + 1.57) * s * 0.16;
      tri([topX - sideX, topY, topZ - sideZ], [topX + sideX, topY, topZ + sideZ],
        [tipX, tipY, tipZ], green);
      tri([topX, topY + s * 0.12, topZ],
        [topX + Math.cos(fa) * len * 0.55, topY + s * 0.34, topZ + Math.sin(fa) * len * 0.55],
        [tipX, tipY, tipZ], green);
    }
    planted++;
  }
}

function buildVillage(quad, tri) {
  const rand = seededRandom(4242);
  const walls = [[0.92, 0.85, 0.72], [0.85, 0.62, 0.48], [0.78, 0.82, 0.88], [0.90, 0.74, 0.55]];
  const roof = [0.55, 0.24, 0.18], lit = [1.0, 0.80, 0.38];
  for (let i = 0; i < 34; i++) {
    const x = 120 + rand() * 260, z = 120 + rand() * 340;
    const h = terrainHeight(x, z);
    if (h < 5) continue;
    const w = 9 + rand() * 8, d = 8 + rand() * 7, tall = 6 + rand() * 6;
    const c = walls[i % walls.length];
    quad([x - w / 2, h, z - d / 2], [x - w / 2, h + tall, z - d / 2], [x + w / 2, h + tall, z - d / 2], [x + w / 2, h, z - d / 2], c);
    quad([x + w / 2, h, z - d / 2], [x + w / 2, h + tall, z - d / 2], [x + w / 2, h + tall, z + d / 2], [x + w / 2, h, z + d / 2], c);
    tri([x - w / 2 - 1, h + tall, z - d / 2 - 1], [x, h + tall + 4, z], [x + w / 2 + 1, h + tall, z - d / 2 - 1], roof);
    tri([x + w / 2 + 1, h + tall, z + d / 2 + 1], [x, h + tall + 4, z], [x - w / 2 - 1, h + tall, z + d / 2 + 1], roof);
    // Lit windows: the village is waking up under the dawn course.
    quad([x - 2, h + 2.4, z - d / 2 - 0.08], [x - 2, h + 4.4, z - d / 2 - 0.08],
      [x + 0.4, h + 4.4, z - d / 2 - 0.08], [x + 0.4, h + 2.4, z - d / 2 - 0.08], lit);
  }
  // Lighthouse on the north point, striped and lit.
  const lx = -140, lz = -760, lh = Math.max(terrainHeight(lx, lz), 4);
  for (let band = 0; band < 5; band++) {
    const y0 = lh + band * 7, y1 = y0 + 7, r0 = 5.5 - band * 0.5, r1 = 5.0 - band * 0.5;
    const c = band % 2 ? [0.92, 0.90, 0.86] : [0.80, 0.22, 0.18];
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2;
      quad([lx + Math.cos(a0) * r0, y0, lz + Math.sin(a0) * r0], [lx + Math.cos(a0) * r1, y1, lz + Math.sin(a0) * r1],
        [lx + Math.cos(a1) * r1, y1, lz + Math.sin(a1) * r1], [lx + Math.cos(a1) * r0, y0, lz + Math.sin(a1) * r0], c);
    }
  }
  quad([lx - 3, lh + 35, lz - 3], [lx - 3, lh + 39, lz - 3], [lx + 3, lh + 39, lz - 3], [lx + 3, lh + 35, lz - 3], lit);
}

function buildLandmarks(tri, quad) {
  // Patchwork farm fields on the low western ground the dawn course
  // crosses first: gold, green and ploughed plots following the terrain,
  // so the lower frame reads as lived-in land, not one flat green wash.
  const rand = seededRandom(20261220);
  const crops = [[0.86, 0.68, 0.30], [0.30, 0.62, 0.26], [0.55, 0.42, 0.24],
    [0.72, 0.78, 0.34], [0.24, 0.54, 0.30]];
  for (let i = 0; i < 170; i++) {
    const x = -860 + rand() * 980, z = -460 + rand() * 980;
    const w = 70 + rand() * 110, d = 55 + rand() * 90;
    const corners = [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
    const hs = corners.map(([cx, cz]) => terrainHeight(cx, cz));
    if (hs.some((h) => h < 6 || h > 62)) continue;
    if (x + w > -90 && x < 90 && z + d > 90 && z < 520) continue; // keep the strip clear
    if (Math.max(...hs) - Math.min(...hs) > 16) continue;
    const c = crops[i % crops.length];
    quad([x, hs[0] + 0.5, z], [x + w, hs[1] + 0.5, z],
      [x + w, hs[2] + 0.5, z + d], [x, hs[3] + 0.5, z + d], c);
  }
  // Sailboats heading out at dawn: white sails on the southern sea.
  for (let i = 0; i < 14; i++) {
    const x = -750 + rand() * 1300, z = 640 + rand() * 420;
    if (terrainHeight(x, z) > 1) continue;
    const s = 7 + rand() * 6, hull = [0.45, 0.20, 0.14], sail = [0.97, 0.94, 0.86];
    quad([x - s, 0.6, z - 1.6], [x + s, 0.6, z - 1.6], [x + s * 0.7, 2.2, z], [x - s * 0.7, 2.2, z], hull);
    tri([x, 2.2, z], [x, 2.2 + s * 1.7, z], [x + s * 0.85, 2.6, z], sail);
    tri([x, 2.2, z], [x - s * 0.7, 2.6, z], [x, 2.2 + s * 1.35, z], [0.92, 0.55, 0.30]);
  }
  // Two striped hot-air balloons drifting clear of the ring line: instant
  // scale and colour against the dawn sky in every chase frame.
  for (const [bx, by, bz, r] of [[-430, 208, -120, 24], [-150, 242, 430, 19], [520, 226, -260, 21]]) {
    const stripes = [[0.85, 0.24, 0.20], [0.97, 0.80, 0.30], [0.10, 0.62, 0.66], [0.95, 0.92, 0.85]];
    // Latitude bands so the envelope reads round, not as a kite diamond.
    const bands = [[1.0, 0.0], [0.72, 0.62], [0.0, 1.0], [-0.72, 0.62], [-1.0, 0.0]];
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2, a1 = ((k + 1) / 12) * Math.PI * 2;
      const c = stripes[k % stripes.length];
      for (let b = 0; b < bands.length - 1; b++) {
        const [y0, r0] = bands[b], [y1, r1] = bands[b + 1];
        quad(
          [bx + Math.cos(a0) * r * r0, by + y0 * r, bz + Math.sin(a0) * r * r0],
          [bx + Math.cos(a0) * r * r1, by + y1 * r, bz + Math.sin(a0) * r * r1],
          [bx + Math.cos(a1) * r * r1, by + y1 * r, bz + Math.sin(a1) * r * r1],
          [bx + Math.cos(a1) * r * r0, by + y0 * r, bz + Math.sin(a1) * r * r0], c);
      }
    }
    quad([bx - 3, by - r - 9, bz - 3], [bx - 3, by - r - 4, bz - 3],
      [bx + 3, by - r - 4, bz - 3], [bx + 3, by - r - 9, bz - 3], [0.45, 0.30, 0.16]);
  }
  // Bird flocks: dark chevrons wheeling over the coast.
  for (let f = 0; f < 5; f++) {
    const fx = -650 + rand() * 1100, fy = 150 + rand() * 70, fz = -350 + rand() * 800;
    for (let b = 0; b < 7; b++) {
      const x = fx + (b % 4) * 14 - 20, y = fy + Math.floor(b / 4) * 6, z = fz + b * 9;
      const c = [0.16, 0.14, 0.22];
      tri([x - 5, y + 1.6, z], [x, y, z], [x, y - 0.8, z + 2.4], c);
      tri([x + 5, y + 1.6, z], [x, y - 0.8, z + 2.4], [x, y, z], c);
    }
  }
}

function buildClouds(tri) {
  const rand = seededRandom(777);
  // Colours run hot (>1) because the fixed sun shading dims the bellies;
  // at face value the banks read as brown shards instead of dawn cloud.
  const top = [1.36, 1.12, 0.96], mid = [1.30, 1.02, 0.88];
  const belly = [1.78, 0.98, 0.52]; // sun-caught orange underside
  const softBelly = [1.58, 0.94, 0.64];

  // One flattened ellipsoid puff: an 8-gon equator ring with lit top and
  // orange belly, smooth enough that overlapping puffs merge into a bank
  // instead of reading as separate pink shards.
  const puff = (cx, cy, cz, rx, ry, rz, bellyCol) => {
    const seg = 8;
    const t = [cx, cy + ry, cz], b = [cx, cy - ry * 0.72, cz];
    const ring = [];
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz]);
    }
    for (let k = 0; k < seg; k++) {
      const a = ring[k], c = ring[(k + 1) % seg];
      tri(t, a, c, k % 2 ? mid : top, [0, 1, 0]);
      tri(b, c, a, bellyCol, [0, -1, 0]);
    }
  };

  // Long thin strata layers hugging the horizon in every direction:
  // overlapping stretched puffs along the tangent, bellies lit orange by
  // the low sun, distance fog melting them into the dawn gradient.
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + rand() * 0.3;
    const dist = 1450 + rand() * 650;
    const cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist;
    const cy = 185 + rand() * 145;
    const tx = -Math.sin(ang), tz = Math.cos(ang); // tangent direction
    const puffs = 6 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const along = (p - (puffs - 1) / 2) * (105 + rand() * 45);
      puff(
        cx + tx * along, cy + (rand() * 2 - 1) * 10, cz + tz * along,
        130 + rand() * 80, 11 + rand() * 8, 46 + rand() * 30, belly,
      );
    }
    // A second, thinner layer floating just above the first bank.
    for (let p = 0; p < puffs - 2; p++) {
      const along = (p - (puffs - 3) / 2) * (120 + rand() * 50);
      puff(
        cx + tx * along, cy + 34 + rand() * 16, cz + tz * along,
        110 + rand() * 70, 7 + rand() * 5, 40 + rand() * 24, softBelly,
      );
    }
  }

  // A few soft cumulus banks higher up: big overlapping puffs, pale tops
  // and rose bellies, kept far enough out that they never sit on the HUD.
  for (let i = 0; i < 11; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 1200 + rand() * 800;
    const cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist;
    const cy = 560 + rand() * 200;
    const puffs = 4 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      puff(
        cx + (rand() * 2 - 1) * 95, cy + (rand() * 2 - 1) * 16, cz + (rand() * 2 - 1) * 46,
        72 + rand() * 58, 18 + rand() * 12, 44 + rand() * 28, softBelly,
      );
    }
  }
}
