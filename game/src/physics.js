// Arcade-stable flight model with real consequences: throttle discipline,
// banked turns, stall, fuel burn, sequential rings and a judged landing.
// Pure functions over a plain state object, so the audit can fly the same
// code headlessly that the player flies in the browser.

import { COURSE, TUNING } from './config.js';
import { clamp, forwardFrom, wrapAngle } from './math3d.js';
import { thermalLiftAt } from './missions.js';
import { terrainHeight } from './terrain.js';

export function newFlight(preset = COURSE.start) {
  return {
    pos: [preset.x, preset.y, preset.z],
    yaw: preset.yaw || 0,
    pitch: preset.pitch || 0,
    roll: preset.roll || 0,
    speed: preset.speed ?? 40,
    throttle: preset.throttle ?? TUNING.cruiseThrottle,
    ring: preset.ring || 0,
    score: preset.score ?? (preset.ring || 0) * TUNING.ringScore,
    fuel: preset.fuel ?? TUNING.fuelSeconds,
    time: preset.time || 0,
    damage: 0,
    state: preset.state || 'flying', // flying | landed | crashed | finished
    message: preset.message || '',
    stall: false,
    cargoLeft: preset.cargoLeft ?? 3,
    delivered: preset.delivered ?? 0,
    inThermal: false,
    thermalLift: 0,
    // Initial crosswind matches stepFlight's gust formula at preset time,
    // so deterministic shots show the same wind chip as live flight.
    wind: (() => {
      const t = preset.time || 0;
      const gust = 0.85 + 0.3 * Math.sin(t * 0.23) + 0.18 * Math.sin(t * 0.71 + 1.7);
      const strength = (2.2 + Math.min(3.2, preset.y / 55)) * gust;
      return [Math.cos(0.9) * strength, Math.sin(0.9) * strength];
    })(),
    verticalSpeed: 0,
    // Angular rates and spooled power: controls accelerate these, they
    // decay with damping, so the plane answers like mass, not a cursor.
    rollRate: 0,
    pitchRate: 0,
    power: preset.throttle ?? TUNING.cruiseThrottle,
    prevRingSide: null,
    // When each ring was threaded, so the renderer can fade a cleared
    // hoop out over ~2 s instead of leaving it hanging green in the sky.
    // Preset shots start mid-run: their banked rings cleared long ago.
    ringClearedAt: COURSE.rings.map((_, i) => (i < (preset.ring || 0) ? (preset.time || 0) - 10 : null)),
  };
}

// input: { pitch: -1..1 (up positive), roll: -1..1 (left positive),
//          rudder: -1..1, throttleDelta: -1..1 }
export function stepFlight(s, input, dt) {
  if (s.state !== 'flying') return s;
  dt = clamp(dt, 0, 0.05);
  s.time += dt;
  s.fuel = Math.max(0, s.fuel - dt * (0.35 + s.throttle));
  s.throttle = clamp(s.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  // Engine spool: delivered power chases the throttle lever with lag, so
  // thrust builds and fades instead of switching instantly.
  const targetPower = s.fuel > 0 ? s.throttle : 0;
  s.power += (targetPower - s.power) * Math.min(1, dt * 1.9);
  const power = s.power;

  // Controls bite harder with airspeed; a stalled wing barely answers.
  // Stick input accelerates the angular rate; aerodynamic damping bleeds
  // it off, giving roll/pitch onset and settle instead of instant angles.
  const authority = clamp(s.speed / 34, 0.25, 1.15);
  s.rollRate += (input.roll * 2.6 * authority - s.rollRate * 3.4) * dt;
  if (input.roll === 0) s.rollRate += -s.roll * 1.5 * dt; // dihedral self-level
  s.roll = clamp(s.roll + s.rollRate * dt, -1.15, 1.15);
  if (Math.abs(s.roll) >= 1.15) s.rollRate *= 0.4;
  s.pitchRate += (input.pitch * 1.15 * authority - s.pitchRate * 3.0) * dt;
  if (input.pitch === 0) s.pitchRate += -s.pitch * 1.1 * dt; // trim toward level
  s.pitch = clamp(s.pitch + s.pitchRate * dt, -0.62, 0.55);
  if (Math.abs(s.pitch) >= 0.55) s.pitchRate *= 0.4;

  // Coordinated turn from bank, plus rudder for lining up the strip.
  // A touch of adverse yaw while rolling in, like a real wing.
  s.yaw = wrapAngle(s.yaw - Math.tan(s.roll) * 9.81 / Math.max(s.speed, 18) * dt
    + input.rudder * dt * 0.35 * authority
    + s.rollRate * dt * 0.045);

  // Energy: engine thrust against drag, gravity along the flight path.
  // Induced drag rises in the bank, so hard turns bleed speed.
  const thrust = power * 17.5;
  const loadFactor = 1 / Math.max(0.45, Math.cos(s.roll));
  const drag = 0.0042 * s.speed * s.speed + (loadFactor - 1) * 4.6
    + Math.abs(s.pitchRate) * 0.8;
  s.speed = clamp(s.speed + (thrust - drag - Math.sin(s.pitch) * 9.81) * dt, 0, TUNING.maxSpeed);

  s.stall = s.speed < TUNING.stallSpeed;
  const sink = s.stall ? (TUNING.stallSpeed - s.speed) * 0.55 : 0;
  // Dawn crosswind: a steady sea breeze plus slow gusts, stronger with
  // altitude. It drifts the airframe sideways, so ring approaches and
  // the final landing need a crab angle, not just pointing at the target.
  const gust = 0.85 + 0.3 * Math.sin(s.time * 0.23) + 0.18 * Math.sin(s.time * 0.71 + 1.7);
  // Wind gradient: calm in the flare, full breeze at cruise altitude.
  const windStrength = (2.2 + Math.min(3.2, s.pos[1] / 55)) * gust
    * Math.max(0.12, Math.min(1, s.pos[1] / 70));
  s.wind = [Math.cos(0.9) * windStrength, Math.sin(0.9) * windStrength];
  const fwd = forwardFrom(s.yaw, s.pitch);
  const prev = [...s.pos];
  s.pos[0] += (fwd[0] * s.speed + s.wind[0]) * dt;
  // Dawn thermals: rising air over sun-warmed slopes lifts the whole
  // airframe, so a pilot low on fuel can climb for free inside a column.
  s.thermalLift = thermalLiftAt(s.pos);
  s.inThermal = s.thermalLift > 1.2;
  s.pos[1] += (fwd[1] * s.speed - sink + s.thermalLift) * dt;
  s.pos[2] += (fwd[2] * s.speed + s.wind[1]) * dt;
  s.verticalSpeed = dt > 0 ? (s.pos[1] - prev[1]) / dt : 0;
  s.pos[1] = Math.min(s.pos[1], 620);

  checkRing(s, prev);
  checkGround(s);
  return s;
}

function ringNormal(index) {
  const rings = COURSE.rings;
  const cur = rings[index];
  const next = rings[index + 1] || { x: COURSE.runway.x, y: COURSE.runway.height + 30, z: COURSE.runway.z };
  const prev = rings[index - 1] || COURSE.start;
  let nx = next.x - prev.x, ny = next.y - prev.y, nz = next.z - prev.z;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { center: cur, normal: [nx / len, ny / len, nz / len] };
}

// A ring counts only in order, only when the flight path crosses its plane
// inside the hoop. Crossing outside the hoop is a miss the pilot must retry.
export function checkRing(s, prevPos) {
  if (s.ring >= COURSE.rings.length) return false;
  const { center, normal } = ringNormal(s.ring);
  const side = (p) => (p[0] - center.x) * normal[0] + (p[1] - center.y) * normal[1] + (p[2] - center.z) * normal[2];
  const a = side(prevPos), b = side(s.pos);
  if (a === 0 || Math.sign(a) === Math.sign(b)) return false;
  const t = a / (a - b);
  const cx = prevPos[0] + (s.pos[0] - prevPos[0]) * t;
  const cy = prevPos[1] + (s.pos[1] - prevPos[1]) * t;
  const cz = prevPos[2] + (s.pos[2] - prevPos[2]) * t;
  const dist = Math.hypot(cx - center.x, cy - center.y, cz - center.z);
  if (dist > center.r) {
    s.message = 'MISSED THE HOOP — CIRCLE BACK';
    return false;
  }
  if (s.ringClearedAt) s.ringClearedAt[s.ring] = s.time;
  s.ring += 1;
  s.score += TUNING.ringScore;
  s.message = s.ring >= COURSE.rings.length
    ? 'ALL RINGS CLEAR — LAND ON THE RUNWAY'
    : `RING ${s.ring} CLEAR — NEXT HOOP LIT GOLD`;
  return true;
}

export function onRunway(pos) {
  const r = COURSE.runway;
  return Math.abs(pos[0] - r.x) <= r.width / 2 && Math.abs(pos[2] - r.z) <= r.length / 2;
}

// Touchdown is judged: on the strip, gentle sink, sane speed, wings near
// level and nose aligned with the runway heading (either direction).
export function judgeLanding(s) {
  const headingErr = Math.min(Math.abs(wrapAngle(s.yaw)), Math.abs(wrapAngle(s.yaw - Math.PI)));
  const reasons = [];
  if (!onRunway(s.pos)) reasons.push('off the runway');
  if (s.verticalSpeed < -6.5) reasons.push('sink rate too high');
  if (s.speed > 52) reasons.push('too fast');
  if (Math.abs(s.roll) > 0.35) reasons.push('wings not level');
  if (headingErr > 0.38) reasons.push('not aligned with the strip');
  return { ok: reasons.length === 0, reasons, headingErr };
}

function checkGround(s) {
  const ground = terrainHeight(s.pos[0], s.pos[2]);
  const gearY = ground + 2.4;
  if (s.pos[1] > gearY) return;
  const verdict = judgeLanding(s);
  if (verdict.ok && s.ring >= COURSE.rings.length) {
    s.pos[1] = gearY;
    s.state = 'finished';
    const timeBonus = Math.max(0, Math.round(900 - s.time * 2));
    const fuelBonus = Math.round(s.fuel * 0.5);
    s.score += TUNING.landingScore + timeBonus + fuelBonus;
    s.message = `TOUCHDOWN — DAWN RUN COMPLETE (+${TUNING.landingScore + timeBonus + fuelBonus})`;
  } else if (verdict.ok) {
    s.pos[1] = gearY;
    s.state = 'landed';
    s.message = 'LANDED EARLY — RINGS STILL WAITING (R TO RETRY)';
  } else if (s.verticalSpeed > -3.2 && s.speed < 30 && ground > 2) {
    // A survivable arrival in a field: bent plane, run over, no fireball.
    s.pos[1] = gearY;
    s.state = 'landed';
    s.damage = 55;
    s.message = `ROUGH FIELD LANDING — ${verdict.reasons[0].toUpperCase()} (R TO RETRY)`;
  } else {
    s.pos[1] = Math.max(gearY, 1.2);
    s.state = 'crashed';
    s.damage = 100;
    s.message = ground <= 2
      ? 'DITCHED IN THE SEA — R TO FLY AGAIN'
      : `CRASHED — ${verdict.reasons[0].toUpperCase()} (R TO RETRY)`;
  }
}

// Autopilot for the attract/title flight and the deterministic shot presets:
// steers toward the next ring (or the runway) with the same control limits a
// player has, so preset frames are honest flight, not a posed model.
export function autopilotInput(s) {
  // After the last ring: join the approach gate south of the strip, then
  // descend onto the touchdown zone aligned with the runway heading.
  // Latched: once established on final the autopilot stays on the
  // glidepath instead of turning back to the approach gate mid-strip.
  if (s.ring >= COURSE.rings.length && Math.abs(s.pos[0]) < 55 && s.pos[2] > COURSE.runway.z + 60) {
    s.finalLatched = true;
  }
  const onFinal = !!s.finalLatched;
  const target = s.ring < COURSE.rings.length
    ? COURSE.rings[s.ring]
    : onFinal
      // Aim through the strip at a point far beyond it: point-pursuit of a
      // touchdown spot orbits forever, a glidepath through it lands.
      ? { x: COURSE.runway.x, y: COURSE.runway.height + 2, z: COURSE.runway.z - 420 }
      : { x: COURSE.runway.x, y: COURSE.runway.height + 78, z: COURSE.runway.z + 380 };
  const dx = target.x - s.pos[0], dy = target.y - s.pos[1], dz = target.z - s.pos[2];
  const desiredYaw = Math.atan2(dx, -dz);
  const yawErr = wrapAngle(desiredYaw - s.yaw);
  const minPitch = s.ring >= COURSE.rings.length ? -0.24 : -0.3;
  // Fixed glidepath on final, flaring when low so the touchdown sink rate
  // stays inside the landing judge's limit.
  const desiredPitch = onFinal
    ? (s.pos[1] > 16 ? -0.185 : -0.045)
    : clamp(Math.atan2(dy, Math.hypot(dx, dz)), minPitch, 0.3);
  const cruise = s.ring >= COURSE.rings.length ? 0.38 : Math.abs(yawErr) > 0.55 ? 0.45 : 0.74;
  // On final, bank and rudder work harder so cross-track drift is killed
  // before the threshold instead of arriving beside the strip.
  const final = s.ring >= COURSE.rings.length;
  return {
    pitch: clamp((desiredPitch - s.pitch) * 2.4, -1, 1),
    roll: clamp(-yawErr * (final ? 3.4 : 2.3) - s.roll * 0.3, -1, 1),
    rudder: clamp(yawErr * (final ? 1.1 : 0.5), -1, 1),
    throttleDelta: clamp((cruise - s.throttle) * 2, -1, 1),
  };
}
