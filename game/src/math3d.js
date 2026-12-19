// Small column-major mat4 / vec3 kit for the WebGL2 renderer. No library:
// the whole game is hand-written so the source outline stays readable.

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const deg = (rad) => (rad * 180) / Math.PI;

export function forwardFrom(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

export function headingDeg(yaw) {
  return ((deg(yaw) % 360) + 360) % 360;
}

export function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function mat4Multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f;
  o[10] = (far + near) / (near - far); o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}

export function mat4LookAt(eye, center, up) {
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1; zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1; xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const o = mat4Identity();
  o[0] = xx; o[1] = yx; o[2] = zx;
  o[4] = xy; o[5] = yy; o[6] = zy;
  o[8] = xz; o[9] = yz; o[10] = zz;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  return o;
}

export function mat4Translate(x, y, z) {
  const o = mat4Identity(); o[12] = x; o[13] = y; o[14] = z; return o;
}

export function mat4RotateX(a) {
  const c = Math.cos(a), s = Math.sin(a), o = mat4Identity();
  o[5] = c; o[6] = s; o[9] = -s; o[10] = c; return o;
}

export function mat4RotateY(a) {
  const c = Math.cos(a), s = Math.sin(a), o = mat4Identity();
  o[0] = c; o[2] = -s; o[8] = s; o[10] = c; return o;
}

export function mat4RotateZ(a) {
  const c = Math.cos(a), s = Math.sin(a), o = mat4Identity();
  o[0] = c; o[1] = s; o[4] = -s; o[5] = c; return o;
}

export function mat4Scale(x, y, z) {
  const o = mat4Identity(); o[0] = x; o[5] = y; o[10] = z; return o;
}

// Aircraft orientation: yaw about Y, then pitch about X, then roll about Z.
// The model is built nose toward -Z, wings along X, up +Y.
export function aircraftMatrix(pos, yaw, pitch, roll) {
  let m = mat4Translate(pos[0], pos[1], pos[2]);
  m = mat4Multiply(m, mat4RotateY(-yaw));
  m = mat4Multiply(m, mat4RotateX(pitch));
  m = mat4Multiply(m, mat4RotateZ(roll));
  return m;
}

export function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

// Deterministic seeded random so the island is identical on every load.
export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
