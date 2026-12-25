// Things on the road: tokens and prizes to collect, hazards to avoid. Rules only, no rendering, so it can be tested without a browser.
import { clamp } from './track.js';

export const TOKEN = 5, RUN_BONUS = 25, JACKPOT = 150, GAS_TIME = 3.2, GUARD_TIME = 14;
// r: pickup or contact radius. back: seconds until it returns.
export const KINDS = {
  token: { r: 1.0, back: 14 }, nitro: { r: 1.25, back: 9 }, gas: { r: 1.25, back: 9 }, guard: { r: 1.25, back: 9 }, jackpot: { r: 1.25, back: 14 },
  oil: { r: 1.7, back: 0, hazard: true }, drum: { r: .4, back: 12, hazard: true, slow: .93 }, cone: { r: .28, back: 12, hazard: true, slow: .97 }, crate: { r: .62, back: 12, hazard: true, slow: .84 },
};
const PRIZES = ['nitro', 'gas', 'guard', 'jackpot'];
const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// The same layout every race, so a circuit can be learned. Hazards only sit where the road is nearly straight and always leave a clear side.
export function layItems(T, seed = 1) {
  const R = seeded(seed * 977 + 5), list = [], blocks = [], runs = [], lim = T.half - 1.5;
  const put = (kind, s, d, extra) => { const p = T.pointAt(s, clamp(d, -lim, lim)); list.push({ kind, s, d: clamp(d, -lim, lim), x: p.x, y: p.y, z: p.z, h: p.h, gone: 0, ...extra }); };
  const straight = s => { for (let q = s - 45; q < s + 25; q += 3) if (Math.abs(T.lerpAt(T.curv, q)) > .0075) return false; return true; };
  const order = ['run', 'haz', 'run', 'prize', 'haz', 'run', 'prize', 'haz']; let k = 0, hz = R() * 3 | 0, s = 130;
  while (s < T.len - 120) {
    const what = order[k++ % order.length];
    if (what === 'run') { const id = runs.length, n = 7, d0 = T.lerpAt(T.line, s) * .8 + (R() - .5) * 3, sw = (R() - .5) * 5; for (let i = 0; i < n; i++) { const q = s + i * 6; put('token', q, d0 + sw * Math.sin(i / (n - 1) * Math.PI), { run: id }); } runs.push({ n, got: 0, t: -99 }); s += 42 + 55; }
    else if (what === 'prize') { const a = R() * 4 | 0, n = 3; for (let i = 0; i < n; i++) put(PRIZES[(a + i) % 4], s, (i - 1) * T.half * .56); s += 75; }
    else { let q = s, ok = false; for (; q < s + 220 && q < T.len - 120; q += 6) if (ok = straight(q)) break; if (!ok) { s += 30; continue; }
      const side = R() < .5 ? -1 : 1, kind = ['oil', 'cone', 'crate'][hz++ % 3]; let lo, hi;
      if (kind === 'oil') { const d = side * (1.2 + R() * 2.2); put('oil', q, d, { turn: R() * 6.28 }); put('drum', q + 3.4, d + side * 2.3, { lie: 1 }); lo = d - 1.8; hi = d + 1.8; if (side > 0) hi += 1.2; else lo -= 1.2; }
      else if (kind === 'cone') { const d = side * (T.half - 1.6); for (let i = 0; i < 4; i++) put('cone', q + i * 2.6, d - side * i * 1.15); lo = Math.min(d, d - side * 3.45); hi = Math.max(d, d - side * 3.45); }
      else { const d = side * (1 + R() * 3); put('crate', q, d - .72, { turn: .12 }); put('crate', q + .3, d + .72, { turn: -.2 }); lo = d - 1.4; hi = d + 1.4; }
      blocks.push({ s: q, lo, hi, id: blocks.length }); s = q + 85; }
  }
  const cells = new Map(), size = 12; for (const o of list) { const c = Math.floor(o.s / size); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(o); }
  return { list, blocks, runs, cells, size, last: Math.ceil(T.len / size) };
}
export function resetItems(I) { for (const o of I.list) { o.gone = 0; o.hit = null; } for (const r of I.runs) { r.got = 0; r.t = -99; } }

// Where a rival should steer to pass the next hazard, or null when the way is clear.
export function dodge(I, T, s, d, reach) {
  for (const b of I.blocks) { let ds = b.s - s; if (ds < -T.len / 2) ds += T.len; if (ds < -9 || ds > reach) continue; if (d < b.lo - 1.7 || d > b.hi + 1.7) return { b, d }; const lim = T.half - 1.2, L = b.lo - 1.9, H = b.hi + 1.9, okL = L > -lim, okH = H < lim; return { b, d: okL && (!okH || d - L < H - d) ? L : H }; }
  return null;
}

// `on(kind, car, item, bonus)` reports what happened. Tokens and jackpots only matter to the player, so rivals leave them alone.
export function stepItems(I, cars, now, on) {
  for (const c of cars) {
    if (c.ghost) continue; const cell = Math.floor(c.pr.s / I.size), fx = Math.sin(c.h), fz = Math.cos(c.h);
    for (let k = -1; k <= 1; k++) { const row = I.cells.get((cell + k + I.last) % I.last); if (!row) continue;
      for (const o of row) {
        if (o.gone > now) continue; const K = KINDS[o.kind]; if (!c.isPlayer && (o.kind === 'token' || o.kind === 'jackpot')) continue;
        const dx = o.x - c.x, dz = o.z - c.z, along = dx * fx + dz * fz, side = -dx * fz + dz * fx; if (Math.abs(along) > 2.2 + K.r || Math.abs(side) > .92 + K.r) continue;
        if (o.kind === 'oil') { if (c.oilAt === o && now - c.oilT < 3) continue; c.oilAt = o; c.oilT = now; if (Math.abs(c.v) < 8) continue; if (c.guard > 0) { on('saved', c, o); continue; } c.slick = 1.15; c.slickDir = side > 0 ? -1 : 1; on('oil', c, o); continue; }
        o.gone = now + K.back;
        if (K.hazard) { o.hit = { vx: c.vx, vz: c.vz, side, t: now }; if (!(c.guard > 0)) { c.vx *= K.slow; c.vz *= K.slow; } on(o.kind, c, o); continue; }
        if (o.kind === 'nitro') c.nitro = 1; else if (o.kind === 'gas') c.over = GAS_TIME; else if (o.kind === 'guard') { c.guard = GUARD_TIME; c.slick = 0; }
        let bonus = 0; if (o.kind === 'token') { const r = I.runs[o.run]; if (now - r.t > 6) r.got = 0; r.t = now; if (++r.got === r.n) { bonus = RUN_BONUS; r.got = 0; } }
        on(o.kind, c, o, bonus);
      } }
  }
}
