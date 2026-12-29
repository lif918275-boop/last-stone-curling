// Synthesized rink sounds: stone rumble, granite clacks, sweeping, and chimes.
export class RinkAudio {
  constructor() { this.ctx = null; this.muted = false; this.slideGain = null; }
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = this.ctx = new AudioContext();
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.04 * white) / 1.04; data[i] = last * 3.2; }
    this.noise = buffer;
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    this.slideGain = ctx.createGain(); this.slideGain.gain.value = 0;
    src.connect(filter).connect(this.slideGain).connect(ctx.destination);
    src.start();
  }
  setSlide(level) {
    if (!this.ctx) return;
    const target = this.muted ? 0 : Math.min(0.16, level);
    this.slideGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }
  clack(impact) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const gain = ctx.createGain();
    const vol = Math.min(0.5, 0.08 + impact / 500);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    for (const freq of [1870, 2630, 3410]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq * (0.97 + Math.random() * 0.06);
      osc.connect(gain); osc.start(t); osc.stop(t + 0.17);
    }
    gain.connect(ctx.destination);
  }
  sweep() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.setValueAtTime(900, t);
    filter.frequency.linearRampToValueAtTime(1500, t + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t); src.stop(t + 0.25);
  }
  chime(good) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, t + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + i * 0.11); osc.stop(t + i * 0.11 + 0.55);
    });
  }
}
