// Skylantern Courier missions: parachute cargo drops and dawn thermals.
// Three island villages wait for mail crates (press B over a lit target
// ring; the crate drifts with the crosswind under its canopy and is
// scored by landing distance). Three thermal columns over sun-warmed
// slopes give real lift: ride one to climb without burning fuel, the
// way soaring pilots and the balloon crews do. Pure state + step
// functions so the audit can fly the same code headlessly.

export const CARGO_ZONES = [
  { x: -560, z: 60, r: 46, name: 'HARBOUR MAIL' },
  { x: -120, z: 430, r: 46, name: 'FARM MAIL' },
  { x: 470, z: 180, r: 46, name: 'LIGHTHOUSE MAIL' },
];

export const THERMALS = [
  { x: -760, z: 40, r: 85, lift: 7.5 },
  { x: -260, z: -180, r: 80, lift: 6.5 },
  { x: 330, z: 430, r: 80, lift: 6.5 },
];

export function newMissions(preset = {}) {
  return {
    cargoLeft: preset.cargoLeft ?? CARGO_ZONES.length,
    delivered: preset.delivered ?? 0,
    crates: [], // { pos, vel, zone, landed, score }
    inThermal: false,
    thermalLift: 0,
  };
}

// Lift (m/s) at a position: strongest at the column core, fading to the
// rim and with altitude, zero outside every column.
export function thermalLiftAt(pos) {
  let best = 0;
  for (const t of THERMALS) {
    const d = Math.hypot(pos[0] - t.x, pos[2] - t.z);
    if (d >= t.r) continue;
    const core = 1 - (d / t.r) * (d / t.r);
    const altFade = Math.max(0, 1 - Math.max(0, pos[1] - 240) / 260);
    best = Math.max(best, t.lift * core * altFade);
  }
  return best;
}

// Release one crate from the plane. It keeps the plane's forward speed,
// then the canopy opens: fall rate settles near 6 m/s and the crosswind
// takes over horizontally, so the pilot must drop upwind of the ring.
export function dropCargo(missions, flight) {
  if (missions.cargoLeft <= 0 || flight.state !== 'flying') return null;
  missions.cargoLeft -= 1;
  const fwd = [Math.sin(flight.yaw), 0, -Math.cos(flight.yaw)];
  const crate = {
    pos: [flight.pos[0], flight.pos[1] - 3, flight.pos[2]],
    vel: [fwd[0] * flight.speed * 0.55, -2, fwd[2] * flight.speed * 0.55],
    landed: false, score: 0, zone: -1,
  };
  missions.crates.push(crate);
  return crate;
}

// Advance falling crates; on touchdown score against the nearest zone:
// bullseye 400, inside the ring 250, near miss 80, sea/field 0.
export function stepCargo(missions, flight, dt, groundAt) {
  let gained = 0;
  for (const crate of missions.crates) {
    if (crate.landed) continue;
    crate.vel[1] += (-6.2 - crate.vel[1]) * Math.min(1, dt * 1.6);
    crate.vel[0] += ((flight.wind ? flight.wind[0] : 0) - crate.vel[0]) * Math.min(1, dt * 0.55);
    crate.vel[2] += ((flight.wind ? flight.wind[1] : 0) - crate.vel[2]) * Math.min(1, dt * 0.55);
    crate.pos[0] += crate.vel[0] * dt;
    crate.pos[1] += crate.vel[1] * dt;
    crate.pos[2] += crate.vel[2] * dt;
    const ground = Math.max(groundAt(crate.pos[0], crate.pos[2]), 0);
    if (crate.pos[1] <= ground + 1.2) {
      crate.pos[1] = ground + 1.2;
      crate.landed = true;
      let bestD = Infinity;
      CARGO_ZONES.forEach((zone, i) => {
        const d = Math.hypot(crate.pos[0] - zone.x, crate.pos[2] - zone.z);
        if (d < bestD) { bestD = d; crate.zone = i; }
      });
      crate.score = bestD <= 14 ? 400 : bestD <= CARGO_ZONES[crate.zone].r ? 250 : bestD <= 95 ? 80 : 0;
      if (crate.score >= 250) missions.delivered += 1;
      gained += crate.score;
    }
  }
  return gained;
}

export function medalFor(score, delivered) {
  if (score >= 4200 && delivered >= 3) return 'GOLD COURIER';
  if (score >= 3400) return 'SILVER COURIER';
  if (score >= 2400) return 'BRONZE COURIER';
  return 'DAWN PILOT';
}
