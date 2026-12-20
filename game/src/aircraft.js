// The Skylantern: a hand-built low-poly prop plane, nose toward -Z, wings
// along X. Cream fuselage, teal wings, amber stripe, glass canopy, spinning
// propeller and fixed gear — readable at cover distance and in cockpit view.

export function buildAircraftMesh(includeCanopy = true) {
  const verts = [];
  const push = (p, c, n = [0, 1, 0]) => verts.push(p[0], p[1], p[2], c[0], c[1], c[2], n[0], n[1], n[2]);
  const tri = (a, b, c, col, n) => { push(a, col, n); push(b, col, n); push(c, col, n); };
  const quad = (a, b, c, d, col, n) => { tri(a, b, c, col, n); tri(a, c, d, col, n); };
  const box = (cx, cy, cz, sx, sy, sz, col) => {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], col, [0, 1, 0]);
    quad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], col, [0, -1, 0]);
    quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], col, [0, 0, -1]);
    quad([x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1], col, [0, 0, 1]);
    quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], col, [-1, 0, 0]);
    quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], col, [1, 0, 0]);
  };

  const cream = [0.96, 0.90, 0.78], teal = [0.10, 0.52, 0.56], amber = [0.98, 0.62, 0.14];
  const wing = [0.22, 0.78, 0.74]; // bright teal: reads against green terrain
  const dark = [0.12, 0.13, 0.16], glass = [0.35, 0.75, 0.95], red = [0.85, 0.20, 0.16];

  // Fuselage: octagonal tapered sections from spinner to tail, so the
  // silhouette curves instead of reading as a crate. Each ring point
  // carries its own outward normal for a soft dawn highlight along the top.
  const sections = [
    { z: -4.6, w: 0.66, h: 0.72, y: 0.1 },
    { z: -3.9, w: 1.02, h: 1.08, y: 0.1 },
    { z: -2.6, w: 1.30, h: 1.36, y: 0.14 },
    { z: -0.8, w: 1.38, h: 1.44, y: 0.2 },
    { z: 1.2, w: 1.14, h: 1.22, y: 0.3 },
    { z: 2.8, w: 0.78, h: 0.88, y: 0.44 },
    { z: 4.1, w: 0.44, h: 0.56, y: 0.58 },
    { z: 4.95, w: 0.18, h: 0.34, y: 0.68 },
  ];
  const ringPoint = (s, k) => {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    return {
      p: [Math.cos(a) * s.w, s.y + Math.sin(a) * s.h, s.z],
      n: [Math.cos(a), Math.sin(a), 0],
    };
  };
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i], b = sections[i + 1];
    const col = i === 0 ? teal : cream;
    for (let k = 0; k < 8; k++) {
      const a0 = ringPoint(a, k), a1 = ringPoint(a, k + 1);
      const b0 = ringPoint(b, k), b1 = ringPoint(b, k + 1);
      // Amber cheatline on the two flank facets, cream/teal elsewhere.
      const facet = k === 3 || k === 7 ? amber : col;
      push(a0.p, facet, a0.n); push(b0.p, facet, b0.n); push(b1.p, facet, b1.n);
      push(a0.p, facet, a0.n); push(b1.p, facet, b1.n); push(a1.p, facet, a1.n);
    }
  }
  // Rounded cowling face behind the spinner.
  for (let k = 0; k < 8; k++) {
    const a0 = ringPoint(sections[0], k), a1 = ringPoint(sections[0], k + 1);
    tri([0, 0.1, -4.72], a1.p, a0.p, teal, [0, 0, -1]);
  }

  // Canopy: segmented glasshouse with a sloped windscreen and tapered
  // rear, framed in teal. The cockpit camera sits where the glass is, so
  // its mesh variant omits the canopy instead of filling the frame with it.
  if (includeCanopy) {
    const canopySecs = [
      { z: -2.05, w: 0.30, top: 1.62 }, { z: -1.55, w: 0.78, top: 2.08 },
      { z: -0.55, w: 0.84, top: 2.14 }, { z: 0.45, w: 0.66, top: 1.92 },
      { z: 1.05, w: 0.24, top: 1.58 },
    ];
    for (let i = 0; i < canopySecs.length - 1; i++) {
      const a = canopySecs[i], b = canopySecs[i + 1];
      const base = 1.28;
      quad([-a.w, base, a.z], [-b.w, base, b.z], [0, b.top, b.z], [0, a.top, a.z], glass, [-0.6, 0.8, 0]);
      quad([a.w, base, a.z], [0, a.top, a.z], [0, b.top, b.z], [b.w, base, b.z], glass, [0.6, 0.8, 0]);
      // Centre spine frame.
      quad([-0.07, a.top, a.z], [-0.07, b.top, b.z], [0.07, b.top, b.z], [0.07, a.top, a.z], teal, [0, 1, 0]);
    }
  }
  if (!includeCanopy) {
    // Instrument panel with lit dials, only in the cockpit mesh variant.
    box(0, 1.28, -2.05, 2.3, 0.85, 0.22, dark);
    for (let i = -2; i <= 2; i++) {
      box(i * 0.42, 1.45, -1.92, 0.3, 0.3, 0.06, i % 2 ? amber : [0.18, 0.90, 0.78]);
      box(i * 0.42, 1.08, -1.92, 0.3, 0.22, 0.06, [0.95, 0.92, 0.82]);
    }
  }
  box(0, 1.02, -1.92, 1.3, 0.18, 0.22, teal);
  box(0, 1.02, 0.52, 1.3, 0.18, 0.22, teal);

  // Main wing: tapered planform (wide root chord, narrow tips, slight
  // sweep) with amber tips and navigation lights (red left, green right).
  const taperedWing = (y, rootHalf, tipHalf, rootLead, rootTrail, tipLead, tipTrail, thick, colRoot, colTip) => {
    for (const side of [-1, 1]) {
      const col = colTip && side !== 0 ? colRoot : colRoot;
      const rL = [side * 0.4, y, rootLead], rT = [side * 0.4, y, rootTrail];
      const rise = tipHalf * 0.055;
      const tL = [side * tipHalf, y + rise, tipLead], tT = [side * tipHalf, y + rise, tipTrail];
      const tipCol = colTip || col;
      // Top surface split root/tip so the amber tip reads as painted metal.
      const mid = 0.78;
      const mL = [side * tipHalf * mid, y + rise * mid, rootLead + (tipLead - rootLead) * mid];
      const mT = [side * tipHalf * mid, y + rise * mid, rootTrail + (tipTrail - rootTrail) * mid];
      quad(rL, mL, mT, rT, col, [0, 1, 0]);
      quad(mL, tL, tT, mT, tipCol, [0, 1, 0]);
      // Underside and leading/trailing edges give the wing real thickness.
      const dy = -thick;
      quad([rL[0], rL[1] + dy, rL[2]], [rT[0], rT[1] + dy, rT[2]],
        [tT[0], tT[1] + dy, tT[2]], [tL[0], tL[1] + dy, tL[2]], col, [0, -1, 0]);
      quad(rL, [rL[0], rL[1] + dy, rL[2]], [tL[0], tL[1] + dy, tL[2]], tL, col, [0, 0, -1]);
      quad(rT, tT, [tT[0], tT[1] + dy, tT[2]], [rT[0], rT[1] + dy, rT[2]], col, [0, 0, 1]);
      void rootHalf;
    }
  };
  taperedWing(0.86, 0.4, 6.2, -1.85, 0.75, -1.45, 0.05, 0.30, wing, amber);
  box(-6.12, 1.12, -0.7, 0.22, 0.3, 0.5, red);
  box(6.12, 1.12, -0.7, 0.22, 0.3, 0.5, [0.15, 0.95, 0.35]);
  // Wing struts.
  box(-1.7, -0.15, -0.55, 0.14, 1.5, 0.14, dark);
  box(1.7, -0.15, -0.55, 0.14, 1.5, 0.14, dark);

  // Tail: tapered horizontal stabiliser and amber fin with teal rudder.
  taperedWing(0.82, 0.2, 2.25, 4.05, 5.05, 4.35, 4.95, 0.14, teal, amber);
  quad([-0.09, 0.8, 3.7], [-0.09, 2.5, 4.75], [-0.09, 0.85, 5.05], [-0.09, 0.8, 5.05], amber, [-1, 0, 0]);
  quad([0.09, 0.8, 3.7], [0.09, 0.8, 5.05], [0.09, 0.85, 5.05], [0.09, 2.5, 4.75], amber, [1, 0, 0]);

  // Spinner; the propeller itself is a separate spinning mesh.
  tri([-0.42, -0.32, -4.6], [0.42, -0.32, -4.6], [0, 0.1, -5.7], amber, [0, 0, -1]);
  tri([-0.42, 0.52, -4.6], [0, 0.1, -5.7], [0.42, 0.52, -4.6], amber, [0, 0, -1]);

  // Fixed gear: legs, teardrop wheel pants and cylindrical tyres with
  // cream hubs, plus a small tail wheel.
  const cylinderWheel = (cx, cy, cz, radius, width) => {
    const seg = 12;
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      const p = (a, x) => [x, cy + Math.sin(a) * radius, cz + Math.cos(a) * radius];
      const n = [0, Math.sin((a0 + a1) / 2), Math.cos((a0 + a1) / 2)];
      quad(p(a0, cx - width / 2), p(a1, cx - width / 2), p(a1, cx + width / 2), p(a0, cx + width / 2), dark, n);
      tri([cx - width / 2, cy, cz], p(a1, cx - width / 2), p(a0, cx - width / 2), cream, [-1, 0, 0]);
      tri([cx + width / 2, cy, cz], p(a0, cx + width / 2), p(a1, cx + width / 2), cream, [1, 0, 0]);
    }
  };
  for (const side of [-1, 1]) {
    box(side * 1.35, -1.15, -1.5, 0.16, 1.5, 0.16, dark);
    box(side * 1.45, -1.78, -1.5, 0.55, 0.62, 1.55, teal);
    cylinderWheel(side * 1.45, -2.18, -1.5, 0.46, 0.42);
  }
  cylinderWheel(0, 0.02, 4.8, 0.26, 0.2);

  return new Float32Array(verts);
}

// Two-blade propeller plus a translucent-looking blur disc (drawn opaque in a
// pale tone so no sorting is needed). Rotated by the renderer each frame.
export function buildPropellerMesh() {
  const verts = [];
  const push = (p, c) => verts.push(p[0], p[1], p[2], c[0], c[1], c[2], 0, 0, -1);
  const tri = (a, b, c, col) => { push(a, col); push(b, col); push(c, col); };
  const blade = [0.16, 0.12, 0.10], tip = [0.98, 0.62, 0.14];
  tri([-0.22, 0.3, 0], [0.22, 0.3, 0], [0.30, 2.5, 0], blade);
  tri([-0.22, 0.3, 0], [0.30, 2.5, 0], [-0.30, 2.5, 0], blade);
  tri([-0.30, 2.5, 0], [0.30, 2.5, 0], [0.26, 2.85, 0], tip);
  tri([-0.30, 2.5, 0], [0.26, 2.85, 0], [-0.26, 2.85, 0], tip);
  tri([0.22, -0.3, 0], [-0.22, -0.3, 0], [-0.30, -2.5, 0], blade);
  tri([0.22, -0.3, 0], [-0.30, -2.5, 0], [0.30, -2.5, 0], blade);
  tri([0.30, -2.5, 0], [-0.30, -2.5, 0], [-0.26, -2.85, 0], tip);
  tri([0.30, -2.5, 0], [-0.26, -2.85, 0], [0.26, -2.85, 0], tip);
  return new Float32Array(verts);
}

// Translucent propeller blur disc, drawn alpha-blended by the renderer so
// the spinning blades read as a shimmering disc instead of a frozen cross.
// Annular shading: pale in the middle, a brighter rim where the tips run.
export function buildPropDiscMesh() {
  const verts = [];
  const seg = 36;
  const bands = [
    { r0: 0.32, r1: 1.55, c: [0.82, 0.78, 0.72] },
    { r0: 1.55, r1: 2.55, c: [0.72, 0.66, 0.60] },
    { r0: 2.55, r1: 2.88, c: [0.98, 0.72, 0.30] },
  ];
  for (const band of bands) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, 0];
      for (const v of [p(a0, band.r0), p(a1, band.r0), p(a1, band.r1),
        p(a0, band.r0), p(a1, band.r1), p(a0, band.r1)]) {
        verts.push(v[0], v[1], v[2], band.c[0], band.c[1], band.c[2], 0, 0, -1);
      }
    }
  }
  return new Float32Array(verts);
}

// Unit disc for the blob shadow: the renderer stacks three scaled,
// translucent copies so the edge falls off softly instead of ending in a
// hard silhouette. Scaled per frame to the height above the surface.
export function buildBlobShadowMesh() {
  const verts = [];
  const seg = 28;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (a) => [Math.cos(a), 0, Math.sin(a)];
    for (const v of [[0, 0, 0], p(a1), p(a0)]) {
      verts.push(v[0], v[1], v[2], 1, 1, 1, 0, 1, 0);
    }
  }
  return new Float32Array(verts);
}

// A target ring: a thick torus facing +Z with true tube normals, so the
// dawn sun wraps around the hoop and it reads as a solid 3D ring, not a
// flat circle. The inner rim (facing the hoop centre) is vertex-lit
// brighter, like light catching the inside edge; the middle stays open.
export function buildRingMesh(radius, tube = 2.0) {
  const verts = [];
  const around = 44, sides = 10;
  const point = (i, j) => {
    const a = (i / around) * Math.PI * 2, b = (j / sides) * Math.PI * 2;
    const cx = Math.cos(a) * radius, cy = Math.sin(a) * radius;
    return {
      p: [cx + Math.cos(a) * Math.cos(b) * tube, cy + Math.sin(a) * Math.cos(b) * tube, Math.sin(b) * tube],
      // Tube-surface normal: radial in the hoop plane plus the z bulge.
      n: [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)],
      // cos(b) = -1 on the inner rim, +1 on the outer rim.
      rim: Math.cos(b),
    };
  };
  for (let i = 0; i < around; i++) {
    for (let j = 0; j < sides; j++) {
      const p00 = point(i, j), p10 = point(i + 1, j), p01 = point(i, j + 1), p11 = point(i + 1, j + 1);
      for (const v of [p00, p10, p11, p00, p11, p01]) {
        // Bright inner rim, slightly deeper outer wall: depth at a glance.
        const shade = v.rim < -0.55 ? 1.28 : v.rim > 0.55 ? 0.86 : 1.02;
        verts.push(v.p[0], v.p[1], v.p[2], shade, shade, shade, v.n[0], v.n[1], v.n[2]);
      }
    }
  }
  return new Float32Array(verts);
}

// Mail crate under a striped parachute canopy, dropped with B over a lit
// village target ring. Amber crate, red-white canopy panels, dark lines:
// readable against sea and fields from chase distance.
export function buildCrateMesh() {
  const verts = [];
  const quad = (a, b, c, d, col, n) => {
    for (const v of [a, b, c, a, c, d]) verts.push(v[0], v[1], v[2], col[0], col[1], col[2], n[0], n[1], n[2]);
  };
  const s = 1.6, h = 1.3;
  const amber = [0.92, 0.58, 0.16], dark = [0.55, 0.32, 0.10];
  quad([-s, -h, -s], [s, -h, -s], [s, h, -s], [-s, h, -s], amber, [0, 0, -1]);
  quad([s, -h, s], [-s, -h, s], [-s, h, s], [s, h, s], amber, [0, 0, 1]);
  quad([-s, -h, s], [-s, -h, -s], [-s, h, -s], [-s, h, s], dark, [-1, 0, 0]);
  quad([s, -h, -s], [s, -h, s], [s, h, s], [s, h, -s], dark, [1, 0, 0]);
  quad([-s, h, -s], [s, h, -s], [s, h, s], [-s, h, s], amber, [0, 1, 0]);
  // Canopy: 12 gore panels alternating red and cream, domed above crate.
  const seg = 12, R = 4.6, topY = 7.2, rimY = 4.4;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    const col = i % 2 ? [0.96, 0.90, 0.78] : [0.88, 0.22, 0.18];
    const rim0 = [Math.cos(a0) * R, rimY, Math.sin(a0) * R];
    const rim1 = [Math.cos(a1) * R, rimY, Math.sin(a1) * R];
    const mid0 = [Math.cos(a0) * R * 0.55, topY - 0.7, Math.sin(a0) * R * 0.55];
    const mid1 = [Math.cos(a1) * R * 0.55, topY - 0.7, Math.sin(a1) * R * 0.55];
    quad(rim0, rim1, mid1, mid0, col, [0, 1, 0]);
    quad(mid0, mid1, [0, topY, 0], [0, topY, 0], col, [0, 1, 0]);
    // Suspension line as a thin dark quad from rim to crate corner.
    const cx = Math.sign(Math.cos(a0)) * s, cz = Math.sign(Math.sin(a0)) * s;
    quad(rim0, [rim0[0] + 0.12, rimY, rim0[2]], [cx, h, cz], [cx, h, cz], [0.12, 0.10, 0.10], [0, 0, 1]);
  }
  return new Float32Array(verts);
}
