// Procedural cars. Each body is one smooth B-spline surface; windows, shut lines and lights are drawn
// as masks and projected on to it, so edges stay sharp without any imported models.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from './track.js';

// Station rows: z, half width, floor, shoulder height, top height, roof half width
const BODIES = {
  gt: { wf: 1.42, wr: -1.34, r: 0.345, tw: 0.27, track: 0.79, rim: 'split', st: [
      [-2.24,.55,.52,.72,.74,.4],[-2.26,.88,.36,.84,.88,.74],[-2.12,.95,.26,.93,.99,.8],[-1.75,1.0,.22,.965,1.02,.8],[-1.3,1.02,.19,.97,1.09,.74],[-.85,.97,.17,.93,1.26,.66],[-.3,.94,.16,.9,1.36,.61],[.2,.94,.16,.89,1.34,.6],[.62,.95,.16,.88,1.13,.64],[1.0,.98,.16,.89,.93,.72],[1.42,1.0,.16,.88,.9,.76],[1.85,.97,.16,.78,.82,.74],[2.15,.9,.17,.66,.7,.68],[2.34,.74,.22,.55,.57,.54],[2.33,.4,.34,.45,.46,.3]],
    dlo: [[-1.22,1.0],[-.95,1.13],[-.45,1.235],[.05,1.225],[.42,1.09],[.74,.945],[.2,.94],[-.6,.965]], pillar: [[-.52,.045]],
    ws: [[.3,.53],[.93,.66]], rs: [[-1.42,.6],[-.68,.55]], hood: [1.0,2.12,.62], door: [[.72,.9],[.66,.3],[-.42,.27],[-.5,.62],[-.42,.93]],
    light: 'blade', tail: 'bar', grille: 'oval', wing: 'duck', vents: 1, handle: [-.28,.78] },
  hatch: { wf: 1.3, wr: -1.27, r: 0.335, tw: 0.25, track: 0.76, rim: 'multi', st: [
      [-2.0,.6,.5,.75,.78,.5],[-2.03,.86,.34,.9,.96,.76],[-1.98,.92,.26,.99,1.1,.76],[-1.8,.95,.22,1.0,1.33,.7],[-1.45,.98,.19,1.0,1.5,.64],[-1.0,.96,.17,.985,1.56,.63],[-.4,.93,.17,.965,1.58,.62],[.15,.93,.17,.95,1.53,.61],[.62,.94,.17,.945,1.27,.65],[.95,.96,.17,.95,1.03,.72],[1.3,.985,.17,.94,.99,.76],[1.7,.95,.17,.87,.92,.76],[1.95,.88,.18,.75,.79,.7],[2.08,.76,.22,.62,.64,.6],[2.08,.4,.34,.5,.51,.3]],
    dlo: [[-1.62,1.12],[-1.5,1.33],[-1.0,1.405],[-.3,1.415],[.12,1.375],[.45,1.2],[.72,1.02],[-.2,1.02],[-1.1,1.045]], pillar: [[-.42,.05],[-1.12,.05]],
    ws: [[.22,.54],[.88,.67]], rs: [[-1.97,.6],[-1.62,.56]], hood: [.98,1.96,.64], door: [[.7,.96],[.66,.3],[-.36,.27],[-.42,.98]],
    light: 'round', tail: 'block', grille: 'wide', wing: 'roof', vents: 2, handle: [-.24,.86] },
  muscle: { wf: 1.5, wr: -1.42, r: 0.36, tw: 0.3, track: 0.79, rim: 'five', st: [
      [-2.42,.6,.5,.78,.8,.5],[-2.46,.92,.36,.93,.97,.78],[-2.36,.97,.27,.98,1.03,.82],[-1.95,1.0,.23,.99,1.05,.82],[-1.45,1.02,.2,.99,1.09,.77],[-1.0,.98,.18,.96,1.25,.68],[-.5,.96,.18,.93,1.4,.62],[0,.96,.18,.92,1.4,.61],[.42,.96,.18,.92,1.2,.65],[.75,.97,.18,.93,1.0,.74],[1.1,.99,.18,.94,.985,.8],[1.5,1.0,.18,.93,.98,.81],[2.0,.98,.18,.88,.94,.81],[2.36,.95,.19,.82,.86,.8],[2.48,.9,.24,.72,.74,.76],[2.42,.5,.36,.56,.57,.4]],
    dlo: [[-1.12,1.02],[-.88,1.14],[-.55,1.255],[-.12,1.265],[.22,1.15],[.52,1.0],[0,.985],[-.6,.99]], pillar: [],
    ws: [[.12,.54],[.72,.67]], rs: [[-1.4,.6],[-.78,.55]], hood: [.78,2.34,.7], door: [[.52,.96],[.5,.3],[-.7,.28],[-.76,.97]],
    light: 'quad', tail: 'slots', grille: 'full', wing: 'lip', vents: 0, scoop: 1, handle: [-.52,.82], stripe: 1 },
  wedge: { wf: 1.42, wr: -1.3, r: 0.35, tw: 0.31, track: 0.8, rim: 'blade', st: [
      [-2.16,.6,.52,.74,.76,.5],[-2.2,.92,.4,.86,.9,.78],[-2.08,.99,.3,.93,.98,.84],[-1.7,1.03,.24,.955,1.03,.8],[-1.3,1.05,.19,.96,1.09,.7],[-.85,1.02,.16,.93,1.17,.62],[-.35,.97,.14,.85,1.24,.57],[.12,.95,.13,.8,1.23,.55],[.6,.96,.13,.8,1.05,.6],[1.02,.98,.13,.83,.84,.7],[1.42,1.01,.13,.84,.83,.76],[1.85,.98,.13,.7,.7,.74],[2.15,.92,.14,.54,.55,.7],[2.38,.8,.17,.42,.43,.6],[2.38,.45,.24,.34,.35,.35]],
    dlo: [[-.78,.985],[-.42,1.085],[-.02,1.12],[.3,1.03],[.82,.87],[.3,.855],[-.3,.89]], pillar: [],
    ws: [[.24,.49],[1.06,.65]], rs: [[-1.5,.46],[-.62,.5]], hood: [1.2,2.2,.6], door: [[.86,.84],[.72,.28],[-.3,.24],[-.52,.7],[-.3,.88]],
    light: 'slash', tail: 'thin', grille: 'jaw', wing: 'gt', vents: 1, scoop: 0, intake: 1, handle: [-.18,.74], roofScoop: 1 },
};

const NU = 88, NV = 132, S = 2048, PPM = S / 5; // atlas pixels per metre
const HALF = 11;

function basis(t) { const a = t * t, b = a * t; return [(1 - 3 * t + 3 * a - b) / 6, (4 - 6 * a + 3 * b) / 6, (1 + 3 * t + 3 * a - 3 * b) / 6, b / 6]; }

function section(r) { // half cross-section control points, floor centre to roof centre
  const [z, w, yb, ys, yt, wr] = r, h = ys - yb, g = Math.max(yt - ys, 0.004), wt = Math.min(wr, w * .97);
  return [[0, yb], [w * .8, yb], [w * .965, yb + .015], [w * 1.0, yb + h * .3], [w * .985, yb + h * .62], [w * .985, ys - h * .06], [lerp(w * .95, wt, .12), ys + g * .1], [wt * 1.07, ys + g * .78], [wt * .9, yt - g * .02], [wt * .45, yt + g * .02], [0, yt + g * .025]].map(p => [p[0], p[1], z]);
}

function bodyGeometry(B) {
  const cap = r => { const y = (r[2] + r[4]) / 2; return [r[0], .003, y - .002, y, y + .002, .002]; };
  const rows = [cap(B.st[0]), ...B.st, cap(B.st[B.st.length - 1])].map(section), first = rows[0], last = rows[rows.length - 1];
  const net = [first, first, ...rows, last, last], m = net.length;
  const pos = [], uv = [], idx = [];
  const loop = 2 * (HALF - 1); // mirrored closed ring of control points
  const ring = net.map(r => { const o = []; for (let i = 0; i < loop; i++) { if (i < HALF) o.push(r[i]); else { const p = r[loop - i]; o.push([-p[0], p[1], p[2]]); } } return o; });
  const bv = [], bu = [];
  for (let v = 0; v <= NV; v++) { const t = v / NV * (m - 3) * .99999, i = Math.floor(t); bv.push([i, basis(t - i)]); }
  for (let u = 0; u <= NU; u++) { const t = u / NU * loop, i = Math.floor(t) % loop; bu.push([i, basis(u === NU ? 0 : t - Math.floor(t))]); }
  for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) {
    let x = 0, y = 0, z = 0; const [i, a] = bv[v], [j, b] = bu[u];
    for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) { const c = ring[i + p][(j + q - 1 + loop) % loop], w = a[p] * b[q]; x += c[0] * w; y += c[1] * w; z += c[2] * w; }
    pos.push(x, y, z); let U = u / NU * 2; if (U > 1) U = 2 - U; uv.push(U, v / NV);
  }
  const W = NU + 1; for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const a = v * W + u, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal; // weld the seam under the floor
  for (let v = 0; v <= NV; v++) { const a = v * W, b = a + NU, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  g.userData.sideX = (yy, zz) => { let best = 1e9, bx = 0; for (let i = 0; i < pos.length; i += 3) { if (pos[i] < .4) continue; const d = (pos[i + 1] - yy) ** 2 + (pos[i + 2] - zz) ** 2; if (d < best) { best = d; bx = pos[i]; } } return bx; };
  g.userData.topY = (xx, zz) => { let best = 1e9, by = 0; for (let i = 0; i < pos.length; i += 3) { if (pos[i + 1] < .4) continue; const d = (pos[i] - xx) ** 2 + (pos[i + 2] - zz) ** 2 - pos[i + 1] * .02; if (d < best) { best = d; by = pos[i + 1]; } } return by; };
  g.userData.noseZ = (xx, yy, sg) => { let best = 1e9, bz = 0; for (let i = 0; i < pos.length; i += 3) { if (pos[i + 2] * sg < 1.4) continue; const d = (pos[i] - xx) ** 2 + (pos[i + 1] - yy) ** 2; if (d < best) { best = d; bz = pos[i + 2]; } } return bz; };
  return g;
}

// ---- painted masks -------------------------------------------------------------------------
function makeMasks(B) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.lineJoin = x.lineCap = 'round'; return [c, x]; };
  const [ca, A] = mk(), [cb, L] = mk();
  A.globalCompositeOperation = L.globalCompositeOperation = 'lighter';
  // View transforms: metres in, pixels out
  const side = (z, y) => [(z + 2.5) * PPM, 614 - y * PPM], top = (z, x) => [(z + 2.5) * PPM, 640 + x * PPM];
  const front = (x, y) => [10 + x * PPM, 1720 - y * PPM], rear = (x, y) => [520 + x * PPM, 1720 - y * PPM];
  const path = (c, f, p, close = true) => { c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...f(...q))); if (close) c.closePath(); };
  const curve = (c, f, p) => { const q = p.map(a => f(...a)), n = q.length; c.beginPath(); for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) { const l = q[n - 1]; c.moveTo((l[0] + a[0]) / 2, (l[1] + a[1]) / 2); } c.quadraticCurveTo(a[0], a[1], m[0], m[1]); } c.closePath(); };
  const GLASS = '#f00', TRIM = '#0f0', ACC = '#00f', WHITE = '#f00', RED = '#0f0', GAP = '#00f';
  const line = (c, f, p, col, w, close) => { path(c, f, p, close); c.strokeStyle = col; c.lineWidth = w * PPM; c.stroke(); };
  const fill = (c, f, p, col, soft) => { (soft ? curve : path)(c, f, p); c.fillStyle = col; c.fill(); };
  const erase = (c, fn) => { c.globalCompositeOperation = 'source-over'; fn(); c.globalCompositeOperation = 'lighter'; };

  // Side glass with a trim surround
  const dl = []; B.dlo.forEach((p, i) => { const n = B.dlo[(i + 1) % B.dlo.length]; dl.push(p, [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]); });
  curve(A, side, dl); A.strokeStyle = TRIM; A.lineWidth = .04 * PPM; A.stroke(); A.fillStyle = GLASS; A.fill();
  for (const [z, w] of B.pillar) { A.save(); curve(A, side, dl); A.clip(); erase(A, () => fill(A, side, [[z - w, 1.6], [z + w * .2, 1.6], [z + w * 1.2, .8], [z - w * .2, .8]], '#0f0')); A.restore(); }
  // Windscreen and rear screen
  const scr = (a, b) => { const p = [[a[0], -.06], [a[0], a[1] * .93], [lerp(a[0], b[0], .08), a[1]], [lerp(a[0], b[0], .94), b[1]], [b[0], b[1] * .93], [b[0] + (b[0] > 0 ? .06 : -.0), -.06]]; line(A, top, p, TRIM, .045); fill(A, top, p, GLASS); };
  scr(B.ws[0], B.ws[1]); { const [a, b] = B.rs; const p = [[a[0], -.1], [a[0], a[1] * .92], [lerp(a[0], b[0], .08), a[1]], [lerp(a[0], b[0], .92), b[1]], [b[0], b[1] * .92], [b[0], -.1]]; line(A, top, p, TRIM, .045); fill(A, top, p, GLASS); }
  if (B.intake) { for (let i = 0; i < 5; i++) { const z = -1.42 + i * .13; erase(A, () => fill(A, top, [[z, 0], [z, .42], [z + .05, .42], [z + .05, 0]], '#0f0')); } }
  // Lower trim along the sill and bumpers
  fill(A, side, [[-2.5, 0], [-2.5, .3], [B.wr - .4, .27], [B.wr + .4, .24], [B.wf - .4, .22], [B.wf + .4, .2], [2.5, .22], [2.5, 0]], TRIM);
  // Doors, handle, fuel flap
  line(L, side, B.door, GAP, .009); { const [z, y] = B.handle; line(L, side, [[z - .1, y], [z + .06, y + .004]], GAP, .026); }
  line(L, side, [[B.wf + .36, .6], [B.wf + .6, .63]], GAP, .007, false); line(L, side, [[B.wr - .36, .62], [B.wr - .7, .6]], GAP, .007, false);
  { const [x, y] = side(B.wr + .12, .86); L.beginPath(); L.arc(x, y, .065 * PPM, 0, 7); L.strokeStyle = GAP; L.lineWidth = 3; if (!B.intake) L.stroke(); }
  if (B.vents) for (let i = 0; i < B.vents + 1; i++) fill(A, side, [[B.wf - .5 - i * .07, .7 - i * .015], [B.wf - .54 - i * .07, .7 - i * .015], [B.wf - .6 - i * .07, .45], [B.wf - .56 - i * .07, .45]], TRIM);
  if (B.intake) { fill(A, side, [[-.42, .84], [-.8, .9], [-.92, .62], [-.72, .36], [-.5, .42], [-.62, .62]], TRIM, 1); }
  // Bonnet, boot and roof lines
  const [h0, h1, hw] = B.hood; line(L, top, [[h0 + .06, 0], [h0 + .02, hw * .98], [h0 + .3, hw * 1.06], [h1 - .25, hw], [h1, hw * .72], [h1 + .02, 0]], GAP, .009, false);
  line(L, top, [[B.rs[0][0] - .08, 0], [B.rs[0][0] - .06, .66], [B.st[1][0] + .1, .68], [B.st[1][0] + .1, 0]], GAP, .009, false);
  if (B.light !== 'quad') for (const sx of [.26, .42]) fill(A, top, [[h0 + .3, sx - .07], [h0 + .52, sx - .03], [h0 + .52, sx + .06], [h0 + .3, sx + .05]], TRIM);
  if (B.stripe) for (const f of [top]) { fill(A, f, [[-2.5, .1], [-2.5, .36], [2.5, .36], [2.5, .1]], ACC); }
  if (B.stripe) { fill(A, front, [[.1, .7], [.36, .7], [.36, 1.1], [.1, 1.1]], ACC); fill(A, rear, [[.1, .86], [.36, .86], [.36, 1.1], [.1, 1.1]], ACC); }

  // Front face
  const F = (p, soft) => fill(A, front, p, TRIM, soft);
  fill(A, front, [[0, 0], [1.1, 0], [1.1, .24], [.7, .22], [0, .2]], TRIM); 
  const dark = (f, p, soft) => erase(A, () => fill(A, f, p, '#0f0', soft)), led = (f, p, w, col, close) => { line(L, f, p, col, w, close); };
  if (B.grille === 'oval') { F([[-.4, .3], [.4, .3], [.52, .38], [.46, .54], [.3, .575], [-.3, .575]], 1); F([[.6, .25], [.84, .28], [.86, .42], [.72, .4]], 1); }
  if (B.grille === 'wide') { F([[-.6, .26], [.56, .26], [.5, .44], [-.5, .44]]); F([[-.5, .57], [.5, .57], [.52, .67], [-.5, .67]]); F([[.64, .28], [.82, .3], [.82, .46], [.7, .46]], 1); }
  if (B.grille === 'full') { F([[-.9, .5], [.86, .5], [.88, .76], [-.9, .76]]); F([[-.6, .26], [.6, .26], [.66, .4], [-.6, .4]]); }
  if (B.grille === 'jaw') { F([[-.3, .16], [.3, .16], [.36, .3], [-.3, .3]]); F([[.42, .17], [.9, .19], [.86, .38], [.5, .32]]); }
  for (let y = .26; y < .76; y += .035) { L.strokeStyle = 'rgba(0,0,255,.0)'; }

  const lamp = B.light;
  if (lamp === 'blade') { dark(front, [[.5, .6], [.92, .66], [.94, .77], [.6, .7]]); led(front, [[.54, .625], [.9, .675]], .016, WHITE); led(front, [[.62, .675], [.72, .69]], .028, WHITE); led(front, [[.76, .7], [.86, .72]], .028, WHITE);
    fill(A, side, [[1.86, .66], [2.2, .6], [2.26, .66], [1.9, .75]], TRIM); led(side, [[1.9, .69], [2.24, .625]], .014, WHITE); fill(A, top, [[1.92, .64], [2.3, .5], [2.3, .8], [1.95, .9]], TRIM); }
  if (lamp === 'round') { const [px, py] = front(.72, .655); erase(A, () => { A.fillStyle = '#0f0'; A.beginPath(); A.arc(px, py, .125 * PPM, 0, 7); A.fill(); }); L.strokeStyle = WHITE; L.lineWidth = .013 * PPM; L.beginPath(); L.arc(px, py, .102 * PPM, .5, 5.78); L.stroke(); L.fillStyle = '#900'; L.beginPath(); L.arc(px, py, .042 * PPM, 0, 7); L.fill(); led(front, [[.62, .655], [.68, .655]], .012, WHITE); led(front, [[.64, .36], [.8, .4]], .02, WHITE); }
  if (lamp === 'quad') for (let i = 0; i < 4; i++) { const x = .5 + i * .1; fill(L, front, [[x, .55], [x + .05, .55], [x + .065, .715], [x + .015, .715]], i % 2 ? '#a00' : WHITE); }
  if (lamp === 'slash') { dark(front, [[.46, .44], [.9, .5], [.92, .6], [.6, .53]]); led(front, [[.5, .46], [.72, .5], [.88, .575]], .016, WHITE); 
    fill(A, top, [[1.72, .66], [2.2, .56], [2.24, .7], [1.8, .86]], TRIM); led(top, [[1.8, .8], [2.02, .7], [2.18, .66]], .016, WHITE); led(top, [[1.86, .7], [2.0, .665]], .03, WHITE); led(side, [[1.9, .55], [2.2, .46]], .012, WHITE); }

  // Rear face
  fill(A, rear, [[0, 0], [1.1, 0], [1.1, .34], [.7, .4], [0, .4]], TRIM);
  const tl = B.tail;
  if (tl === 'bar') { dark(rear, [[-.1, .73], [.9, .73], [.92, .84], [-.1, .84]]); led(rear, [[-.1, .81], [.88, .81]], .016, RED); led(rear, [[.55, .765], [.86, .765]], .03, RED); }
  if (tl === 'block') { dark(rear, [[.56, .7], [.9, .7], [.9, .92], [.62, .92]]); led(rear, [[.62, .74], [.86, .74], [.86, .88], [.66, .88]], .022, RED, true); led(rear, [[.7, .81], [.82, .81]], .04, RED); }
  if (tl === 'slots') { dark(rear, [[-.1, .7], [.9, .7], [.9, .86], [-.1, .86]]); for (const x of [.46, .6, .74]) fill(L, rear, [[x, .73], [x + .1, .73], [x + .1, .83], [x, .83]], '#0c0'); }
  if (tl === 'thin') { dark(rear, [[-.1, .68], [.94, .72], [.94, .85], [-.1, .82]]); led(rear, [[-.1, .79], [.5, .795], [.9, .82]], .013, RED); led(rear, [[.5, .74], [.9, .76]], .013, RED); fill(A, rear, [[-.1, .4], [.8, .4], [.86, .6], [-.1, .56]], TRIM); }
  line(L, rear, [[0, .63], [.62, .63], [.72, .7]], GAP, .008, false);

  const tex = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  return [tex(ca), tex(cb)];
}

const GLSL_BODY = `
uniform sampler2D mA, mB; uniform vec3 uAccent; uniform float uHead, uTail; uniform vec4 uWheel; uniform samplerCube uLive; uniform float uLiveK; varying vec3 vP; varying vec3 vN0; varying vec2 vS;
vec2 atl(vec2 p){ return vec2(p.x/2048., 1.-p.y/2048.); }
`;

function bodyMaterial(B, masks) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.5, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.55, side: THREE.FrontSide });
  const U = m.userData.u = { mA: { value: masks[0] }, mB: { value: masks[1] }, uAccent: { value: new THREE.Color(0xf4efe6) }, uHead: { value: 1 }, uTail: { value: 0 }, uWheel: { value: new THREE.Vector4(B.wf, B.wr, B.r, B.r + .052) }, uLive: { value: null }, uLiveK: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vP; varying vec3 vN0; varying vec2 vS;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vN0=normal; vS=uv;').replace('#include <common>', '#include <common>\n#ifndef USE_UV\n#endif');
    s.fragmentShader = GLSL_BODY + s.fragmentShader
      .replace('#include <color_fragment>', `
        for(int i=0;i<2;i++){ vec2 q=vec2(vP.z-(i==0?uWheel.x:uWheel.y), vP.y-uWheel.z); if(abs(vP.x)>.5 && length(q)<uWheel.w) discard; }
        vec3 an=normalize(vN0); float ax=abs(vP.x); vec2 at;
        if(abs(vP.z)>1.55 && abs(an.z)>.62) at = vP.z>0. ? vec2(10.+ax*409.6, 1720.-vP.y*409.6) : vec2(520.+ax*409.6, 1720.-vP.y*409.6);
        else if(vS.x>.735) at = vec2((vP.z+2.5)*409.6, 640.+ax*409.6);
        else at = vec2((vP.z+2.5)*409.6, 614.-vP.y*409.6);
        vec2 da=dFdx(vP.zy)*409.6/2048., db=dFdy(vP.zy)*409.6/2048.; vec2 g1=max(abs(da),abs(dFdx(vP.xy)*.2)), g2=max(abs(db),abs(dFdy(vP.xy)*.2));
        vec4 mkA=textureGrad(mA, atl(at), g1, g2), mkB=textureGrad(mB, atl(at), g1, g2);
        if(vS.x<.17 && an.y<-.4) { mkA=vec4(0.,1.,0.,1.); mkB=vec4(0.); }
        float kGlass=mkA.r, kTrim=mkA.g*(1.-mkA.r), kGap=mkB.b;
        diffuseColor.rgb=mix(diffuseColor.rgb, uAccent, mkA.b*(1.-kGlass));
        diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.012,.013,.015), kTrim);
        diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.006,.008,.01), kGlass);
        diffuseColor.rgb*=1.-.93*kGap;
        float kDark=clamp(kGlass+kTrim,0.,1.);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.5,kTrim); roughnessFactor=mix(roughnessFactor,.04,kGlass);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-kDark;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vec3(1.,.95,.86)*mkB.r*(.25+uHead*2.4)+vec3(1.,.035,.02)*mkB.g*(.35+uTail*4.);`)
      .replace('#include <opaque_fragment>', `if(uLiveK>0.){ vec3 vd=normalize(vViewPosition); float fr=.05+.95*pow(1.-clamp(dot(vd,normal),0.,1.),4.2); vec3 rf=inverseTransformDirection(reflect(-vd,normal),viewMatrix); vec3 lv=min(textureCube(uLive,vec3(-rf.x,rf.yz)).rgb,vec3(6.)); float up=smoothstep(-.25,.1,rf.y); outgoingLight+=lv*fr*uLiveK*mix(.35,1.,up)*(1.-kTrim*.8)*(1.-kGap); }
      #include <opaque_fragment>`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-kTrim*.75-kGap*.9;');
  };
  m.defines = { ...m.defines, USE_UV: '' };
  return m;
}

// ---- wheels --------------------------------------------------------------------------------
const M = {};
function mats() {
  if (M.tyre) return M;
  M.tyre = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: .88 });
  M.rim = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 1, roughness: .26 });
  M.rimDark = new THREE.MeshStandardMaterial({ color: 0x24262b, metalness: .9, roughness: .34 });
  M.disc = new THREE.MeshStandardMaterial({ color: 0x77787c, metalness: 1, roughness: .42 });
  M.black = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: .55, metalness: .2 });
  M.well = new THREE.MeshBasicMaterial({ color: 0x020202, side: THREE.DoubleSide });
  M.chrome = new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 1, roughness: .15 });
  M.caliper = new THREE.MeshStandardMaterial({ color: 0xe0402a, roughness: .4 });
  return M;
}

function wheelParts(B) {
  const r = B.r, w = B.tw, ri = r * .735;
  const tyre = new THREE.LatheGeometry([[ri, -w / 2 + .01], [ri + .02, -w / 2], [r - .035, -w / 2 - .004], [r - .01, -w / 2 + .018], [r, -w / 2 + .045], [r, -.052], [r - .008, -.05], [r - .008, -.04], [r, -.038], [r, .038], [r - .008, .04], [r - .008, .05], [r, .052], [r, w / 2 - .045], [r - .01, w / 2 - .018], [r - .035, w / 2 + .004], [ri + .02, w / 2], [ri, w / 2 - .01]].map(p => new THREE.Vector2(...p)), 44);
  tyre.rotateZ(-Math.PI / 2);
  const barrel = new THREE.LatheGeometry([[ri + .004, w / 2 - .002], [ri - .012, w / 2 + .002], [ri - .022, w / 2 - .02], [ri - .034, .02], [ri - .034, -w / 2]].map(p => new THREE.Vector2(...p)), 44); barrel.rotateZ(-Math.PI / 2);
  const gs = [];
  const spoke = (a, w0, w1, twist = 0, z1 = 0) => { // tapered bar from hub to rim in the wheel plane
    const s = new THREE.Shape(), R = ri - .012; s.moveTo(.03, -w0); s.lineTo(R, -w1 + twist); s.lineTo(R, w1 + twist); s.lineTo(.03, w0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: .022, bevelEnabled: true, bevelSize: .006, bevelThickness: .008, bevelSegments: 1, steps: 1 });
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getY(i)) / R; p.setZ(i, p.getZ(i) - .035 * Math.max(0, 1 - d) ** 1.4 + z1); }
    g.rotateZ(a); g.computeVertexNormals(); return g; };
  const n = { split: 5, multi: 10, five: 5, blade: 9 }[B.rim];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2;
    if (B.rim === 'split') gs.push(spoke(a - .13, .02, .015, 0), spoke(a + .13, .02, .015, 0));
    else if (B.rim === 'multi') gs.push(spoke(a, .013, .01)); else if (B.rim === 'five') gs.push(spoke(a, .034, .05)); else gs.push(spoke(a, .014, .017, .045)); }
  const hub = new THREE.CylinderGeometry(.055, .062, .05, 24); hub.rotateX(Math.PI / 2); hub.translate(0, 0, -.018); gs.push(hub.toNonIndexed());
  for (let i = 0; i < 5; i++) { const b = new THREE.CylinderGeometry(.008, .008, .02, 6); b.rotateX(Math.PI / 2); b.translate(Math.cos(i * 1.2566) * .04, Math.sin(i * 1.2566) * .04, .008); gs.push(b.toNonIndexed()); }
  const face = mergeGeometries(gs.map(g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })); face.translate(0, 0, w / 2 - .045); face.rotateY(Math.PI / 2);
  const disc = new THREE.CylinderGeometry(ri * .8, ri * .8, .024, 40); disc.rotateZ(Math.PI / 2); disc.translate(.0, 0, 0);
  const cal = new THREE.TorusGeometry(ri * .66, .035, 8, 10, 1.1); cal.rotateY(Math.PI / 2); cal.scale(1.3, 1, 1); cal.rotateX(-.4);
  return { tyre, barrel, face, disc, cal };
}

// ---- assembly ------------------------------------------------------------------------------
const cache = {};
function kit(id) {
  if (cache[id]) return cache[id];
  const B = BODIES[id], body = bodyGeometry(B), sideX = body.userData.sideX, topY = body.userData.topY, noseZ = body.userData.noseZ;
  const black = [], paint = [], well = [], chrome = [];
  const add = (arr, g, x = 0, y = 0, z = 0) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.translate(x, y, z); arr.push(g); };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const plate = (pts, h) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .008, bevelThickness: .006, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); return g; };
  const mirror = pts => [...pts, ...pts.slice().reverse().filter(p => p[0] > 0).map(p => [-p[0], p[1]])];
  for (const zc of [B.wf, B.wr]) for (const sg of [1, -1]) {
    const R = B.r + .055, pts = [];
    for (let i = 0; i <= 40; i++) { const a = -.28 + (Math.PI + .56) * i / 40, y = B.r + Math.sin(a) * R, z = zc + Math.cos(a) * R; if (y < .15) continue; pts.push(new THREE.Vector3(sg * (sideX(y, z) - .004), y, z)); }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .017, 6); add(id === 'hatch' ? black : paint, tube);
    const liner = new THREE.CylinderGeometry(R, R, .5, 32, 1, true); liner.rotateZ(Math.PI / 2); const lp = liner.attributes.position; for (let i = 0; i < lp.count; i++) lp.setY(i, Math.max(lp.getY(i), .15 - B.r)); add(well, liner, sg * .7, B.r, zc); const cap = new THREE.CircleGeometry(R, 32); const cp = cap.attributes.position; for (let i = 0; i < cp.count; i++) cp.setY(i, Math.max(cp.getY(i), .15 - B.r)); cap.rotateY(Math.PI / 2); add(well, cap, sg * .47, B.r, zc);
  }
  const front = B.st[B.st.length - 2][0], rear = B.st[1][0], wB = .94, yb = .1;
  add(black, plate(mirror([[0, front + .06], [.45, front + .04], [.78, front - .08], [.95, front - .4], [.92, front - .55], [0, front - .5]]), .02), 0, B.st[12]?.[2] - .035 || .13, 0); // splitter
  for (const sg of [1, -1]) { add(black, plate([[sg * .8, B.wf - .42], [sg * (wB + .035), B.wf - .46], [sg * (wB + .06), B.wr + .5], [sg * .8, B.wr + .42]], .03), 0, yb + .05, 0); } // sills
  { const g = plate(mirror([[0, rear + .1], [.72, rear + .13], [.82, rear + .5], [0, rear + .6]]), .02); g.rotateX(.0); add(black, g, 0, .2, 0); for (const x of [-.45, -.15, .15, .45]) add(black, box(.015, .13, .34), x, .25, rear + .27); } // diffuser
  const ex = (x, y, r) => { const t = new THREE.CylinderGeometry(r, r, .16, 24, 1, true); t.rotateX(Math.PI / 2); add(chrome, t, x, y, rear - .0); const l = new THREE.TorusGeometry(r, .008, 6, 24); add(chrome, l, x, y, rear - .08); const d = new THREE.CircleGeometry(r * .97, 20); d.rotateY(Math.PI); add(well, d, x, y, rear - .03); };
  const exhaust = id === 'wedge' ? [[.2, .36, .058], [-.2, .36, .058]] : id === 'hatch' ? [[-.5, .32, .055]] : [[.55, .33, .05], [.68, .33, .05], [-.55, .33, .05], [-.68, .33, .05]];
  exhaust.forEach(e => ex(...e));
  // Mirrors
  const mz = B.dlo.reduce((a, p) => Math.max(a, p[0]), 0) - .2, my = B.dlo[B.dlo.length - 3][1] + (id === 'wedge' ? -.02 : .0);
  for (const sg of [1, -1]) { const e = new THREE.SphereGeometry(1, 18, 12); e.scale(.105, .062, .075); add(paint, e, sg * 1.0, my + .1, mz); add(black, box(.14, .018, .05), sg * .92, my + .055, mz); const g = new THREE.CircleGeometry(1, 20); g.scale(.082, .046, 1); g.rotateY(Math.PI); add(chrome, g, sg * 1.0, my + .1, mz - .068); }
  // Wings and scoops
  const foil = (span, chord, th) => { const s = new THREE.Shape(); s.moveTo(-chord / 2, 0); s.quadraticCurveTo(chord * .2, th * 1.5, chord / 2, th * .2); s.quadraticCurveTo(chord * .1, -th * .3, -chord / 2, 0); const g = new THREE.ExtrudeGeometry(s, { depth: span, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -span / 2); g.rotateY(-Math.PI / 2); return g; };
  if (B.wing === 'gt') { const g = foil(1.72, .3, .035); g.rotateX(.12); add(black, g, 0, 1.27, rear + .22); for (const sg of [1, -1]) { add(black, box(.018, .3, .16), sg * .48, 1.1, rear + .3); add(black, box(.014, .15, .34), sg * .865, 1.25, rear + .22); } }
  if (B.wing === 'duck') { const g = foil(1.5, .26, .05); g.rotateX(.34); add(paint, g, 0, topY(0, rear + .16) + .015, rear + .13); }
  if (B.wing === 'lip') { const g = foil(1.66, .2, .045); g.rotateX(.3); add(paint, g, 0, topY(0, rear + .16) + .04, rear + .12); }
  if (B.wing === 'roof') { const g = foil(1.24, .34, .045); g.rotateX(.08); add(black, g, 0, 1.5, -1.87); for (const sg of [1, -1]) add(black, box(.02, .12, .26), sg * .62, 1.47, -1.86); }
  if (B.scoop) { const s = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); s.scale(.26, .09, .42); add(black, s, 0, topY(0, 1.45) - .012, 1.45); }
  if (B.roofScoop) { const s = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); s.scale(.17, .11, .44); add(black, s, 0, topY(0, -.35) - .03, -.42); }
  const plateG = new THREE.PlaneGeometry(.46, .11); plateG.rotateY(Math.PI); plateG.translate(0, .55, rear - .035);
  const merge = a => mergeGeometries(a.map(g => { if (!g.attributes.normal) g.computeVertexNormals(); return g; }));
  const masks = makeMasks(B);
  return cache[id] = { B, body, black: merge(black), paint: merge(paint), well: merge(well), chrome: merge(chrome), wheels: wheelParts(B), masks, plateG, exhaust, rear, front };
}

let plateTex, blobTex;
function decals() {
  if (plateTex) return; const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#e9e6dc'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#17191c'; x.font = '800 italic 44px "Barlow Condensed",sans-serif'; x.textAlign = 'center'; x.fillText('OUTER LOOP', 128, 47, 230); plateTex = new THREE.CanvasTexture(c); plateTex.colorSpace = THREE.SRGBColorSpace;
  const d = document.createElement('canvas'); d.width = 128; d.height = 256; const y = d.getContext('2d'), im = y.createImageData(128, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 128; i++) { const u = Math.max(0, Math.abs(i / 127 * 2 - 1) - .52) / .48, v = Math.max(0, Math.abs(j / 255 * 2 - 1) - .7) / .3, a = Math.max(0, 1 - Math.hypot(u, v)); im.data[(j * 128 + i) * 4 + 3] = 225 * a * a * (3 - 2 * a); }
  y.putImageData(im, 0, 0); blobTex = new THREE.CanvasTexture(d);
}

export const PAINTS = [['Signal coral', '#e8361f'], ['Bone', '#e9e4d8'], ['Deep lagoon', '#04596b'], ['Marigold', '#f29a05'], ['Graphite', '#2a2d33'], ['Aubergine', '#471437'], ['Fern', '#1f6b3a'], ['Ice', '#8fc4dc']];

export function createCar(bodyId, color, opts = {}) {
  decals(); const K = kit(bodyId), m = mats(), B = K.B, root = new THREE.Group(), chassis = new THREE.Group(); root.add(chassis);
  const mat = bodyMaterial(B, K.masks); mat.color.set(color);
  const trimPaint = new THREE.MeshPhysicalMaterial({ color, metalness: .5, roughness: .32, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.55 });
  const mesh = (g, mt, par = chassis, cast = false) => { const o = new THREE.Mesh(g, mt); o.castShadow = cast; par.add(o); return o; };
  const bodyMesh = mesh(K.body, mat, chassis, true); bodyMesh.receiveShadow = true;
  mesh(K.black, m.black, chassis, true); mesh(K.paint, trimPaint); mesh(K.well, m.well); mesh(K.chrome, m.chrome); mesh(K.plateG, M.plate || (M.plate = new THREE.MeshStandardMaterial({ map: plateTex, roughness: .5 })));
  const wheels = []; const rimM = opts.darkRims ? m.rimDark : m.rim;
  for (const [z, front] of [[B.wf, 1], [B.wr, 0]]) for (const sg of [1, -1]) {
    const steer = new THREE.Group(), spin = new THREE.Group(); steer.position.set(sg * B.track, B.r, z); root.add(steer); steer.add(spin);
    const flip = new THREE.Group(); if (sg < 0) flip.rotation.y = Math.PI; spin.add(flip);
    mesh(K.wheels.tyre, m.tyre, flip, true); mesh(K.wheels.barrel, rimM, flip); mesh(K.wheels.face, rimM, flip); mesh(K.wheels.disc, m.disc, flip); const cal = mesh(K.wheels.cal, m.caliper, steer);
    if (sg < 0) cal.rotation.y = Math.PI; wheels.push({ steer, spin, front, sg });
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.5), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: opts.shadow ?? .85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); blob.rotation.x = -Math.PI / 2; blob.position.y = .02; blob.renderOrder = 2; root.add(blob);
  // Nitro flames
  const flames = K.exhaust.map(([x, y, r]) => { const g = new THREE.ConeGeometry(r * .95, 1, 14, 1, true); g.translate(0, .5, 0); g.rotateX(-Math.PI / 2); const f = new THREE.Mesh(g, M.flame || (M.flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.2, 6), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); f.position.set(x, y, K.rear - .07); f.visible = false; chassis.add(f); return f; });
  return { root, chassis, wheels, flames, bodyMesh, mat, B, K,
    paint(c) { mat.color.set(c); trimPaint.color.set(c); },
    live(tex, k) { mat.userData.u.uLive.value = tex; mat.userData.u.uLiveK.value = k; },
    lights(h, t) { mat.userData.u.uHead.value = h; mat.userData.u.uTail.value = t; },
    dispose() { mat.dispose(); trimPaint.dispose(); blob.material.dispose(); blob.geometry.dispose(); flames.forEach(f => f.geometry.dispose()); } };
}
