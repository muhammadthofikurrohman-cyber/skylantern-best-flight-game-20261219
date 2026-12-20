// Skylantern — Dawn Ring Run: game loop, modes and wiring.
// Cover-first: the title attract flight already frames plane + gold ring +
// dawn island; ?shot=<preset> renders one deterministic autopilot frame for
// screenshots, ?audit=1 runs the 8-point technical audit into the page.

import { COURSE, shotPreset } from './config.js';
import { buildAircraftMesh, buildBlobShadowMesh, buildCrateMesh, buildPropDiscMesh, buildPropellerMesh, buildRingMesh } from './aircraft.js';
import { CARGO_ZONES, THERMALS, dropCargo, newMissions, stepCargo } from './missions.js';
import { FlightAudio } from './audio.js';
import { drawHud } from './hud.js';
import { Input } from './input.js';
import { autopilotInput, newFlight, stepFlight } from './physics.js';
import { Renderer } from './renderer.js';
import { buildWorldMesh, terrainHeight } from './terrain.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const preset = shotPreset(params.get('shot'));

const renderer = new Renderer(glCanvas);
const scene = {
  world: renderer.upload(buildWorldMesh()),
  plane: renderer.upload(buildAircraftMesh()),
  planeCockpit: renderer.upload(buildAircraftMesh(false)),
  prop: renderer.upload(buildPropellerMesh()),
  propDisc: renderer.upload(buildPropDiscMesh()),
  particles: [],
  blobShadow: renderer.upload(buildBlobShadowMesh()),
  rings: COURSE.rings.map((r, i) => {
    const next = COURSE.rings[i + 1] || { x: COURSE.runway.x, z: COURSE.runway.z };
    return { ...r, faceYaw: Math.atan2(-(next.x - r.x), -(next.z - r.z)) };
  }),
  ringMeshes: COURSE.rings.map((r) => renderer.upload(buildRingMesh(r.r))),
  zoneMesh: renderer.upload(buildRingMesh(1, 0.045)),
  crateMesh: renderer.upload(buildCrateMesh()),
  cargoZones: CARGO_ZONES,
  thermals: THERMALS,
  crates: [],
  groundAt: terrainHeight,
};
let missions = newMissions(preset || {});
scene.crates = missions.crates;
scene.heroCamera = params.get('shot') === 'cover';
if (params.get('shot') === 'cover') {
  // Frozen courier moment on the cover: one crate already drifting down
  // toward the harbour target while the pilot threads ring 4.
  missions.crates.push({ pos: [-712, 82, 118], vel: [4, -6, 2], landed: false, score: 0, zone: 0 });
}

const input = new Input(glCanvas);
const audio = new FlightAudio();
let flight = newFlight(preset || COURSE.start);
let mode = preset ? 'shot' : 'title'; // title | playing | shot
let camera = preset ? preset.camera : 'chase';
let banner = preset ? preset.banner : '';
let bannerUntil = 0;
let help = false;
let lastRing = flight.ring;
let lastState = flight.state;
let popup = null; // { text, until } score popup after a ring pass

// Gold/teal spark burst from a cleared hoop. Seeded angles keep the
// ringpass shot preset deterministic; live bursts use the same shape.
function spawnRingBurst(ringIndex, frozenAge = 0) {
  const r = COURSE.rings[ringIndex];
  if (!r) return;
  const colors = [[1.0, 0.78, 0.20], [0.18, 0.90, 0.78], [1.0, 0.92, 0.62]];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + (i % 5) * 0.37;
    const speed = 7 + (i % 7) * 1.9;
    const age = frozenAge;
    scene.particles.push({
      pos: [r.x + Math.cos(a) * (r.r * 0.82 + speed * age),
        r.y + Math.sin(a) * (r.r * 0.82 + speed * age) - age * age * 3,
        r.z + ((i % 5) - 2) * 2.2],
      vel: [Math.cos(a) * speed, Math.sin(a) * speed, ((i % 5) - 2) * 1.6],
      age, life: 1.15, size: 0.3, color: colors[i % colors.length],
    });
  }
}
if (params.get('shot') === 'ringpass') {
  spawnRingBurst(3, 0.34);
  popup = { text: '+250', until: Infinity };
}

function announce(message, seconds = 4) {
  banner = message;
  bannerUntil = performance.now() / 1000 + seconds;
  status.textContent = message;
}

function restart() {
  flight = newFlight(COURSE.start);
  missions = newMissions();
  scene.crates = missions.crates;
  lastRing = 0;
  lastState = flight.state;
  mode = 'playing';
  announce('RING 1 OF 8 — FLY THROUGH THE GOLD RING');
}

input.onAction = (code) => {
  audio.ensure();
  if (mode === 'title' && (code === 'Enter' || code === 'Space' || code === 'PointerDown')) {
    restart();
    return;
  }
  if (code === 'KeyC') {
    camera = camera === 'chase' ? 'cockpit' : 'chase';
    announce(camera === 'cockpit' ? 'COCKPIT CAMERA' : 'CHASE CAMERA', 2);
  } else if (code === 'KeyB' && mode === 'playing') {
    const crate = dropCargo(missions, flight);
    flight.cargoLeft = missions.cargoLeft;
    announce(crate ? `MAIL AWAY — ${missions.cargoLeft} CRATES LEFT` : 'NO CRATES LEFT', 2.5);
  } else if (code === 'KeyR') {
    restart();
  } else if (code === 'KeyM') {
    announce(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 2);
  } else if (code === 'Equal' || code === 'Minus') {
    const level = audio.adjustVolume(code === 'Equal' ? 0.1 : -0.1);
    announce(`VOLUME ${Math.round(level * 100)}%`, 2);
  } else if (code === 'KeyH') {
    help = !help;
  } else if (code === 'KeyP') {
    announce('PAUSED — PRESS P TO RESUME', 2);
    paused = !paused;
  }
};

let paused = false;
let last = performance.now();
let simTime = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!paused) {
    simTime += dt;
    if (mode === 'shot') {
      // Deterministic preset frame: frozen state, fixed clock, so the
      // screenshot is the same composed frame on any machine.
      simTime = 2.1;
    } else if (mode === 'title') {
      // Attract flight: the autopilot flies the real physics.
      stepFlight(flight, autopilotInput(flight), dt);
      if (flight.state !== 'flying' || flight.ring >= COURSE.rings.length) {
        flight = newFlight(COURSE.start);
        lastRing = flight.ring;
      }
    } else {
      stepFlight(flight, input.read(), dt);
      const gained = stepCargo(missions, flight, dt, terrainHeight);
      if (gained > 0) {
        flight.score += gained;
        flight.delivered = missions.delivered;
        popup = { text: `+${gained} MAIL`, until: performance.now() / 1000 + 1.8 };
        audio.chime(false);
        announce(gained >= 250 ? 'MAIL DELIVERED — VILLAGE CHEERS' : 'CRATE DOWN NEAR THE RING', 3);
      }
    }
    if (flight.ring !== lastRing) {
      spawnRingBurst(lastRing);
      popup = { text: '+250', until: performance.now() / 1000 + 1.6 };
      lastRing = flight.ring;
      audio.chime(flight.ring >= COURSE.rings.length);
      if (mode === 'playing') announce(flight.message);
    }
    // Age the burst sparks; gravity pulls them down as they fade.
    if (mode !== 'shot' && scene.particles.length) {
      for (const pt of scene.particles) {
        pt.age += dt;
        pt.vel[1] -= 7 * dt;
        pt.pos[0] += pt.vel[0] * dt;
        pt.pos[1] += pt.vel[1] * dt;
        pt.pos[2] += pt.vel[2] * dt;
      }
      scene.particles = scene.particles.filter((pt) => pt.age < pt.life);
    }
    if (flight.state !== lastState) {
      lastState = flight.state;
      audio.thud(flight.state === 'crashed');
      if (flight.state === 'finished') audio.chime(true);
      if (mode === 'playing') announce(flight.message, 6);
    }
    audio.update(flight);
  }
  const shownBanner = preset ? preset.banner
    : performance.now() / 1000 < bannerUntil ? banner : flight.message && mode === 'playing' && flight.state === 'flying' ? '' : banner;
  scene.smoothCamera = mode === 'playing';
  scene.frameDt = dt;
  const { viewProj } = renderer.render(scene, flight, mode === 'title' ? 'chase' : camera, simTime);
  drawHud(hudCanvas, flight, {
    banner: mode === 'title' ? '' : shownBanner,
    title: mode === 'title',
    help,
    viewProj,
    cameraLabel: mode === 'playing' ? (camera === 'cockpit' ? 'COCKPIT · C' : 'CHASE · C') : '',
    popup: popup && performance.now() / 1000 < popup.until ? popup.text : '',
  });
}

if (params.get('audit') === '1') {
  import('./audit.js').then(({ runAudit }) => {
    const results = runAudit();
    const passed = results.filter((r) => r.ok).length;
    document.title = `AUDIT ${passed}/${results.length}`;
    status.textContent = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}: ${r.detail}`).join(' | ');
    window.__audit = results;
  });
}

window.__game = { get flight() { return flight; }, restart };
requestAnimationFrame(frame);
