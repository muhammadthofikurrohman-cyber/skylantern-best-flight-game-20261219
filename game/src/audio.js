// Procedural sound: engine hum pitched by throttle, wind by airspeed, a
// chime for each ring and a soft thud for touchdown. No audio files, starts
// on the first user gesture, M mutes.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.5; // master level, adjusted with - / + keys
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Wind: filtered noise, gain follows airspeed.
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.wind = ctx.createBufferSource();
    this.wind.buffer = noise;
    this.wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(windFilter).connect(this.windGain).connect(this.master);
    this.wind.start();
  }

  update(flight) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + flight.throttle * 95 + flight.speed * 0.25;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flight.state === 'flying' ? 0.05 + flight.throttle * 0.05 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.12, flight.speed / 700), t, 0.15);
  }

  chime(final = false) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [final ? 880 : 659, final ? 1175 : 988].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.16, t + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.55);
      osc.connect(gain).connect(this.master);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.6);
    });
  }

  thud(hard = false) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 70 : 110, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(hard ? 0.4 : 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    return this.muted;
  }

  // Step the master volume; returns the new level 0..1 for the banner.
  adjustVolume(delta) {
    this.volume = Math.max(0, Math.min(1, this.volume + delta));
    if (this.volume > 0) this.muted = false;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    return this.volume;
  }
}
