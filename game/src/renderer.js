// WebGL2 renderer: one shader, vertex colours, dawn sun, distance fog and a
// gradient sky dome. Static world in one buffer; plane, propeller and rings
// drawn per frame with model matrices and a tint uniform.

import { PALETTE } from './config.js';
import {
  aircraftMatrix, mat4LookAt, mat4Multiply, mat4Perspective, mat4RotateX, mat4RotateY,
  mat4Scale, mat4Translate, transformPoint,
} from './math3d.js';

const VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aColor;
layout(location=2) in vec3 aNormal;
uniform mat4 uMVP;
uniform mat4 uModel;
uniform vec3 uCamPos;
out vec3 vColor;
out vec3 vNormal;
out float vDist;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vColor = aColor;
  vNormal = normalize(mat3(uModel) * aNormal);
  vDist = length(world.xyz - uCamPos);
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vColor;
in vec3 vNormal;
in float vDist;
uniform vec3 uTint;
uniform vec3 uFog;
uniform vec3 uSunDir;
uniform float uEmissive;
uniform float uAlpha;
out vec4 outColor;
void main() {
  float diffuse = max(dot(normalize(vNormal), normalize(uSunDir)), 0.0);
  vec3 lit = vColor * uTint * (0.58 + 0.62 * diffuse) + vColor * uTint * uEmissive;
  float fogAmt = smoothstep(500.0, 2600.0, vDist);
  outColor = vec4(mix(lit, uFog, fogAmt * 0.82), uAlpha);
}`;

const SKY_VERT = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.999, 1.0); }`;

const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform float uSunX;
out vec4 outColor;
void main() {
  vec3 col = mix(uHorizon, uTop, smoothstep(0.42, 0.95, vUv.y));
  float sun = pow(max(0.0, 1.0 - distance(vUv, vec2(uSunX, 0.52)) * 2.6), 3.0);
  col += vec3(1.0, 0.62, 0.30) * sun * 0.85;
  outColor = vec4(col, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  return p;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: true });
    if (!this.gl) throw new Error('WebGL2 is not available in this browser');
    const gl = this.gl;
    this.prog = program(gl, VERT, FRAG);
    this.skyProg = program(gl, SKY_VERT, SKY_FRAG);
    this.u = {};
    for (const name of ['uMVP', 'uModel', 'uCamPos', 'uTint', 'uFog', 'uSunDir', 'uEmissive', 'uAlpha']) {
      this.u[name] = gl.getUniformLocation(this.prog, name);
    }
    this.skyU = {};
    for (const name of ['uTop', 'uHorizon', 'uSunX']) {
      this.skyU[name] = gl.getUniformLocation(this.skyProg, name);
    }
    this.skyVao = gl.createVertexArray();
    gl.bindVertexArray(this.skyVao);
    this.skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    this.resize();
  }

  resize() {
    // Cap DPR at 1.75: crisp on desktop, bounded fill cost on software
    // rendering and integrated GPUs.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.floor(window.innerWidth * dpr), h = Math.floor(window.innerHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    this.aspect = w / h;
    this.gl.viewport(0, 0, w, h);
  }

  upload(verts) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    return { vao, count: verts.length / 9 };
  }

  drawSky(sunScreenX) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.skyProg);
    gl.bindVertexArray(this.skyVao);
    gl.uniform3fv(this.skyU.uTop, PALETTE.skyTop);
    gl.uniform3fv(this.skyU.uHorizon, PALETTE.skyHorizon);
    gl.uniform1f(this.skyU.uSunX, sunScreenX);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }

  drawMesh(mesh, viewProj, model, tint = [1, 1, 1], emissive = 0, alpha = 1) {
    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.bindVertexArray(mesh.vao);
    gl.uniformMatrix4fv(this.u.uMVP, false, mat4Multiply(viewProj, model));
    gl.uniformMatrix4fv(this.u.uModel, false, model);
    gl.uniform3fv(this.u.uCamPos, this.camPos || [0, 0, 0]);
    gl.uniform3fv(this.u.uTint, tint);
    gl.uniform3fv(this.u.uFog, PALETTE.fog);
    gl.uniform3fv(this.u.uSunDir, [0.75, 0.38, -0.35]);
    gl.uniform1f(this.u.uEmissive, emissive);
    gl.uniform1f(this.u.uAlpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  // camera: 'chase' behind/above the plane, 'cockpit' at the pilot's eyes
  // with the nose and lit panel in frame, 'orbit' for the title attract mode.
  render(scene, flight, cameraMode, time) {
    this.resize();
    const gl = this.gl;
    const proj = mat4Perspective(0.95, this.aspect, 0.4, 5200);
    const m = aircraftMatrix(flight.pos, flight.yaw, flight.pitch, flight.roll);
    let eye, center, up = [0, 1, 0];
    if (cameraMode === 'cockpit') {
      // Pilot's eyes over the cowling; the cockpit mesh variant omits the
      // canopy glass so nose, spinner and wing roots frame the view.
      eye = transformPoint(m, [0, 3.3, 2.2]);
      center = transformPoint(m, [0, 0.9, -30]);
      up = transformPoint(m, [0, 10, 0]).map((v, i) => v - flight.pos[i]);
    } else if (cameraMode === 'orbit') {
      const a = time * 0.14;
      eye = [flight.pos[0] + Math.sin(a) * 34, flight.pos[1] + 9, flight.pos[2] + Math.cos(a) * 34];
      center = flight.pos;
    } else {
      // Chase: close behind the tail so the plane reads as the hero of
      // the frame (~28% of frame width), aligned with flight direction,
      // looking slightly up so dawn sky and the gold ring fill the top.
      // Cover hero framing: slight three-quarter rear view so fuselage,
      // canopy, wing taper and tail read as a real aeroplane, not a flat
      // rear silhouette; live chase stays centred behind the tail.
      eye = transformPoint(m, scene.heroCamera ? [8.5, 5.4, 26] : [0, 4.4, 29]);
      center = transformPoint(m, [0, 9.5, -40]);
      const rolledUp = transformPoint(m, [0, 10, 0]).map((v, i) => v - flight.pos[i]);
      up = [rolledUp[0] * 0.35, 10 + rolledUp[1] * 0.2, rolledUp[2] * 0.35];
    }
    // Chase smoothing only while actually playing (scene.smoothCamera);
    // shot presets keep the exact composed eye so frames stay identical.
    if (scene.smoothCamera && cameraMode === 'chase') {
      if (!this.smoothEye) this.smoothEye = [...eye];
      const k = 1 - Math.exp(-6 * (scene.frameDt || 1 / 60));
      for (let i = 0; i < 3; i++) this.smoothEye[i] += (eye[i] - this.smoothEye[i]) * k;
      // Never lag so far the plane leaves the composed lower-centre spot.
      const lag = Math.hypot(eye[0] - this.smoothEye[0], eye[1] - this.smoothEye[1], eye[2] - this.smoothEye[2]);
      if (lag > 14) this.smoothEye = [...eye];
      eye = this.smoothEye;
    } else {
      this.smoothEye = null;
    }
    this.camPos = eye;
    const view = mat4LookAt(eye, center, up);
    const viewProj = mat4Multiply(proj, view);
    // Sun glow tracks the dawn in the east as the pilot turns, offset
    // ~30 degrees so it never sits dead-centre behind the active ring
    // (where it filled the hoop and read as a second sun).
    const sunScreenX = 0.5 + Math.cos(flight.yaw + 0.55) * 0.42;
    this.drawSky(sunScreenX);

    this.drawMesh(scene.world, viewProj, mat4Translate(0, 0, 0));
    this.drawMissions(scene, flight, viewProj, time);
    this.drawRings(scene, flight, viewProj, time);
    if (cameraMode !== 'cockpit') {
      // Slight emissive rim so the wings never merge into the green below.
      this.drawMesh(scene.plane, viewProj, mat4Multiply(m, mat4Scale(1.15, 1.15, 1.15)), [1, 1, 1], 0.14);
    } else {
      // Nose, cowling and wing roots stay in frame from the pilot seat.
      this.drawMesh(scene.planeCockpit, viewProj, m);
    }
    const propAngle = time * (14 + flight.throttle * 55);
    const propScale = cameraMode === 'cockpit' ? 0 : 1.15; // blade would fill the cockpit frame
    let prop = mat4Multiply(m, mat4Translate(0, 0.1 * propScale, -4.85 * propScale));
    prop = mat4Multiply(prop, mat4Scale(propScale, propScale, propScale));
    prop = mat4Multiply(prop, mat4RotateY(0));
    const spin = new Float32Array([Math.cos(propAngle), Math.sin(propAngle), 0, 0,
      -Math.sin(propAngle), Math.cos(propAngle), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    prop = mat4Multiply(prop, spin);
    this.drawMesh(scene.prop, viewProj, prop, [1, 1, 1], 0.06);
    // Blur disc over the blades, stronger with throttle; alpha-blended so
    // the cowling still shows through and the cover stays readable.
    if (cameraMode !== 'cockpit' && scene.propDisc) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      let disc = mat4Multiply(m, mat4Translate(0, 0.1 * 1.15, -4.9 * 1.15));
      disc = mat4Multiply(disc, mat4Scale(1.15, 1.15, 1.15));
      this.drawMesh(scene.propDisc, viewProj, disc, [1, 1, 1], 0.05,
        0.10 + flight.throttle * 0.16);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    this.drawParticles(scene, viewProj);
    // Soft blob shadow helps judge height over the strip and the sea.
    // It sits on the visible surface: over water that is the sea plane
    // (y=0), not the seabed heightfield below it, which used to hide the
    // shadow entirely on the cover leg. Three stacked translucent discs
    // give a dark soft core with a feathered edge; the footprint grows
    // and lightens with height above the surface.
    const surfaceY = Math.max(scene.groundAt(flight.pos[0], flight.pos[2]), 0);
    const shadowY = surfaceY + 0.8;
    const heightAbove = Math.max(0, flight.pos[1] - surfaceY);
    if (heightAbove < 300) {
      const radiusX = 9 + heightAbove * 0.11;
      const radiusZ = radiusX * 0.44;
      const strength = Math.max(0.24, 0.66 - heightAbove / 380);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const [scale, alpha] of [[1, 0.34], [0.76, 0.42], [0.52, 0.55]]) {
        let s = mat4Translate(flight.pos[0], shadowY, flight.pos[2]);
        s = mat4Multiply(s, mat4RotateY(-flight.yaw));
        s = mat4Multiply(s, mat4Scale(radiusX * scale, 1, radiusZ * scale));
        this.drawMesh(scene.blobShadow, viewProj, s, [0.02, 0.03, 0.06], 0, strength * alpha);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    return { eye, viewProj };
  }

  // Courier layer: lit cargo target rings on the ground, spiral thermal
  // columns a pilot can ride for free lift, and falling mail crates
  // under striped canopies. All procedural, same one-shader pipeline.
  drawMissions(scene, flight, viewProj, time) {
    const gl = this.gl;
    if (scene.cargoZones && scene.zoneMesh) {
      for (const zone of scene.cargoZones) {
        const ground = Math.max(scene.groundAt(zone.x, zone.z), 0);
        const pulse = 1 + Math.sin(time * 2.6) * 0.03;
        for (const [scale, tint, glow] of [[1, [0.10, 0.95, 0.80], 0.75], [0.32, [1.0, 0.35, 0.25], 0.85]]) {
          let model = mat4Translate(zone.x, ground + 2.2, zone.z);
          model = mat4Multiply(model, mat4RotateX(Math.PI / 2));
          model = mat4Multiply(model, mat4Scale(zone.r * scale * pulse, zone.r * scale * pulse, 1));
          this.drawMesh(scene.zoneMesh, viewProj, model, tint, glow);
        }
      }
    }
    if (scene.thermals && scene.zoneMesh) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const t of scene.thermals) {
        const ground = Math.max(scene.groundAt(t.x, t.z), 0);
        for (let i = 0; i < 5; i++) {
          const frac = ((time * 0.07 + i / 5) % 1);
          const y = ground + 14 + frac * 230;
          const r = t.r * (0.30 + frac * 0.28);
          let model = mat4Translate(t.x, y, t.z);
          model = mat4Multiply(model, mat4RotateX(Math.PI / 2));
          model = mat4Multiply(model, mat4RotateY(time * 0.5 + i));
          model = mat4Multiply(model, mat4Scale(r, r, 1));
          this.drawMesh(scene.zoneMesh, viewProj, model, [1.0, 0.82, 0.45], 0.35, 0.07 * (1 - frac));
        }
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    if (scene.crates && scene.crateMesh) {
      for (const crate of scene.crates) {
        let model = mat4Translate(crate.pos[0], crate.pos[1], crate.pos[2]);
        model = mat4Multiply(model, mat4RotateY(time * 0.4));
        model = mat4Multiply(model, mat4Scale(1.5, 1.5, 1.5));
        this.drawMesh(scene.crateMesh, viewProj, model, [1, 1, 1], 0.12);
      }
    }
  }

  // Ring-pass burst: small gold/teal sparks thrown from the hoop centre.
  // Positions are computed by the game loop; here they become camera-facing
  // quads in one dynamic buffer, additive so they glow against the dawn.
  drawParticles(scene, viewProj) {
    const particles = scene.particles;
    if (!particles || particles.length === 0) return;
    const gl = this.gl;
    if (!this.particleMesh) {
      this.particleMesh = this.upload(new Float32Array(9 * 6 * 160));
      this.particleBuffer = gl.createBuffer();
    }
    const verts = new Float32Array(9 * 6 * particles.length);
    // Camera right/up from the view-projection inverse is overkill; use
    // world-axis quads sized by age — sparks read fine at burst scale.
    particles.forEach((pt, idx) => {
      const s = pt.size * (1 - pt.age / pt.life) + 0.25;
      const c = pt.color;
      const corners = [
        [-s, -s], [s, -s], [s, s], [-s, -s], [s, s], [-s, s],
      ];
      corners.forEach(([dx, dy], k) => {
        const o = (idx * 6 + k) * 9;
        verts[o] = pt.pos[0] + dx; verts[o + 1] = pt.pos[1] + dy; verts[o + 2] = pt.pos[2];
        verts[o + 3] = c[0]; verts[o + 4] = c[1]; verts[o + 5] = c[2];
        verts[o + 6] = 0; verts[o + 7] = 0; verts[o + 8] = 1;
      });
    });
    gl.bindVertexArray(this.particleMesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    this.drawMesh({ vao: this.particleMesh.vao, count: particles.length * 6 },
      viewProj, mat4Translate(0, 0, 0), [1, 1, 1], 0.55, 0.6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  drawRings(scene, flight, viewProj, time) {
    const rings = scene.rings;
    const gl = this.gl;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const isNext = i === flight.ring;
      const done = i < flight.ring;
      const ahead = i - flight.ring; // 0 active, 1..3 next receding, <0 done
      // Only the active hoop and the next three are drawn (the same set
      // the HUD labels): distant waiting rings used to clip at the frame
      // edge or hide behind the tapes as stray arcs.
      if (ahead > 3) continue;
      // A cleared ring fades out over ~2 s and is gone; its trace lives
      // on the minimap, not as a dark green hoop hanging in the sky.
      let fadeAlpha = 1;
      if (done) {
        const clearedAt = flight.ringClearedAt ? flight.ringClearedAt[i] : null;
        const age = clearedAt == null ? 99 : flight.time - clearedAt;
        if (age >= 2) continue;
        fadeAlpha = Math.max(0, 1 - age / 2);
      }
      const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
      // Rings yaw to face the pilot (staying upright) so the hoop always
      // reads as a full circle; detection still uses the course plane.
      const faceYaw = Math.atan2(flight.pos[0] - r.x, flight.pos[2] - r.z);
      let model = mat4Translate(r.x, r.y, r.z);
      model = mat4Multiply(model, mat4RotateY(faceYaw));
      model = mat4Multiply(model, mat4Scale(pulse, pulse, pulse));
      const tint = done ? PALETTE.ringDone : isNext ? PALETTE.ringNext : PALETTE.ringWaiting;
      // Waiting rings recede: dimmer with each step ahead, still readable.
      const dim = ahead > 0 ? Math.max(0.45, 1 - ahead * 0.18) : done ? 0.5 : 1;
      const shaded = [tint[0] * dim, tint[1] * dim, tint[2] * dim];
      if (isNext) {
        // Annular additive halo hugging the active gold torus only: the
        // scaled torus keeps its hole, so the sky shows through the middle.
        const halo = mat4Multiply(model, mat4Scale(1.09, 1.09, 1.09));
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        this.drawMesh(scene.ringMeshes[i], viewProj, halo, PALETTE.ringNext, 0.4, 0.10);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (fadeAlpha < 1) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
      }
      // Active hoop breathes with a soft light pulse; waiting hoops stay
      // matte so the next target is unmistakable at a glance.
      const glow = isNext ? 0.82 + Math.sin(time * 3.1) * 0.16 : 0.16;
      this.drawMesh(scene.ringMeshes[i], viewProj, model, shaded,
        glow * fadeAlpha, fadeAlpha);
      if (fadeAlpha < 1) {
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      // No light pillar: it read as a stray vertical line through the plane.
      // The label, reticle arrow and minimap already point at the ring.
    }
  }
}
