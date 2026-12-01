// Synthesised WebAudio sounds for Ember Isle. No audio files, no network:
// every sound is built from oscillators and a small generated noise buffer.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuf = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    let last = 0;
    let s = 123456789;
    for (let i = 0; i < len; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const white = s / 4294967296 * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return true;
  }

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ensure() || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, vol, freq, delay) {
    if (!this.ensure() || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq || 800;
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  chop() {
    this.noise(0.09, 0.5, 1400);
    this.tone(140, 0.08, 'triangle', 0.25, 70);
  }

  rockHit() {
    this.noise(0.07, 0.4, 2400);
    this.tone(320, 0.06, 'square', 0.12, 180);
  }

  pickup() {
    this.tone(660, 0.1, 'sine', 0.3);
    this.tone(990, 0.14, 'sine', 0.25, null, 0.07);
  }

  eat() {
    this.tone(300, 0.08, 'triangle', 0.3, 220);
    this.tone(420, 0.1, 'triangle', 0.25, 300, 0.12);
  }

  craft() {
    this.tone(220, 0.1, 'triangle', 0.3);
    this.tone(330, 0.1, 'triangle', 0.3, null, 0.09);
    this.tone(440, 0.18, 'triangle', 0.3, null, 0.18);
  }

  // A rare material found while exploring: a bright little chime.
  rare() {
    this.tone(880, 0.12, 'sine', 0.28);
    this.tone(1174, 0.12, 'sine', 0.25, null, 0.1);
    this.tone(1568, 0.22, 'sine', 0.22, null, 0.2);
  }

  // An upgrade forged or raised: hammer rings on metal, then a warm chord.
  upgrade() {
    this.noise(0.08, 0.45, 2600);
    this.tone(196, 0.1, 'square', 0.18, 130);
    this.tone(294, 0.12, 'triangle', 0.28, null, 0.1);
    this.tone(392, 0.2, 'triangle', 0.28, null, 0.2);
    this.tone(523, 0.28, 'triangle', 0.22, null, 0.32);
  }

  dig() {
    this.noise(0.12, 0.4, 500);
    this.tone(120, 0.1, 'triangle', 0.25, 70);
  }

  plant() {
    this.tone(520, 0.09, 'sine', 0.25, 660);
    this.tone(780, 0.14, 'sine', 0.22, null, 0.08);
  }

  harvest() {
    this.tone(660, 0.1, 'sine', 0.3);
    this.tone(880, 0.1, 'sine', 0.28, null, 0.08);
    this.tone(1100, 0.18, 'sine', 0.25, null, 0.16);
  }

  hurt() {
    this.tone(180, 0.25, 'sawtooth', 0.3, 70);
    this.noise(0.15, 0.25, 500);
  }

  swing() {
    this.noise(0.12, 0.3, 900);
  }

  wolfHit() {
    this.tone(240, 0.12, 'square', 0.2, 90);
    this.noise(0.1, 0.3, 700);
  }

  howl() {
    this.tone(620, 0.9, 'sine', 0.16, 880);
    this.tone(880, 0.7, 'sine', 0.1, 620, 0.85);
  }

  dawn() {
    this.tone(523, 0.16, 'sine', 0.25);
    this.tone(659, 0.16, 'sine', 0.25, null, 0.14);
    this.tone(784, 0.3, 'sine', 0.25, null, 0.28);
  }

  dusk() {
    this.tone(392, 0.2, 'sine', 0.22);
    this.tone(311, 0.3, 'sine', 0.22, null, 0.18);
  }

  sleep() {
    this.tone(392, 0.25, 'sine', 0.2);
    this.tone(330, 0.25, 'sine', 0.2, null, 0.22);
    this.tone(262, 0.45, 'sine', 0.2, null, 0.44);
  }

  gameOver() {
    this.tone(330, 0.3, 'triangle', 0.25, 220);
    this.tone(262, 0.3, 'triangle', 0.25, null, 0.28);
    this.tone(196, 0.7, 'triangle', 0.25, 130, 0.56);
  }

  click() {
    this.tone(520, 0.05, 'square', 0.12);
  }
}
