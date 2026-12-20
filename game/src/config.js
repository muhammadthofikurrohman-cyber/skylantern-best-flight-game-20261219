// Skylantern — Dawn Ring Run: course, palette and tuning in one place.
// A cover-first flight game: the first frame already shows the plane, a lit
// ring ahead, dawn terrain below and a readable HUD. Everything is procedural
// and offline: WebGL2 for the world, Canvas2D for the instruments.

export const COURSE = {
  islandRadius: 950,
  worldSize: 2600,
  runway: { x: 0, z: 300, length: 260, width: 26, heading: 0, height: 7 },
  // Rings are flown in order; the last leg brings the pilot home to the strip.
  rings: [
    { x: 0, y: 118, z: -60, r: 20 },
    { x: -210, y: 130, z: -330, r: 19 },
    { x: -470, y: 175, z: -260, r: 19 },
    { x: -700, y: 150, z: 170, r: 19 },
    { x: -330, y: 120, z: 330, r: 18 },
    { x: 40, y: 105, z: 520, r: 18 },
    { x: 390, y: 140, z: 330, r: 18 },
    { x: 430, y: 115, z: -40, r: 19 },
  ],
  start: { x: 0, y: 116, z: 190, yaw: 0, pitch: 0.02, speed: 46, throttle: 0.72 },
};

export const PALETTE = {
  skyTop: [0.16, 0.13, 0.34],
  skyHorizon: [0.98, 0.55, 0.32],
  fog: [0.93, 0.58, 0.42],
  sun: [1.0, 0.72, 0.45],
  waterDeep: [0.02, 0.34, 0.55],
  waterShallow: [0.08, 0.80, 0.72],
  sand: [0.96, 0.78, 0.50],
  grass: [0.36, 0.68, 0.28],
  forest: [0.14, 0.48, 0.24],
  rock: [0.45, 0.38, 0.38],
  snow: [0.98, 0.92, 0.90],
  ringNext: [1.0, 0.60, 0.04],
  ringDone: [0.35, 0.95, 0.55],
  ringWaiting: [0.75, 0.80, 0.95],
};

export const TUNING = {
  maxSpeed: 88,
  stallSpeed: 21,
  cruiseThrottle: 0.72,
  fuelSeconds: 420,
  ringScore: 250,
  landingScore: 600,
};

export function shotPreset(name) {
  // Deterministic screenshot presets: fixed state, autopilot, no input needed,
  // so every cover render is the same composed frame on any machine.
  const presets = {
    // Mid-run cover: three rings banked, approaching ring 4 from the west
    // over turquoise sea with the archipelago and volcano ahead.
    cover: { x: -900, y: 112, z: 170, yaw: Math.PI / 2, pitch: 0.06, roll: -0.16, speed: 48, throttle: 0.74, ring: 3, score: 1000, time: 74, fuel: 352, cargoLeft: 1, delivered: 1, camera: 'chase', banner: 'RING 4 OF 8 — MAIL AWAY, THREAD THE GOLD RING' },
    rings: { x: -330, y: 158, z: -120, yaw: -0.85, pitch: 0.03, roll: -0.42, speed: 52, throttle: 0.8, ring: 2, time: 48, fuel: 386, camera: 'chase', banner: 'RING 3 OF 8 — BANK LEFT OVER THE RIDGE' },
    cockpit: { x: 250, y: 128, z: 210, yaw: 2.28, pitch: -0.02, roll: 0.1, speed: 48, throttle: 0.7, ring: 6, time: 96, fuel: 330, camera: 'cockpit', banner: 'RING 7 OF 8 — INSTRUMENTS LIT, STRIP IN SIGHT' },
    landing: { x: 0, y: 72, z: 575, yaw: 0, pitch: -0.12, roll: 0, speed: 34, throttle: 0.38, ring: 8, time: 132, fuel: 318, camera: 'chase', banner: 'FINAL — LAND ON THE RUNWAY' },
    // Ring-pass moment: just through ring 4, burst sparks and score popup
    // frozen mid-flight. Audit/extra shot only, not in shots.json.
    ringpass: { x: -688, y: 151, z: 182, yaw: 1.98, pitch: 0.02, roll: -0.3, speed: 50, throttle: 0.76, ring: 4, score: 1000, time: 82, fuel: 344, camera: 'chase', banner: 'RING 4 CLEAR — NEXT HOOP LIT GOLD' },
    // Audit-only preset (not in shots.json): the finished end card on the strip.
    result: { x: 0, y: 9.4, z: 300, yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, ring: 8, score: 3482, time: 92, fuel: 333, camera: 'chase', banner: '', state: 'finished', message: 'TOUCHDOWN — DAWN RUN COMPLETE (+1482)' },
  };
  return presets[name] || null;
}
