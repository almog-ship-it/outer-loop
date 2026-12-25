// Arcade handling model, rival drivers and race rules. Pure maths, stepped at a fixed 120 Hz.
import { clamp, lerp, wrapAngle } from './track.js';
import { dodge } from './items.js';

export const CARS = [
  { id: 'kestrel', name: 'Kestrel GT', kind: 'Front-engine grand tourer', price: 0, top: 77, acc: 12.4, grip: 25, drift: 1.45, nitro: 1.0, body: 'gt', gears: 6, voice: 0.95 },
  { id: 'hikaro', name: 'Mora S4', kind: 'Rally-bred hatch', price: 6000, top: 74, acc: 13.4, grip: 27, drift: 1.4, nitro: 1.0, body: 'hatch', gears: 6, voice: 1.12 },
  { id: 'brute', name: 'Ironhart 71', kind: 'Big-block muscle', price: 12000, top: 82, acc: 14.2, grip: 23.5, drift: 1.65, nitro: 1.15, body: 'muscle', gears: 5, voice: 0.7 },
  { id: 'vanta', name: 'Vesper R', kind: 'Mid-engine wedge', price: 26000, top: 88, acc: 15.2, grip: 28, drift: 1.4, nitro: 1.2, body: 'wedge', gears: 7, voice: 1.3 },
];
export const UPGRADES = [['engine', 'Engine'], ['tyres', 'Tyres'], ['nitro', 'Nitro']];

export function makeSpec(car, up = {}) {
  const e = up.engine | 0, t = up.tyres | 0, n = up.nitro | 0;
  return { ...car, top: car.top * (1 + e * 0.02), acc: car.acc * (1 + e * 0.05), grip: car.grip * (1 + t * 0.035), nitro: car.nitro * (1 + n * 0.12) };
}

export function makeCar(spec, isPlayer) {
  return { spec, isPlayer, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, yr: 0, st: 0, v: 0, vl: 0, slip: 0, drift: false, driftScore: 0, driftTime: 0, nitro: isPlayer ? 0.5 : 0.6, boosting: false, over: 0, guard: 0, slick: 0, slickDir: 1,
    throttle: 0, brake: 0, gear: 1, rpm: 0.1, shift: 0, pr: { i: null, s: 0, d: 0, rx: 0, rz: 0 }, prog: 0, lapStart: 0, lastLap: 0, bestLap: 0, laps: 0, finished: 0, stuck: 0, wrong: 0,
    wheel: 0, pitch: 0, roll: 0, ax: 0, hitWall: 0, hitCar: 0, hitSide: 0, draft: 0, px: 0, py: 0, pz: 0, ph: 0, ai: null, inp: { steer: 0, throttle: 0, brake: 0, hand: false, nitro: false } };
}

export function placeCar(c, T, s, d) {
  const p = T.pointAt(s, d); c.x = c.px = p.x; c.z = c.pz = p.z; c.y = c.py = p.y; c.h = c.ph = p.h; c.vx = c.vz = c.yr = c.st = c.v = c.vl = 0; c.drift = false;
  c.pr.i = null; T.project(c.x, c.z, null, c.pr);
}

export function stepCar(c, T, dt, frozen) {
  const S = c.spec, I = c.inp;
  c.px = c.x; c.py = c.y; c.pz = c.z; c.ph = c.h;
  const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -fz, rz = fx;
  let vf = c.vx * fx + c.vz * fz, vl = c.vx * rx + c.vz * rz;
  const v0 = vf, sp = Math.abs(vf);
  const rate = Math.abs(I.steer) > Math.abs(c.st) || I.steer * c.st < 0 ? 5.5 : 8;
  c.st += clamp(I.steer - c.st, -rate * dt, rate * dt);
  c.throttle = I.throttle; c.brake = I.brake;
  if (frozen) { c.rpm = lerp(c.rpm, 0.12 + I.throttle * 0.75 + (I.throttle > .5 ? Math.random() * .06 : 0), dt * 6); c.nitroOn = false; return; }

  // Longitudinal
  c.over = Math.max(0, c.over - dt); c.guard = Math.max(0, c.guard - dt); c.slick = Math.max(0, c.slick - dt);
  const extra = c.over > 0 && I.brake < 0.1; // extra gas from a jerrycan costs no nitro
  c.boosting = extra || (I.nitro && c.nitro > 0.01 && I.throttle > 0.1 && vf > 5);
  if (c.boosting && !extra) c.nitro = Math.max(0, c.nitro - dt * 0.3 / S.nitro);
  const top = S.top * (extra ? 1.26 : c.boosting ? 1.21 : 1) * (1 + c.draft * 0.05) * (c.pace || 1);
  c.shift = Math.max(0, c.shift - dt);
  let a = 0;
  const gas = extra ? 1 : I.throttle;
  if (gas > 0) a += (c.slick > 0 ? 0.35 : 1) * gas * (S.acc * (1 - Math.min(1.2, (Math.max(vf, 0) / top) ** 1.9)) * (c.shift > 0 ? 0.35 : 1) + (extra ? 14 : c.boosting ? 11.5 : 0));
  if (I.brake > 0) a -= vf > 1 ? I.brake * 25 : I.brake * 9 * (1 - Math.min(1, -vf / 14));
  if (I.throttle < 0.1 && I.brake < 0.1) a -= Math.sign(vf) * Math.min(sp / dt, 2.2 + sp * 0.03);
  if (vf > top) a -= (vf - top) * 1.2;
  a -= T.lerpAt(T.slope, c.pr.s) * 9.8 * 0.6 * Math.sign(fx * T.tx[c.pr.i] + fz * T.tz[c.pr.i]);
  if (I.hand) a -= Math.sign(vf) * Math.min(sp / dt, 7);
  vf += a * dt;

  // Lateral: grip until the tail is thrown out, then a held slide
  const slip = Math.atan2(vl, Math.max(6, sp));
  if (!c.drift && sp > 15 && Math.abs(c.st) > 0.25 && (I.hand || (I.brake > 0.5 && Math.abs(c.st) > 0.75 && sp > 24))) c.drift = true;
  if (c.drift && ((Math.abs(slip) < 0.09 && !I.hand && c.driftTime > 0.35) || sp < 9)) c.drift = false;
  const grip = S.grip * (c.draft > .5 ? .97 : 1);
  const maxYaw = Math.min(1.75, grip / Math.max(sp, 7)) * clamp(sp / 7, 0, 1);
  let yt = c.st * maxYaw * Math.sign(vf || 1);
  if (c.drift) { yt *= S.drift; const over = Math.max(0, Math.abs(slip) - 0.62); if (yt * slip < 0) {} yt *= clamp(1 - over * 3, 0.15, 1); }
  else if (sp > 20 && Math.abs(c.st) < 0.12) { // light lane assist so a keyboard feels calm on the straights
    const err = wrapAngle(Math.atan2(T.tx[c.pr.i], T.tz[c.pr.i]) - c.h); if (Math.abs(err) < 0.35) yt -= err * 1.1;
  }
  if (c.slick > 0) yt = yt * 0.4 + c.slickDir * Math.sin((1.15 - c.slick) * 7.5) * 0.85 * Math.min(1, sp / 20) * Math.min(1, c.slick * 2.5); // the tail swings out and back on oil
  c.yr += (yt - c.yr) * Math.min(1, dt * (c.drift ? 5.5 : 10));
  c.h -= c.yr * dt; // positive yaw rate turns right, heading grows to the left
  const k = c.slick > 0 ? 1.5 + 6 * (1 - Math.min(1, c.slick * 2)) : c.drift ? 1.75 : 9.5, keep = Math.exp(-k * dt), nl = vl * keep;
  // rotate the velocity frame with the car, then bleed side speed back into forward speed
  const back = Math.sqrt(Math.max(0, vf * vf + (vl * vl - nl * nl) * (c.drift ? 0.72 : 0.92))) * Math.sign(vf || 1);
  vf = sp > 3 ? back : vf; vl = nl;
  c.vx = fx * vf + rx * vl; c.vz = fz * vf + rz * vl;
  c.x += c.vx * dt; c.z += c.vz * dt;
  c.slip = slip;

  // Road, kerbs and walls
  const oldS = c.pr.s; T.project(c.x, c.z, c.pr.i, c.pr);
  let dsn = c.pr.s - oldS; if (dsn > T.len / 2) dsn -= T.len; if (dsn < -T.len / 2) dsn += T.len; c.prog += dsn;
  const ang = wrapAngle(c.h - Math.atan2(T.tx[c.pr.i], T.tz[c.pr.i]));
  const lim = T.wall - 0.95 - Math.abs(Math.sin(ang)) * 1.1;
  c.hitWall = 0;
  if (Math.abs(c.pr.d) > lim) {
    const sg = Math.sign(c.pr.d), push = Math.abs(c.pr.d) - lim;
    c.x -= c.pr.rx * sg * push; c.z -= c.pr.rz * sg * push;
    const vn = (c.vx * c.pr.rx + c.vz * c.pr.rz) * sg;
    if (vn > 0) {
      c.vx -= c.pr.rx * sg * vn * 1.22; c.vz -= c.pr.rz * sg * vn * 1.22;
      const loss = 1 - Math.min(0.45, vn * 0.022); c.vx *= loss; c.vz *= loss;
      c.hitWall = vn; c.hitSide = sg; c.drift = false;
      if (Math.abs(ang) < 1.4 && sp > 6) c.h += clamp(-ang, -1, 1) * Math.min(0.5, 0.06 + vn * 0.012);
    }
    c.pr.d = lim * sg;
  }
  c.kerb = Math.abs(c.pr.d) > T.half - 0.7 && Math.abs(c.pr.d) < T.half + 1 && sp > 8;
  c.y = T.lerpAt(T.py, c.pr.s) - T.lerpAt(T.bank, c.pr.s) * c.pr.d;

  // Drift reward
  if (c.drift) { c.driftTime += dt; const g = Math.abs(slip) * sp * dt; c.driftScore += g * 6; c.nitro = Math.min(1, c.nitro + g * 0.012 * S.nitro); } else { c.driftTime = 0; }
  c.nitro = Math.min(1, c.nitro + dt * (0.02 + c.draft * 0.04) * (c.boosting ? 0 : 1));

  // Gears and revs
  const gr = S.gears, r = clamp(sp / S.top, 0, 1.2), edge = g => (g / gr) ** 1.25;
  let g = c.gear; if (g < gr && r > edge(g) * 0.985) { g++; c.shift = 0.12; } else if (g > 1 && r < edge(g - 1) * 0.8) g--;
  c.gear = g; const lo = g > 1 ? edge(g - 1) * 0.5 : 0, tr = clamp(0.14 + 0.86 * (r - lo) / (edge(g) - lo), 0.12, 1.03);
  c.rpm = lerp(c.rpm, c.shift > 0 ? tr * 0.8 : tr, Math.min(1, dt * 14));

  // Body motion for the renderer
  c.v = vf; c.vl = vl; const along = (vf - v0) / dt;
  c.ax = lerp(c.ax, along, Math.min(1, dt * 6));
  c.pitch = lerp(c.pitch, clamp(-c.ax * 0.0021, -0.035, 0.045), Math.min(1, dt * 7));
  c.roll = lerp(c.roll, clamp(c.yr * sp * 0.0017 + (c.drift ? slip * 0.03 : 0), -0.06, 0.06), Math.min(1, dt * 6));
  c.wheel += vf / 0.345 * dt;
  c.wrong = Math.cos(ang) < -0.2 && sp > 5 ? c.wrong + dt : 0;
}

export function collide(cars) {
  for (const c of cars) c.hitCar = 0;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j]; if (a.ghost || b.ghost || (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 36) continue;
    for (const oa of [-1.25, 0, 1.25]) for (const ob of [-1.25, 0, 1.25]) {
      const ax = a.x + Math.sin(a.h) * oa, az = a.z + Math.cos(a.h) * oa, bx = b.x + Math.sin(b.h) * ob, bz = b.z + Math.cos(b.h) * ob;
      let dx = bx - ax, dz = bz - az; const d = Math.hypot(dx, dz) || 0.01, R = 1.94; if (d >= R) continue;
      dx /= d; dz /= d; const p = (R - d) * 0.5 * 0.6; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p;
      const rv = (a.vx - b.vx) * dx + (a.vz - b.vz) * dz; if (rv <= 0) continue;
      const J = rv * 0.58; a.vx -= dx * J; a.vz -= dz * J; b.vx += dx * J; b.vz += dz * J;
      a.hitCar = Math.max(a.hitCar, rv); b.hitCar = Math.max(b.hitCar, rv); a.hx = b.hx = (ax + bx) / 2; a.hz = b.hz = (az + bz) / 2;
    }
  }
}

// Rival driver: follows the racing line with the same controls the player has.
export function drive(c, T, cars, dt, skill = 1, items = null, care = .9) {
  const A = c.ai || (c.ai = { off: (Math.random() - 0.5) * 2, side: 0, seed: Math.random() * 100 }), I = c.inp, sp = Math.max(0, c.v);
  A.seed += dt;
  let want = 0, block = 1e9;
  for (const o of cars) {
    if (o === c || o.ghost) continue; let ds = o.prog - c.prog; if (Math.abs(ds) > 40) continue;
    const dd = o.pr.d - c.pr.d;
    if (ds > 0 && ds < 7 + Math.max(0, c.v - o.v) * 1.6 && Math.abs(dd) < 2.5) { want = (dd > 0 ? -1 : 1) * 3.1 + (Math.abs(o.pr.d) > T.half - 3 ? -Math.sign(o.pr.d) * 2 : 0); if (ds < 6.5) block = Math.min(block, o.v + 1); }
    else if (Math.abs(ds) < 5 && Math.abs(dd) < 3) want = -Math.sign(dd) * 1.4;
  }
  A.side = lerp(A.side, want, Math.min(1, dt * 2.6));
  const look = 7 + sp * 0.42, tgtS = c.pr.s + look, lim = T.half - 1.4;
  let d = clamp(T.lerpAt(T.line, tgtS) * 0.92 + A.side + A.off * 0.5 + Math.sin(A.seed * 0.4) * 0.35, -lim, lim);
  if (items) { // see hazards coming, but not every time
    const z = dodge(items, T, c.pr.s, d, 22 + sp * 1.5); if (z && A.block !== z.b.id) { A.block = z.b.id; A.sees = Math.random() < care; }
    A.dodge = lerp(A.dodge || 0, z && A.sees ? z.d - d : 0, Math.min(1, dt * 3.2)); d = clamp(d + A.dodge, -lim, lim);
  }
  const p = T.pointAt(tgtS, d);
  const err = wrapAngle(Math.atan2(p.x - c.x, p.z - c.z) - c.h);
  const yaw = -2 * Math.max(sp, 5) * Math.sin(err) / look, maxYaw = Math.min(1.75, c.spec.grip / Math.max(sp, 7)) * clamp(sp / 7, 0.2, 1);
  I.steer = clamp(yaw / maxYaw * 1.15, -1, 1);
  const vt = Math.min(T.lerpAt(T.vmax, c.pr.s + sp * 0.12) * Math.sqrt(c.spec.grip / 24) * 0.96 * skill, block);
  I.throttle = sp < vt - 0.5 ? 1 : sp < vt ? 0.5 : 0; I.brake = sp > vt + 1.5 ? clamp((sp - vt) / 6, 0.2, 1) : 0; I.hand = false;
  I.nitro = c.nitro > (A.burn ? 0.05 : 0.55) && vt > sp + 14 && sp > 25 && Math.abs(I.steer) < 0.3; A.burn = I.nitro;
  c.stuck = sp < 4 ? c.stuck + dt : 0;
}

export function resetCar(c, T) { const s = c.pr.s, pr = c.prog; placeCar(c, T, s, clamp(c.pr.d, -T.half + 2, T.half - 2)); c.prog = pr; c.stuck = 0; const v = 14; c.vx = Math.sin(c.h) * v; c.vz = Math.cos(c.h) * v; }
