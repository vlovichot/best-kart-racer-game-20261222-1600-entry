// Procedural sound: engine hum, pickups, zaps and fanfares. No audio files.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.18, filterFreq = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  startEngine() {
    if (!this.ctx || this.engine) return;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    sub.type = 'square';
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    gain.gain.value = 0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(this.master);
    osc.start();
    sub.start();
    this.engine = { osc, sub, gain, filter };
  }

  updateEngine(speedPercent, racing) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedPercent * 165;
    this.engine.osc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engine.sub.frequency.setTargetAtTime(freq / 2, t, 0.05);
    this.engine.filter.frequency.setTargetAtTime(500 + speedPercent * 1400, t, 0.05);
    this.engine.gain.gain.setTargetAtTime(racing && !this.muted ? 0.045 + speedPercent * 0.05 : 0, t, 0.08);
  }

  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.16); }
  pickup() { this.tone(880, 0.09, 'sine', 0.18); this.tone(1318, 0.14, 'sine', 0.18, null, 0.07); }
  coin() { this.tone(1568, 0.07, 'triangle', 0.14); this.tone(2093, 0.12, 'triangle', 0.12, null, 0.05); }
  boost() { this.noise(0.5, 0.22, 900); this.tone(220, 0.45, 'sawtooth', 0.1, 660); }
  zap() { this.noise(0.28, 0.24, 3200); this.tone(1400, 0.25, 'square', 0.1, 180); }
  shieldUp() { this.tone(523, 0.16, 'sine', 0.16); this.tone(784, 0.22, 'sine', 0.16, null, 0.09); }
  shieldPop() { this.noise(0.2, 0.2, 1800); this.tone(990, 0.2, 'sine', 0.14, 440); }
  bump() { this.noise(0.12, 0.2, 300); this.tone(90, 0.14, 'sine', 0.22, 55); }
  spin() { this.tone(700, 0.7, 'triangle', 0.16, 160); }
  lap() { this.tone(659, 0.12, 'square', 0.12); this.tone(988, 0.2, 'square', 0.12, null, 0.1); }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.32, 'triangle', 0.18, null, i * 0.16));
  }
}
