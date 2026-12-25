// All sound is synthesised: engines, tyres, wind, impacts and a generative soundtrack.
import { rng } from './textures.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const SONGS = {
  menu: { bpm: 96, root: 45, scale: [0, 3, 5, 7, 10], prog: [0, -4, 3, -2], seed: 11, drums: .5, lead: .5 },
  harbour: { bpm: 122, root: 45, scale: [0, 2, 3, 7, 9], prog: [0, 5, -4, 3], seed: 23, drums: 1, lead: 1 },
  ridge: { bpm: 136, root: 43, scale: [0, 2, 4, 7, 9], prog: [0, 7, -3, 5], seed: 37, drums: 1, lead: 1, brk: 1 },
  nightmarket: { bpm: 128, root: 41, scale: [0, 1, 5, 7, 8], prog: [0, 0, 1, -2], seed: 53, drums: 1, lead: .8, acid: 1 },
};
const hz = n => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  constructor() { this.vol = { fx: .8, music: .55 }; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.ctx = new AC();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination); this.fx = c.createGain(); this.mus = c.createGain(); this.fx.connect(comp); this.mus.connect(comp); this.setVol();
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.fx); s.start(0, Math.random()); return { b, g }; };
    this.wind = loop('lowpass', 500, .4); this.tyre = loop('bandpass', 950, 3.5); this.tyre2 = loop('bandpass', 1500, 8); this.nos = loop('bandpass', 2600, .8); this.rumble = loop('lowpass', 120, 1); this.rain = loop('highpass', 2800, .3);
    const eng = pan => { const mix = c.createGain(), sh = c.createWaveShaper(), lp = c.createBiquadFilter(), g = c.createGain(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.6) * .9 + Math.sin(x * 9) * .05; } sh.curve = curve; lp.type = 'lowpass'; lp.Q.value = 1.4; g.gain.value = 0;
      const o = [['sawtooth', 1, .5], ['sawtooth', .5, .55], ['square', .25, .3], ['triangle', 1.5, .3], ['sawtooth', 2.01, .14]].map(([t, m, a]) => { const q = c.createOscillator(), h = c.createGain(); q.type = t; h.gain.value = a; q.connect(h).connect(mix); q.start(); return { q, m }; });
      mix.connect(sh).connect(lp).connect(g); let p = null; if (pan && c.createStereoPanner) { p = c.createStereoPanner(); g.connect(p).connect(this.fx); } else g.connect(this.fx); return { o, lp, g, p }; };
    this.engine = eng(false); this.rival = eng(true);
    const dl = this.delay = c.createDelay(1), fb = c.createGain(), dg = c.createGain(); fb.gain.value = .38; dg.gain.value = .3; dl.connect(fb).connect(dl); dl.connect(dg).connect(this.mus);
  }
  setVol() { if (!this.ctx) return; this.fx.gain.setTargetAtTime(this.vol.fx, this.ctx.currentTime, .05); this.mus.gain.setTargetAtTime(this.vol.music * .6, this.ctx.currentTime, .05); }
  set(p, v, t = .04) { p.setTargetAtTime(v, this.ctx.currentTime, t); }
  drive(c, rival, wet, on) { if (!this.ctx) return; const sp = Math.abs(c.v), S = v => on ? v : 0, f = (46 + c.rpm * 172) * c.spec.voice; for (const { q, m } of this.engine.o) this.set(q.frequency, f * m, .025); this.set(this.engine.lp.frequency, 260 + c.rpm * 1900 + c.throttle * 1700 + (c.boosting ? 900 : 0)); this.set(this.engine.g.gain, S(.1 + c.throttle * .13 + c.rpm * .05));
    this.set(this.wind.g.gain, S((sp / 90) ** 2 * .3)); this.set(this.wind.b.frequency, 300 + sp * 14); const sl = clamp((Math.abs(c.slip) - .12) * 3, 0, 1) * clamp(sp / 20, 0, 1) + (c.brake > .7 && sp > 15 ? .25 : 0); this.set(this.tyre.g.gain, S(sl * (wet ? .22 : .5))); this.set(this.tyre.b.frequency, 780 + sp * 5 + sl * 120); this.set(this.tyre2.g.gain, S(sl * (wet ? .05 : .3))); this.set(this.nos.g.gain, S(c.boosting ? .24 : 0), .07); this.set(this.rumble.g.gain, S(c.kerb ? .9 : 0), .02); this.set(this.rain.g.gain, S(wet === 2 ? .05 : 0));
    if (rival) { const g = S(clamp(1 - rival.dist / 45, 0, 1) ** 2 * .2); for (const { q, m } of this.rival.o) this.set(q.frequency, (46 + rival.c.rpm * 172) * rival.c.spec.voice * m * rival.dop, .04); this.set(this.rival.lp.frequency, 900 + rival.c.rpm * 1300); this.set(this.rival.g.gain, g); if (this.rival.p) this.set(this.rival.p.pan, rival.pan); } else this.set(this.rival.g.gain, 0); }
  quiet() { if (!this.ctx) return; for (const k of ['wind', 'tyre', 'tyre2', 'nos', 'rumble', 'rain', 'engine', 'rival']) this.set(this[k].g.gain, 0, .1); }
  hit(f, dur, vol, type = 'lowpass', q = 1, dest = this.fx, when = 0) { if (!this.ctx) return; const c = this.ctx, t = when || c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + .02); }
  tone(type, f0, f1, dur, vol, dest = this.fx, when = 0, lp = 0, send = 0) { if (!this.ctx) return; const c = this.ctx, t = when || c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur); let n = o; if (lp) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.Q.value = 5; b.frequency.setValueAtTime(lp, t); b.frequency.exponentialRampToValueAtTime(Math.max(90, lp * .22), t + dur); n = o.connect(b); } n.connect(g).connect(dest); if (send) g.connect(this.delay); o.start(t); o.stop(t + dur + .03); }
  crash(v) { const k = clamp(v / 22, .1, 1); this.hit(320, .32 * k + .1, k * 1.1); this.hit(2400, .16, k * .4, 'bandpass', 2); this.tone('sine', 110, 42, .22, k * .7); }
  beep(go) { this.tone('square', go ? 880 : 440, go ? 880 : 440, go ? .6 : .2, .16); this.tone('sine', go ? 1760 : 880, go ? 1760 : 880, go ? .5 : .15, .1); }
  ui(k) { this.tone('triangle', k ? 660 : 420, k ? 990 : 420, .09, .14); }
  token(n, bonus) { const k = [0, 2, 4, 7, 9, 12, 14][Math.min(6, n % 7)], f = 660 * 2 ** (k / 12); this.tone('triangle', f, f, .16, .13); this.tone('sine', f * 2, f * 2, .22, .07); if (bonus) for (let i = 0; i < 3; i++) this.tone('triangle', f * [1, 1.26, 1.5][i], f * [1, 1.26, 1.5][i], .4, .09, this.fx, this.ctx ? this.ctx.currentTime + .07 * (i + 1) : 0); }
  prize(kind) { const b = { nitro: 440, gas: 330, guard: 392, jackpot: 523 }[kind] || 440; if (!this.ctx) return; [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(kind === 'gas' ? 'sawtooth' : 'triangle', b * m, b * m, .22, kind === 'gas' ? .07 : .12, this.fx, this.ctx.currentTime + i * .055, kind === 'gas' ? 2400 : 0)); if (kind === 'gas') this.hit(900, .5, .5, 'bandpass', .8); }
  oil() { this.hit(420, .35, .5, 'lowpass', 2); this.tone('sine', 300, 95, .5, .22); }
  knock(kind) { if (kind === 'crate') { this.hit(700, .22, 1, 'bandpass', .9); this.hit(2100, .12, .5, 'bandpass', 1.5); this.tone('triangle', 170, 70, .18, .4); } else if (kind === 'drum') { this.tone('square', 190, 150, .3, .12); this.hit(1300, .2, .5, 'bandpass', 5); } else { this.hit(480, .1, .6, 'bandpass', 1.4); this.tone('triangle', 240, 130, .1, .18); } }
  shift() { this.hit(700, .07, .22, 'bandpass', 1.4); }
  pop() { this.hit(520, .09, .5, 'bandpass', 1.2); }

  play(id) { if (!this.ctx || this.song === id) return; this.song = id; clearInterval(this.timer); if (!id) return; const s = SONGS[id], R = rng(s.seed), C = this.ctx; let step = 0, next = C.currentTime + .1; const sp = 60 / s.bpm / 4;
    // phrases are generated once from the seed so each circuit keeps its own tune
    const riff = [0, 1].map(() => Array.from({ length: 32 }, (_, i) => R() < (i % 4 === 0 ? .85 : .42) ? (R() * s.scale.length | 0) + (R() < .3 ? 5 : 0) : -1)), bass = Array.from({ length: 16 }, (_, i) => i % 4 === 2 || (i % 2 === 0 && R() < .5) || i === 0 || R() < .15 ? (R() < .22 ? 12 : 0) : -1), note = k => s.scale[k % s.scale.length] + 12 * (k / s.scale.length | 0);
    const tick = () => { if (C.state !== 'running') { next = C.currentTime + .1; return; } while (next < C.currentTime + .16) { const bar = step >> 4, i = step % 16, sec = (bar >> 3) % 4, root = s.root + s.prog[bar % 4], t = next + (i % 2 ? sp * .08 : 0), M = this.mus, full = sec > 0 || bar >= 32;
        if (s.drums === 1) { const k = s.brk ? [0, 6, 10].includes(i) : i % 4 === 0; if (k && !(sec === 3 && bar % 8 > 5)) { this.tone('sine', 150, 42, .26, .95, M, t); this.hit(1600, .02, .2, 'highpass', 1, M, t); } if (i === 4 || i === 12) { this.hit(1900, .17, .5, 'bandpass', .7, M, t); this.tone('triangle', 210, 150, .1, .3, M, t); } if (full) this.hit(8500, i % 4 === 2 ? .12 : .035, i % 2 ? .1 : .17, 'highpass', 1, M, t); if (bar % 8 === 7 && i > 11) this.hit(1500 + i * 120, .09, .3, 'bandpass', 1, M, t); }
        else { if (i === 0 || i === 10) this.tone('sine', 110, 45, .3, .6, M, t); if (i % 4 === 2) this.hit(7500, .05, .09, 'highpass', 1, M, t); if (i === 8) this.hit(1500, .22, .16, 'bandpass', .8, M, t); }
        const b = bass[i]; if (b >= 0) this.tone('sawtooth', hz(root - 12 + b), hz(root - 12 + b), sp * 1.7, .4, M, t, s.acid ? 500 + 1500 * (.5 + .5 * Math.sin(step * .11)) : 620 + (full ? 300 : 0));
        if (i === 0) for (const k of [0, s.scale[2] > 3 ? 7 : s.scale[2], 7, 14]) { this.tone('sawtooth', hz(root + 12 + k) * 1.003, hz(root + 12 + k) * 1.003, sp * 15, .06, M, t, 1500); this.tone('sawtooth', hz(root + 12 + k) * .996, hz(root + 12 + k) * .996, sp * 15, .06, M, t, 1100); }
        const r = riff[sec % 2][step % 32]; if (r >= 0 && (sec !== 0 || s.drums < 1)) this.tone(sec === 2 ? 'sawtooth' : 'square', hz(root + 24 + note(r)), hz(root + 24 + note(r)), sp * 2.2, .1 * s.lead, M, t, 2600, 1);
        next += sp; step++; } }; this.timer = setInterval(tick, 45); tick(); }
}
