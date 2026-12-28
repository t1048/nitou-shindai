/** 船の音。すべてその場で合成する。
 *  決まり: 船の音（ship）は安心、静けさ（hush = 1）は危険。乗客が近いほど ship が消える。 */
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Area } from './world/kit.ts';
import type { Surf } from './world/ship.ts';

interface Mix { engine: number; vent: number; sea: number; wind: number; hum: number; cut: number; rev: number }
const MIX: Record<Area, Mix> = {
  cabin: { engine: 0.62, vent: 0.34, sea: 0.12, wind: 0, hum: 0.25, cut: 380, rev: 0.16 },
  engine: { engine: 1.5, vent: 0.2, sea: 0, wind: 0, hum: 0.1, cut: 2600, rev: 0.5 },
  lobby: { engine: 0.3, vent: 0.28, sea: 0.1, wind: 0.04, hum: 0.8, cut: 260, rev: 0.34 },
  dining: { engine: 0.36, vent: 0.24, sea: 0.12, wind: 0.04, hum: 0.6, cut: 280, rev: 0.26 },
  deck: { engine: 0.34, vent: 0.1, sea: 0.95, wind: 0.7, hum: 0, cut: 300, rev: 0.06 },
  bridge: { engine: 0.16, vent: 0.12, sea: 0.25, wind: 0.3, hum: 0.3, cut: 220, rev: 0.12 },
};

export class Sound {
  ctx: AudioContext | null = null;
  volume = 0.6;
  private master!: GainNode; private ship!: GainNode; private shipLp!: BiquadFilterNode; private near!: GainNode; private rev!: GainNode; private dry!: GainNode;
  private g: Record<'engine' | 'vent' | 'sea' | 'wind' | 'hum', GainNode> = {} as never;
  private engLp!: BiquadFilterNode; private noise!: AudioBuffer; private tin!: GainNode; private power = 1; private lfo!: OscillatorNode;
  private nextCreak = 2; private nextHeart = 0; private t = 0; private machines: GainNode[] = [];
  private hush = 0;

  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain(); this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination);
    this.ship = c.createGain(); this.shipLp = c.createBiquadFilter(); this.shipLp.type = 'lowpass'; this.shipLp.frequency.value = 16000; this.ship.connect(this.shipLp);
    this.near = c.createGain(); this.dry = c.createGain(); this.rev = c.createGain(); this.rev.gain.value = 0.2;
    const conv = c.createConvolver(); conv.buffer = this.impulse(2.4);
    for (const b of [this.shipLp, this.near]) { b.connect(this.dry); b.connect(conv); } this.dry.connect(this.master); conv.connect(this.rev).connect(this.master);
    const len = c.sampleRate * 5; this.noise = c.createBuffer(1, len, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // 主機: 低い唸り + ゆっくりした「ゴウン」
    const eng = (this.g.engine = c.createGain()); this.engLp = c.createBiquadFilter(); this.engLp.type = 'lowpass'; this.engLp.frequency.value = 400; eng.connect(this.engLp).connect(this.ship);
    const beat = c.createGain(); beat.gain.value = 0.72; beat.connect(eng); this.lfo = c.createOscillator(); this.lfo.frequency.value = 3.4; const lg = c.createGain(); lg.gain.value = 0.28; this.lfo.connect(lg).connect(beat.gain); this.lfo.start();
    const lf2 = c.createOscillator(); lf2.frequency.value = 0.31; const l2 = c.createGain(); l2.gain.value = 0.14; lf2.connect(l2).connect(beat.gain); lf2.start();
    for (const [f, a, w] of [[31, 0.34, 'sine'], [46.6, 0.2, 'triangle'], [62.4, 0.12, 'sawtooth'], [93, 0.05, 'square'], [124.6, 0.03, 'sawtooth']] as const) { const o = c.createOscillator(); o.type = w; o.frequency.value = f; const g = c.createGain(); g.gain.value = a; o.connect(g).connect(beat); o.start(); }
    this.loop('bandpass', 180, 0.7, 0.5, beat); this.loop('bandpass', 1500, 1.2, 0.05, beat);
    this.g.vent = c.createGain(); this.g.vent.connect(this.ship); this.loop('bandpass', 520, 0.5, 0.16, this.g.vent); this.loop('lowpass', 170, 0.7, 0.4, this.g.vent);
    this.g.sea = c.createGain(); this.g.sea.connect(this.ship); const sw = c.createGain(); sw.gain.value = 0.6; sw.connect(this.g.sea); this.loop('lowpass', 620, 0.4, 0.42, sw); this.loop('bandpass', 1900, 0.4, 0.09, sw); const sl = c.createOscillator(); sl.frequency.value = 0.13; const sg = c.createGain(); sg.gain.value = 0.35; sl.connect(sg).connect(sw.gain); sl.start();
    this.g.wind = c.createGain(); this.g.wind.connect(this.ship); const wf = this.loop('bandpass', 420, 5, 0.6, this.g.wind); const wl = c.createOscillator(); wl.frequency.value = 0.09; const wg = c.createGain(); wg.gain.value = 170; wl.connect(wg).connect(wf.frequency); wl.start();
    this.g.hum = c.createGain(); this.g.hum.connect(this.ship); for (const [f, a] of [[120, 0.02], [240, 0.012], [360, 0.005], [2880, 0.0012]] as const) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = a; o.connect(g).connect(this.g.hum); o.start(); }
    // 耳鳴り
    this.tin = c.createGain(); this.tin.gain.value = 0; this.tin.connect(this.master); for (const f of [7350, 7412]) { const o = c.createOscillator(); o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.5; o.connect(g).connect(this.tin); o.start(); }
    for (const k of Object.keys(this.g) as (keyof typeof this.g)[]) this.g[k].gain.value = 0;
  }
  /** ブラウザに止められていたら動かす */
  wake(): void { if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume(); }
  get blocked(): boolean { return this.ctx?.state === 'suspended'; }
  private impulse(sec: number): AudioBuffer { const c = this.ctx!, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.4 * t); d[i] = lp * Math.pow(1 - t, 3.2); } } return b; }
  private loop(type: BiquadFilterType, f: number, q: number, gain: number, out: AudioNode): BiquadFilterNode {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = gain; s.connect(b).connect(g).connect(out); s.start(0, Math.random() * 4); return b;
  }
  private pan(p: Vector3 | null, ref: number, out: AudioNode): AudioNode {
    if (!p) return out;
    const n = this.ctx!.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = ref; n.rolloffFactor = 1.6; n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = -p.z; n.connect(out); return n;
  }
  private burst(type: BiquadFilterType, f: number, q: number, a: number, dur: number, out: AudioNode, at = 0, f1 = f): void {
    const c = this.ctx!, t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0002, t + dur); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 4, dur + 0.05);
  }
  private tone(w: OscillatorType, f: number, a: number, dur: number, out: AudioNode, at = 0, f1 = f, att = 0.005): void {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(); o.type = w; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + att); g.gain.exponentialRampToValueAtTime(0.0002, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  /** その場で鳴り続ける音源（自販機・テレビ・水道など） */
  source(kind: 'vend' | 'tv' | 'game' | 'aux' | 'comp', p: Vector3): GainNode | null {
    if (!this.ctx) return null;
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.pan(p, kind === 'aux' || kind === 'comp' ? 3 : 0.9, this.ship));
    if (kind === 'vend') { for (const [f, a] of [[50, 0.14], [100, 0.09], [150, 0.03]] as const) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const k = c.createGain(); k.gain.value = a; o.connect(k).connect(g); o.start(); } this.loop('bandpass', 700, 0.8, 0.05, g); }
    if (kind === 'tv') this.loop('highpass', 2200, 0.5, 0.07, g);
    if (kind === 'game') { const o = c.createOscillator(); o.type = 'square'; const k = c.createGain(); k.gain.value = 0.022; o.connect(k).connect(g); o.start(); const n = [523, 659, 784, 659, 587, 698, 880, 698, 523, 392, 440, 494]; const run = (): void => { const t = c.currentTime; n.forEach((f, i) => o.frequency.setValueAtTime(f, t + i * 0.16)); o.frequency.setValueAtTime(1, t + n.length * 0.16); }; run(); setInterval(run, 7000); }
    if (kind === 'aux' || kind === 'comp') { const b = c.createGain(); b.gain.value = 0.5; b.connect(g); const l = c.createOscillator(); l.type = 'square'; l.frequency.value = kind === 'aux' ? 11 : 6.5; const k = c.createGain(); k.gain.value = 0.35; l.connect(k).connect(b.gain); l.start(); for (const f of kind === 'aux' ? [55, 110, 167] : [73, 98]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const q = c.createGain(); q.gain.value = 0.16; o.connect(q).connect(b); o.start(); } this.loop('bandpass', 900, 0.6, 0.3, b); }
    g.gain.setTargetAtTime(1, c.currentTime, kind === 'aux' || kind === 'comp' ? 1.2 : 0.4); this.machines.push(g); return g;
  }
  setEngine(p: number): void { this.power = p; if (this.ctx) this.lfo.frequency.setTargetAtTime(1.8 + 1.6 * p, this.ctx.currentTime, 2); }

  update(dt: number, pos: Vector3, fwd: Vector3, area: Area, hush: number, roll: number, inside: boolean, paused: boolean): void {
    const c = this.ctx; if (!c) return; const T = c.currentTime; this.t += dt; this.hush = hush;
    const l = c.listener; if (l.positionX) { l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = -pos.z; l.forwardX.value = fwd.x; l.forwardY.value = 0; l.forwardZ.value = -fwd.z; }
    this.master.gain.setTargetAtTime(paused ? this.volume * 0.25 : this.volume, T, 0.15);
    const m = MIX[area]; for (const k of ['engine', 'vent', 'sea', 'wind', 'hum'] as const) this.g[k].gain.setTargetAtTime(m[k] * (k === 'engine' ? 0.25 + 0.75 * this.power : 1) * (inside && k !== 'engine' ? 0.6 : 1), T, 0.35);
    this.engLp.frequency.setTargetAtTime(m.cut, T, 0.4); this.rev.gain.setTargetAtTime(inside ? 0.05 : m.rev, T, 0.3);
    this.ship.gain.setTargetAtTime(Math.pow(1 - hush, 1.7), T, 0.25); this.shipLp.frequency.setTargetAtTime(200 + 15800 * Math.pow(1 - hush, 3), T, 0.25); this.tin.gain.setTargetAtTime(hush > 0.55 ? (hush - 0.55) * 0.022 : 0, T, 0.6);
    // 傾きの端で船体が軋む
    this.nextCreak -= dt * (1 + Math.min(3, Math.abs(roll) * 60)); if (this.nextCreak < 0) { this.nextCreak = 2.5 + Math.random() * 7; const a = Math.random() * 6.3, r = 2 + Math.random() * 5; const q = pos.clone(); q.x += Math.cos(a) * r; q.y += Math.random() * 2; q.z += Math.sin(a) * r; if (Math.random() < 0.72) this.creak(q, area === 'cabin' ? 1.2 : 0.8); else this.knock(q); }
    if (hush > 0.6) { this.nextHeart -= dt; if (this.nextHeart < 0) { this.nextHeart = 1.05 - hush * 0.35; const a = (hush - 0.55) * 1.1; this.tone('sine', 58, a, 0.16, this.master, 0, 38); this.tone('sine', 52, a * 0.7, 0.18, this.master, 0.2, 34); } }
  }
  /** 軋み: 引っかかっては滑る、細かい打音の連なり */
  creak(p: Vector3 | null, a = 1, bus: 'ship' | 'near' = 'ship'): void {
    const c = this.ctx; if (!c) return; const out = this.pan(p, 2.2, this[bus]); const dur = 0.5 + Math.random() * 1.6, n = c.sampleRate * dur | 0, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); const f0 = 38 + Math.random() * 60, f1 = f0 * (0.6 + Math.random() * 1.3); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / n; ph += (f0 + (f1 - f0) * t + Math.sin(t * 19) * 9) / c.sampleRate; if (ph > 1) { ph -= 1 + Math.random() * 0.25; d[i] = (0.6 + Math.random() * 0.4) * Math.sin(Math.PI * t); } }
    const s = c.createBufferSource(); s.buffer = b; for (const [f, q, g] of [[420 + Math.random() * 200, 14, 5], [980 + Math.random() * 400, 18, 3], [2100, 9, 0.9]]) { const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f; bf.Q.value = q; const k = c.createGain(); k.gain.value = g * a * 1.5; s.connect(bf).connect(k).connect(out); } s.start();
  }
  knock(p: Vector3 | null, a = 1): void { if (!this.ctx) return; const out = this.pan(p, 2.4, this.ship), f = 150 + Math.random() * 260, n = 1 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) for (const [k, g] of [[1, 0.24], [2.76, 0.13], [5.4, 0.06]]) this.tone('sine', f * k, g * a, 0.5 / Math.sqrt(k), out, i * (0.22 + Math.random() * 0.1)); }
  step(s: Surf, run: boolean): void {
    if (!this.ctx) return; const a = run ? 1 : 0.55, o = this.near;
    if (s === 'carpet') { this.burst('lowpass', 300, 0.7, 0.34 * a, 0.12, o); this.tone('sine', 85, 0.16 * a, 0.09, o, 0, 50); }
    else if (s === 'lino') { this.burst('bandpass', 1300 + Math.random() * 300, 1.4, 0.24 * a, 0.06, o); this.tone('sine', 130, 0.2 * a, 0.08, o, 0, 70); }
    else { this.burst('bandpass', 700, 1.5, 0.26 * a, 0.09, o); for (const k of [1, 2.3, 3.9]) this.tone('sine', (205 + Math.random() * 25) * k, 0.055 * a / k, 0.3, o); }
  }
  /** 乗客の濡れた足音。静けさの中でだけ聞こえる */
  wet(p: Vector3, a = 1): void { if (!this.ctx) return; const o = this.pan(p, 1.6, this.near); this.burst('lowpass', 900, 2, 0.8 * a, 0.13, o, 0, 240); this.burst('bandpass', 2300, 3, 0.22 * a, 0.1, o, 0.07, 900); this.tone('sine', 72, 0.34 * a, 0.14, o, 0, 45); }
  breath(p: Vector3): void { if (!this.ctx) return; const o = this.pan(p, 1, this.near); this.burst('bandpass', 700, 2.5, 0.4, 1.5, o, 0, 380); this.burst('bandpass', 420, 4, 0.3, 1.2, o, 1.7, 900); }
  cloth(p: Vector3 | null, a = 1): void { if (!this.ctx) return; const o = this.pan(p, 1.6, this.near); this.burst('bandpass', 2600, 0.8, 0.22 * a, 0.45, o, 0, 1500); for (let i = 0; i < 6; i++) this.tone('triangle', 2900 + Math.random() * 900, 0.02 * a, 0.05, o, 0.04 + i * 0.05); }
  door(p: Vector3 | null, heavy = false): void { if (!this.ctx) return; const o = this.pan(p, 2, this.near); this.burst('lowpass', heavy ? 260 : 500, 1, 0.7, heavy ? 0.5 : 0.18, o); if (heavy) { this.creak(p, 1.6, 'near'); for (const k of [1, 2.4, 4.1]) this.tone('sine', 118 * k, 0.2 / k, 0.9, o, 0.55); } else this.tone('sine', 160, 0.2, 0.12, o, 0, 90); }
  click(): void { if (this.ctx) this.burst('bandpass', 3000, 2, 0.12, 0.03, this.near); }
  can(p: Vector3): void { if (!this.ctx) return; const o = this.pan(p, 1.4, this.near); this.click(); for (const [t, f] of [[0.5, 340], [0.62, 420], [0.8, 300]]) { this.burst('bandpass', f * 3, 2, 0.5, 0.09, o, t); this.tone('triangle', f, 0.24, 0.12, o, t, f * 0.7); } }
  lampOff(p: Vector3 | null): void { if (!this.ctx) return; const o = this.pan(p, 2.5, this.near); this.burst('bandpass', 1800, 1, 0.4, 0.05, o); this.tone('square', 100, 0.1, 0.2, o, 0, 50); }
  chime(up = true): void { if (!this.ctx) return; (up ? [523, 659, 784, 1047] : [1047, 784, 659, 523]).forEach((f, i) => { this.tone('sine', f, 0.13, 1.4, this.near, i * 0.34); this.tone('sine', f * 2.01, 0.03, 0.7, this.near, i * 0.34); }); }
  /** 船内放送のこもった声。言葉は字幕で出す */
  voice(sec: number, at = 1.6, deep = false): void {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime + at, o = c.createOscillator(); o.type = 'sawtooth'; const g = c.createGain(); g.gain.value = 0; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420; const fs = [600, 1200, 2400].map((f) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 7; o.connect(b).connect(g); return b; }); g.connect(hp).connect(this.near);
    const V = [[750, 1200], [300, 2300], [340, 1300], [480, 1900], [500, 900]]; for (let t = 0; t < sec; t += 0.13) { const v = V[Math.random() * 5 | 0], q = t0 + t; o.frequency.setTargetAtTime((deep ? 78 : 172) * (1 + 0.12 * Math.sin(t * 2.2) - (t / sec) * 0.12), q, 0.05); fs[0].frequency.setTargetAtTime(v[0], q, 0.03); fs[1].frequency.setTargetAtTime(v[1], q, 0.03); g.gain.setTargetAtTime(Math.random() < 0.13 ? 0 : 0.42, q, 0.025); }
    g.gain.setTargetAtTime(0, t0 + sec, 0.05); o.start(t0); o.stop(t0 + sec + 0.4);
  }
  whistle(): void { const c = this.ctx; if (!c) return; const t = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.5, t + 0.5); g.gain.setValueAtTime(1.5, t + 5); g.gain.linearRampToValueAtTime(0, t + 6.6); const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 900; g.connect(b); b.connect(this.near); for (const f of [87.3, 110, 130.8, 174.6, 87.9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.93, t); o.frequency.linearRampToValueAtTime(f, t + 0.6); const k = c.createGain(); k.gain.value = 0.3; o.connect(k).connect(g); o.start(t); o.stop(t + 7); } }
  /** 小さな笛 */
  pea(p: Vector3 | null, a = 1): void { if (!this.ctx) return; const o = this.pan(p, 3, this.near); for (let i = 0; i < 26; i++) this.tone('sine', 2650 + (i % 2) * 160, 0.12 * a, 0.05, o, i * 0.034); }
  sting(): void { if (!this.ctx) return; for (const f of [61, 65, 92, 98, 1310, 1390]) this.tone(f > 1000 ? 'sine' : 'sawtooth', f, f > 1000 ? 0.05 : 0.2, 2.6, this.near, 0, f * 0.8, 0.02); this.burst('lowpass', 1200, 1, 0.8, 1.2, this.near, 0, 80); }
  crowd(): void { if (!this.ctx) return; const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.near); g.gain.setTargetAtTime(0.5, this.ctx.currentTime, 3); this.loop('bandpass', 480, 1.2, 0.4, g); this.loop('bandpass', 1100, 1.5, 0.14, g); for (let i = 0; i < 9; i++) setTimeout(() => { if (this.hush < 0.5) this.voice(1 + Math.random() * 1.6, 0, Math.random() < 0.5); }, 1500 + i * 1500); }
}
