import * as THREE from 'three';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Tileable value noise
export function tileNoise(size, cells, seed, oct = 4) {
  const out = new Float32Array(size * size); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, cells *= 2, amp *= .5) {
    const r = rng(seed + o * 91), g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r(); tot += amp;
    for (let y = 0; y < size; y++) { const fy = y / size * cells, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y0 = (iy % cells) * cells, y1 = ((iy + 1) % cells) * cells;
      for (let x = 0; x < size; x++) { const fx = x / size * cells, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x0 = ix % cells, x1 = (ix + 1) % cells;
        const a = g[y0 + x0] + (g[y0 + x1] - g[y0 + x0]) * sx, b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * sx; out[y * size + x] += (a + (b - a) * sy) * amp; } } }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
// Smooth 2D noise for terrain
export function noise2(x, z, seed = 0) { const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed * 1274126177; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }
export function fbm(x, z, o = 5, seed = 0) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += noise2(x, z, seed + i) * a; x *= 2.03; z *= 2.03; a *= .5; } return s; }

export function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
export function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) { const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }

export function normalFrom(h, size, k) {
  return tex(canvas(size, size, (x) => { const im = x.createImageData(size, size), d = im.data;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const l = h[j * size + (i + size - 1) % size], r = h[j * size + (i + 1) % size], u = h[((j + size - 1) % size) * size + i], b = h[((j + 1) % size) * size + i]; let nx = (l - r) * k, ny = (b - u) * k; const n = 1 / Math.hypot(nx, ny, 1), p = (j * size + i) * 4; d[p] = 127.5 + nx * n * 127.5; d[p + 1] = 127.5 + ny * n * 127.5; d[p + 2] = 127.5 + n * 127.5; d[p + 3] = 255; }
    x.putImageData(im, 0, 0); }), { srgb: false });
}

// Road surface: u runs across the road, v along it (24 m per tile)
export function roadTextures(width, wet, tint, size = 1024) {
  const N = size, fine = tileNoise(N, 256, 3, 2), mid = tileNoise(N, 16, 9, 4), low = tileNoise(N, 4, 21, 4), R = rng(8);
  const albedo = canvas(N, N, x => {
    const im = x.createImageData(N, N), d = im.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, u = i / N * 2 - 1, track = Math.exp(-(((Math.abs(u) - .33) / .13) ** 2)) * .1; let v = (tint * (.84 + fine[k] * .3) * (.84 + mid[k] * .34)) * (1 - track); const g = fine[k] > .84 ? 1.12 : 1; v *= g; d[k * 4] = v * 1.01; d[k * 4 + 1] = v; d[k * 4 + 2] = v * 1.02; d[k * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
    x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(N * .12, N * .2, N * .2, N * .27); x.fillStyle = 'rgba(255,255,255,.03)'; x.fillRect(N * .62, N * .6, N * .24, N * .18);
    x.strokeStyle = 'rgba(10,10,10,.42)'; for (let c = 0; c < 5; c++) { let px = R() * N, py = R() * N; x.lineWidth = 1 + R() * 1.4; x.beginPath(); x.moveTo(px, py); for (let q = 0; q < 14; q++) { px += (R() - .5) * 26; py += R() * 26; x.lineTo(px, py); } x.stroke(); }
    const M = N / width, L = (c, w, y0, y1) => { x.fillStyle = 'rgba(226,222,208,.86)'; x.fillRect(N / 2 + c * M - w * M / 2, y0 * N, w * M, (y1 - y0) * N); };
    const h = width / 2; L(-h + .55, .16, 0, 1); L(h - .55, .16, 0, 1); for (const lane of [-width / 6, width / 6]) for (const y of [.08, .58]) L(lane, .14, y, y + .17);
    x.globalCompositeOperation = 'destination-out'; x.globalCompositeOperation = 'source-over'; for (let q = 0; q < 2600; q++) { const v = tint * (.6 + R() * .5); x.fillStyle = `rgba(${v},${v},${v},.55)`; x.fillRect(R() * N, R() * N, 1 + R() * 4, 1 + R() * 4); }
  });
  const rough = canvas(N / 2, N / 2, x => { const n = N / 2, im = x.createImageData(n, n), d = im.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * 2 * N + i * 2; let r = .82 + fine[k] * .16; const p = Math.min(1, Math.max(0, (low[k] - .5) * 7 + .35)); if (wet === 2) r = .5 - p * .42 + fine[k] * .06; else if (wet === 1) r = .86 - p * .4 + fine[k] * .08; const g = Math.max(8, r * 255); d[(j * n + i) * 4] = d[(j * n + i) * 4 + 1] = d[(j * n + i) * 4 + 2] = g; d[(j * n + i) * 4 + 3] = 255; } x.putImageData(im, 0, 0); });
  const o = { map: tex(albedo, { aniso: 16 }), rough: tex(rough, { srgb: false, aniso: 8 }), normal: normalFrom(tileNoise(512, 128, 5, 2), 512, 1.6) }; o.normal.anisotropy = 8; return o;
}

export function noiseTexture(size = 512, lo = .6, hi = 1, seed = 4) { const a = tileNoise(size, 8, seed, 6); return tex(canvas(size, size, x => { const im = x.createImageData(size, size); for (let i = 0; i < a.length; i++) { const v = 255 * (lo + (hi - lo) * Math.min(1, Math.max(0, (a[i] - .25) * 2))); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); })); }

export function pavingTexture() { return tex(canvas(512, 512, x => { const n = tileNoise(512, 64, 6, 3), R = rng(5); x.fillStyle = '#8d8984'; x.fillRect(0, 0, 512, 512); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = 128 + R() * 30; x.fillStyle = `rgb(${v},${v * .98},${v * .94})`; x.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61); } const im = x.getImageData(0, 0, 512, 512); for (let i = 0; i < n.length; i++) for (let c = 0; c < 3; c++) im.data[i * 4 + c] *= .75 + n[i] * .45; x.putImageData(im, 0, 0); })); }

export function softDot(size = 128, pow = 2) { return tex(canvas(size, size, x => { const im = x.createImageData(size, size); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const r = Math.hypot(i / (size - 1) * 2 - 1, j / (size - 1) * 2 - 1), a = Math.max(0, 1 - r) ** pow, k = (j * size + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = a * 255; } x.putImageData(im, 0, 0); }), { repeat: false }); }

// Made-up shop and venue names, drawn as glowing signs on one shared sheet (4 x 4)
export const SIGNS = ['NOODLE HOUR', 'HOTEL ORIEL', 'MOTH CLUB', 'LANTERN CAFE', 'KIOSK 24', 'BATHS', 'VINYL & TEA', 'PEARL BAR', 'SILK ROW', 'NIGHT FISH', 'ARCADIUM', 'DUMPLINGS', 'OUTER LOOP', 'LUMEN', 'TWO CRANES', 'LATE BAKERY'];
export function signSheet() {
  const cols = ['#ff5a3c', '#ffd35c', '#4fe3d0', '#ff8fb1', '#fff1d6', '#7fb8ff'];
  return tex(canvas(1024, 2048, x => { x.fillStyle = '#050505'; x.fillRect(0, 0, 1024, 2048);
    SIGNS.forEach((t, i) => { const cx = (i % 4) * 256, cy = (i >> 2) * 512, col = cols[(i * 5 + (i >> 2)) % 6], solid = i % 3 === 1; x.save(); x.translate(cx, cy);
      x.fillStyle = solid ? col : '#0b0c10'; x.fillRect(10, 10, 236, 492); x.strokeStyle = solid ? '#1a1012' : col; x.lineWidth = 9; x.strokeRect(24, 24, 208, 464);
      x.translate(128, 256); x.rotate(Math.PI / 2); x.fillStyle = solid ? '#1a1012' : col; let f = 150; do { x.font = `800 ${f}px "Barlow Condensed","Arial Narrow",sans-serif`; f -= 4; } while (x.measureText(t).width > 420); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 8); x.restore(); }); }), { repeat: false });
}
export function chevronTexture() { return tex(canvas(256, 256, x => { x.fillStyle = '#15171a'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#ffb21a'; x.beginPath(); for (const o of [0]) { x.moveTo(60 + o, 24); x.lineTo(140 + o, 24); x.lineTo(214 + o, 128); x.lineTo(140 + o, 232); x.lineTo(60 + o, 232); x.lineTo(134 + o, 128); } x.fill(); }), { repeat: false }); }
