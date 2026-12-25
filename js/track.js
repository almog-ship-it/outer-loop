// Track definitions and the maths that turns a rough control polygon into a drivable circuit.
// No rendering in here, so the physics can be tested without a browser.

export const TRACKS = [
  { id: 'harbour', name: 'Saltline Harbour', theme: 'dusk', width: 15, shoulder: 2.2, laps: 3, start: 0.02,
    blurb: 'Sunset sprint from the ferry wheel to the container docks', maxBank: 0.05, tunnel: [0.44, 0.5],
    pts: [[-700,330,3],[-350,350,3],[0,345,3],[330,350,4],[620,320,6],[760,190,9],[690,70,11],[520,60,12],[380,10,14],[350,-110,16],[470,-200,17],[640,-250,16],[690,-390,13],[580,-520,10],[340,-540,8],[130,-500,8],[20,-380,9],[-110,-290,11],[-270,-350,12],[-430,-470,11],[-640,-450,9],[-720,-320,8],[-630,-190,7],[-480,-100,7],[-500,20,6],[-680,70,5],[-850,130,4],[-860,270,3]] },
  { id: 'ridge', name: 'Copperpine Pass', theme: 'morning', width: 13, shoulder: 1.8, laps: 2, start: 0.03,
    blurb: 'Switchbacks and long sweepers above the cloud line', maxBank: 0.085, tunnel: null,
    pts: [[-600,420,10],[-300,430,12],[0,400,16],[260,430,22],[500,390,29],[620,260,36],[520,150,43],[300,190,50],[110,230,56],[0,140,62],[100,40,68],[310,60,74],[500,20,80],[600,-110,85],[500,-230,88],[320,-190,90],[180,-90,90],[40,-140,87],[60,-290,82],[220,-400,76],[180,-520,69],[0,-540,61],[-180,-470,54],[-220,-320,48],[-160,-160,42],[-240,-20,36],[-400,-60,30],[-470,-220,25],[-620,-280,20],[-760,-180,16],[-740,0,12],[-660,140,10],[-760,270,9],[-740,390,9]] },
  { id: 'nightmarket', name: 'Lantern District', theme: 'night', width: 15, shoulder: 2.4, laps: 3, start: 0.03,
    blurb: 'Rain-slick downtown blocks after the late shift', maxBank: 0, tunnel: null,
    pts: [[-480,300,0],[-200,300,0],[100,300,0],[360,300,0],[500,302,0],[556,292,0],[560,200,0],[556,110,0],[550,20,0],[420,-10,0],[280,20,0],[190,100,0],[60,110,0],[10,0,0],[40,-120,0],[180,-170,0],[350,-150,0],[520,-180,0],[562,-300,0],[556,-425,0],[470,-446,0],[340,-440,0],[200,-440,0],[-20,-430,0],[-130,-320,0],[-120,-170,0],[-200,-60,0],[-330,-90,0],[-370,-230,0],[-480,-340,0],[-640,-335,0],[-664,-250,0],[-660,-120,0],[-560,0,0],[-600,130,0],[-640,270,0]] },
];

const wrap = (i, n) => ((i % n) + n) % n;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

function bspline(pts, i, t) {
  const n = pts.length, a = pts[wrap(i - 1, n)], b = pts[i], c = pts[wrap(i + 1, n)], d = pts[wrap(i + 2, n)];
  const t2 = t * t, t3 = t2 * t;
  const w0 = (1 - 3 * t + 3 * t2 - t3) / 6, w1 = (4 - 6 * t2 + 3 * t3) / 6, w2 = (1 + 3 * t + 3 * t2 - 3 * t3) / 6, w3 = t3 / 6;
  return [0, 1, 2].map(k => a[k] * w0 + b[k] * w1 + c[k] * w2 + d[k] * w3);
}

export function buildTrack(def) {
  // Dense samples, then resample at an even spacing of about three metres.
  const dense = [];
  for (let i = 0; i < def.pts.length; i++) for (let k = 0; k < 80; k++) dense.push(bspline(def.pts, i, k / 80));
  dense.push(dense[0]);
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const len = cum[cum.length - 1], n = Math.round(len / 3), ds = len / n;
  const F = () => new Float32Array(n);
  const T = { def, n, ds, len, half: def.width / 2, wall: def.width / 2 + def.shoulder,
    px: F(), py: F(), pz: F(), tx: F(), tz: F(), rx: F(), rz: F(), curv: F(), bank: F(), slope: F(), line: F(), vmax: F() };
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * ds; while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j]);
    T.px[i] = lerp(dense[j][0], dense[j + 1][0], f); T.pz[i] = lerp(dense[j][1], dense[j + 1][1], f); T.py[i] = lerp(dense[j][2], dense[j + 1][2], f);
  }
  const smooth = (a, r, times) => { for (let k = 0; k < times; k++) { const c = a.slice(); for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += c[wrap(i + j, n)]; a[i] = s / (2 * r + 1); } } };
  smooth(T.py, 14, 2);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 1, n), b = wrap(i + 1, n);
    let x = T.px[b] - T.px[a], z = T.pz[b] - T.pz[a]; const l = Math.hypot(x, z); x /= l; z /= l;
    T.tx[i] = x; T.tz[i] = z; T.rx[i] = -z; T.rz[i] = x;
    T.slope[i] = (T.py[b] - T.py[a]) / (2 * ds);
  }
  for (let i = 0; i < n; i++) { // positive curvature turns right
    const a = wrap(i - 1, n), b = wrap(i + 1, n);
    T.curv[i] = (T.tx[b] * T.rx[i] + T.tz[b] * T.rz[i] - T.tx[a] * T.rx[i] - T.tz[a] * T.rz[i]) / (2 * ds);
  }
  smooth(T.curv, 3, 2);
  for (let i = 0; i < n; i++) T.bank[i] = clamp(T.curv[i] * 5, -1, 1) * def.maxBank;
  smooth(T.bank, 10, 2);

  // Racing line: relax lateral offsets from coarse to fine until the path is as straight as the road allows.
  const lim = T.half - 1.9;
  for (const [st, it] of [[24, 80], [12, 100], [6, 120], [3, 100], [1, 40]]) for (let k = 0; k < it; k++) for (let i = 0; i < n; i++) {
    const a = wrap(i - st, n), b = wrap(i + st, n);
    const X = j => T.px[j] + T.rx[j] * T.line[j], Z = j => T.pz[j] + T.rz[j] * T.line[j];
    const ex = (X(a) + X(b)) / 2 - X(i), ez = (Z(a) + Z(b)) / 2 - Z(i);
    T.line[i] = clamp(T.line[i] + (ex * T.rx[i] + ez * T.rz[i]) * 0.8, -lim, lim);
  }
  smooth(T.line, 4, 2);
  // Speed the line can carry, then a backward pass so cars brake in time.
  for (let i = 0; i < n; i++) {
    const st = 5, a = wrap(i - st, n), b = wrap(i + st, n);
    const X = j => T.px[j] + T.rx[j] * T.line[j], Z = j => T.pz[j] + T.rz[j] * T.line[j];
    const h1 = Math.atan2(X(i) - X(a), Z(i) - Z(a)), h2 = Math.atan2(X(b) - X(i), Z(b) - Z(i));
    const c = Math.abs(wrapAngle(h2 - h1)) / (st * ds);
    T.vmax[i] = Math.sqrt(24 / Math.max(c, 0.0008));
  }
  for (let k = 0; k < 2; k++) for (let i = n - 1; i >= 0; i--) T.vmax[i] = Math.min(T.vmax[i], Math.sqrt(T.vmax[wrap(i + 1, n)] ** 2 + 2 * 15 * ds));

  T.idx = s => wrap(Math.floor(s / ds), n);
  T.lerpAt = (arr, s) => { const f = s / ds, i = Math.floor(f); return lerp(arr[wrap(i, n)], arr[wrap(i + 1, n)], f - i); };
  // Closest point on the centre line. `hint` is the last known index and keeps the search short.
  T.project = (x, z, hint, out) => {
    let best = 1e18, bi = 0;
    if (hint == null) { for (let i = 0; i < n; i++) { const d = (x - T.px[i]) ** 2 + (z - T.pz[i]) ** 2; if (d < best) { best = d; bi = i; } } }
    else for (let k = -14; k <= 14; k++) { const i = wrap(hint + k, n), d = (x - T.px[i]) ** 2 + (z - T.pz[i]) ** 2; if (d < best) { best = d; bi = i; } }
    const dx = x - T.px[bi], dz = z - T.pz[bi];
    let along = dx * T.tx[bi] + dz * T.tz[bi];
    out.i = bi; out.s = wrap(bi * ds + along, len);
    const rx = T.lerpAt(T.rx, out.s), rz = T.lerpAt(T.rz, out.s);
    out.d = (x - T.lerpAt(T.px, out.s)) * rx + (z - T.lerpAt(T.pz, out.s)) * rz;
    out.rx = rx; out.rz = rz;
    return out;
  };
  T.pointAt = (s, d, out = {}) => {
    const rx = T.lerpAt(T.rx, s), rz = T.lerpAt(T.rz, s);
    out.x = T.lerpAt(T.px, s) + rx * d; out.z = T.lerpAt(T.pz, s) + rz * d;
    out.y = T.lerpAt(T.py, s) - T.lerpAt(T.bank, s) * d; out.h = Math.atan2(T.lerpAt(T.tx, s), T.lerpAt(T.tz, s)); out.rx = rx; out.rz = rz;
    return out;
  };
  // Distance from any world point to the road, for placing scenery.
  T.distance = (x, z, step = 2) => { let b = 1e18; for (let i = 0; i < n; i += step) { const d = (x - T.px[i]) ** 2 + (z - T.pz[i]) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  return T;
}
