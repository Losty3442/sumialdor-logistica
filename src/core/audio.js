/* =========================================================================
   Audio sintetizado (WebAudio). Sin archivos externos: pitidos de escáner,
   confirmaciones, errores, motor del montacargas y ambiente del almacén.
   ========================================================================= */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this.engineNodes = null;
    this.ambientNodes = null;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  resume() { this.ctx?.resume?.(); }

  _tone({ freq = 440, dur = 0.12, type = 'sine', gain = 0.18, slideTo = null, delay = 0 }) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  _noise({ dur = 0.2, gain = 0.12, filter = 1200, q = 1, type = 'lowpass' }) {
    if (!this.enabled || !this.ctx) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * dur, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const bq = this.ctx.createBiquadFilter(); bq.type = type; bq.frequency.value = filter; bq.Q.value = q;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(bq); bq.connect(g); g.connect(this.master);
    src.start();
  }

  beep() { this._tone({ freq: 2100, dur: 0.09, type: 'square', gain: 0.11 }); }
  scan() { this._tone({ freq: 1250, dur: 0.07, type: 'square', gain: 0.13 }); this._tone({ freq: 2400, dur: 0.09, type: 'square', gain: 0.09, delay: 0.07 }); }
  ok() { this._tone({ freq: 660, dur: 0.12, type: 'sine', gain: 0.18 }); this._tone({ freq: 880, dur: 0.16, type: 'sine', gain: 0.16, delay: 0.10 }); }
  chime() { [523, 659, 784, 1046].forEach((f, i) => this._tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.15, delay: i * 0.11 })); }
  err() { this._tone({ freq: 200, dur: 0.28, type: 'sawtooth', gain: 0.13, slideTo: 120 }); }
  thud() { this._noise({ dur: 0.18, gain: 0.22, filter: 320, type: 'lowpass' }); }
  click() { this._tone({ freq: 900, dur: 0.04, type: 'square', gain: 0.07 }); }
  horn() { this._tone({ freq: 320, dur: 0.55, type: 'sawtooth', gain: 0.14 }); this._tone({ freq: 404, dur: 0.55, type: 'sawtooth', gain: 0.12 }); }
  alarm() { this._tone({ freq: 880, dur: 0.35, type: 'square', gain: 0.13 }); this._tone({ freq: 620, dur: 0.35, type: 'square', gain: 0.12, delay: 0.34 }); }

  engineOn() {
    if (!this.enabled || !this.ctx || this.engineNodes) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    osc.type = 'sawtooth'; osc.frequency.value = 62;
    osc2.type = 'square'; osc2.frequency.value = 47;
    f.type = 'lowpass'; f.frequency.value = 420;
    g.gain.value = 0.0001;
    osc.connect(f); osc2.connect(f); f.connect(g); g.connect(this.master);
    osc.start(); osc2.start();
    this.engineNodes = { osc, osc2, g, f };
  }
  engineRev(load, active) {
    if (!this.engineNodes) return;
    const { osc, osc2, g, f } = this.engineNodes;
    const t = this.ctx.currentTime;
    osc.frequency.setTargetAtTime(52 + load * 46, t, 0.08);
    osc2.frequency.setTargetAtTime(40 + load * 30, t, 0.08);
    f.frequency.setTargetAtTime(360 + load * 520, t, 0.1);
    g.gain.setTargetAtTime(active ? 0.05 + load * 0.06 : 0.0001, t, 0.15);
  }
  engineOff() {
    if (!this.engineNodes) return;
    const { osc, osc2, g } = this.engineNodes;
    g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.1);
    setTimeout(() => { try { osc.stop(); osc2.stop(); } catch (e) {} }, 400);
    this.engineNodes = null;
  }

  ambientOn() {
    if (!this.enabled || !this.ctx || this.ambientNodes) return;
    const sr = this.ctx.sampleRate;
    const dur = 4;
    const buf = this.ctx.createBuffer(1, sr * dur, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const g = this.ctx.createGain(); g.gain.value = 0.035;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
    this.ambientNodes = { src, g, f };
  }
}
