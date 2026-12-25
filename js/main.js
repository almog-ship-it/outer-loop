// Outer Loop: game flow, camera, input, HUD and menus.
import * as THREE from 'three';
import { TRACKS, buildTrack, clamp, lerp, wrapAngle } from './track.js';
import { CARS, UPGRADES, makeSpec, makeCar, placeCar, stepCar, collide, drive, resetCar } from './physics.js';
import { createCar, PAINTS } from './car.js';
import { buildWorld } from './world.js';
import { Pipeline, LiveCube, Particles, Sparks, Skids, makeRain } from './fx.js';
import { Sound } from './audio.js';
import { layItems, resetItems, stepItems, TOKEN, JACKPOT, KINDS } from './items.js';
import { ItemView } from './itemview.js';

const $ = id => document.getElementById(id), V3 = THREE.Vector3, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const fmt = t => t > 0 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : 'none yet';
const params = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---- saved progress ------------------------------------------------------------------------------
const blank = { credits: 4000, owned: ['kestrel'], up: {}, paint: { kestrel: 2, hikaro: 7, brute: 3, vanta: 0 }, car: 'kestrel', track: 0, mode: 'race', diff: 0, best: {}, hints: 0, set: { quality: 'auto', units: 'kmh', items: 'on', volFx: .8, volMusic: .55 } };
let save = structuredClone(blank), ghosts = {};
const merge = o => { if (o && Array.isArray(o.owned)) save = { ...structuredClone(blank), ...o, set: { ...blank.set, ...o.set }, paint: { ...blank.paint, ...o.paint } }; };
try { merge(JSON.parse(localStorage.getItem('outerloop.v1'))); ghosts = JSON.parse(localStorage.getItem('outerloop.ghosts')) || {}; } catch { }
function store() { try { localStorage.setItem('outerloop.v1', JSON.stringify(save)); } catch { } }

// ---- renderer -----------------------------------------------------------------------------------
const QUALITY = {
  low: { shadow: 1024, trees: 500, lights: 3, mirror: 0, msaa: 0, bloom: 1, dpr: 1, air: 0, live: 0 },
  medium: { shadow: 2048, trees: 1100, lights: 6, mirror: .35, msaa: 4, bloom: 1, dpr: 1.3, air: 1, live: 128 },
  high: { shadow: 4096, trees: 2000, lights: 8, mirror: .5, msaa: 4, bloom: 1, dpr: 1.6, air: 1, live: 256 },
  ultra: { shadow: 4096, trees: 3200, lights: 10, mirror: .75, msaa: 4, bloom: 1, dpr: 2, air: 1, live: 512 },
};
const canvas = $('view');
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('test') }); } catch { $('loadText').textContent = '3D graphics are not available on this computer, so the game cannot start.'; throw new Error('WebGL unavailable'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
const quality = () => QUALITY[params.get('q') || (save.set.quality === 'auto' ? 'high' : save.set.quality)];
const pipe = new Pipeline(renderer), camera = new THREE.PerspectiveCamera(60, 1, .25, 7000), sound = new Sound();
sound.vol = { fx: save.set.volFx, music: save.set.volMusic };
let scale = 1;
function resize() { const w = innerWidth || 1, h = innerHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, quality().dpr) * scale); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); pipe.resize(); if (parts) parts.mat.uniforms.h.value = renderer.domElement.height * .9; }
addEventListener('resize', resize);
// Call this before drawing: a resize empties the canvas, so doing it after would show one blank frame.
// Keep the frame rate up by trading resolution when a Mac runs warm
const pace = { t: 0, n: 0, low: 0, high: 0 };
function adapt(dt) { if (save.set.quality !== 'auto' || params.has('test')) return; if (G.state === 'grid' && G.t < 1.5) { pace.t = pace.n = pace.low = 0; return; } pace.t += dt; pace.n++; if (pace.t < 1.2) return; const fps = pace.n / pace.t; pace.t = pace.n = 0; if (fps < 45 && scale <= .52 && !G.lite && G.state !== 'menu') { G.lite = true; if (pipe.air) pipe.air.enabled = false; G.me?.view.live(null, 0); live?.dispose(); live = null; } if (fps < 50 && scale > .5) { pace.high = 0; if (++pace.low > 1) { scale = Math.max(.5, scale - .12); pace.low = 0; pace.cap = scale; resize(); } } else { pace.low = 0; if (fps > 58 && scale < Math.min(1, (pace.cap ?? 1) + .02)) { if (++pace.high > 12) { scale = Math.min(1, scale + .08); pace.high = 0; resize(); } } } }

// ---- game state ---------------------------------------------------------------------------------
const G = { state: 'boot', time: 0, clock: 0, cars: [], view: 0 }; let parts = null, items = null, itemView = null, sparks, skids, rain, live = null, W = null, T = null, show = null, headlight;
const load = async (p, t) => { $('loadBar').style.width = p * 100 + '%'; $('loadText').textContent = t; await new Promise(r => setTimeout(r, 30)); };
const RIVALS = ['Noa', 'Kaito', 'Marlow', 'Isolde', 'Teo', 'Bex', 'Ravi'];

// ---- showroom -----------------------------------------------------------------------------------
function buildShowroom() {
  const s = new THREE.Scene(), env = new THREE.Scene(); env.background = new THREE.Color(0x6e2613); const panel = (w, h, x, y, z, k, c = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  panel(10, 1.5, 0, 6, 1.5, 14); panel(1.3, 10, -4, 6, 0, 10); panel(1.3, 10, 4, 6, 0, 10); panel(9, .8, 1, 2.2, 8, 9, 0xfff4e6); panel(1.2, 6, 8, 2.6, 2, 8, 0xffe9d2); panel(1.2, 6, -8, 2.6, 3, 7, 0xfff2e2); panel(9, .8, 0, 2.4, -8, 5, 0xffd9c0); panel(12, 2, 0, 1.4, -9, 1.3, 0xff7a50); const fl = new THREE.Mesh(new THREE.CircleGeometry(20, 30), new THREE.MeshBasicMaterial({ color: 0x7a2412 })); fl.rotation.x = -Math.PI / 2; fl.position.y = -1; env.add(fl);
  const pm = new THREE.PMREMGenerator(renderer); s.environment = pm.fromScene(env, .015).texture; pm.dispose(); s.background = new THREE.Color(0xc93a1b); s.fog = new THREE.Fog(0xc93a1b, 13, 36);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0xc8381a, roughness: .42, metalness: 0, envMapIntensity: .16 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
  // a painted loop of road sweeps round the studio floor and up the wall
  const mk = (r0, r1, c, y) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 120), new THREE.MeshStandardMaterial({ color: c, roughness: .6, envMapIntensity: .12 })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; s.add(m); }; mk(3.5, 5.6, 0x15191b, .004); mk(3.62, 3.72, 0xf6ecdc, .008); mk(5.38, 5.48, 0xf6ecdc, .008); for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(4.5, 4.62, 8, 1, i / 26 * 6.283, .12), new THREE.MeshStandardMaterial({ color: 0xf6ecdc, roughness: .5 })); m.rotation.x = -Math.PI / 2; m.position.y = .008; s.add(m); }
  const key = new THREE.DirectionalLight(0xfff0dd, 2.6); key.position.set(4, 9, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 }); key.shadow.radius = 6; key.shadow.normalBias = .03; s.add(key, new THREE.HemisphereLight(0xffd9c4, 0x8a2a14, 1.1));
  show = { scene: s, car: null, id: null, turn: .7, ry: 0 };
}
const carOf = id => CARS.find(c => c.id === id);
let look = save.car;
function showCar() { const c = carOf(look); if (show.id !== look) { if (show.car) { show.scene.remove(show.car.root); show.car.dispose(); } show.car = createCar(c.body, PAINTS[save.paint[look] ?? 0][1], { shadow: .5 }); show.car.lights(.55, .2); show.scene.add(show.car.root); show.id = look; show.drop = 1; } show.car.paint(PAINTS[save.paint[look] ?? 0][1]); }

// ---- menu ---------------------------------------------------------------------------------------
const seg = (id, get, set) => { const box = $(id); box.querySelectorAll('button').forEach(b => b.onclick = () => { set(b.dataset.v); sound.ui(1); store(); refreshMenu(); }); return () => box.querySelectorAll('button').forEach(b => { const on = String(get()) === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); };
const segs = [seg('mode', () => save.mode, v => save.mode = v), seg('diff', () => save.diff, v => save.diff = +v), seg('quality', () => save.set.quality, v => { save.set.quality = v; scale = 1; pace.cap = 1; pipe.build(show.scene, camera, quality(), .2); resize(); }), seg('units', () => save.set.units, v => save.set.units = v), seg('items', () => save.set.items, v => save.set.items = v)];
const outlines = TRACKS.map(d => { const t = buildTrack(d); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, t.px[i]); x1 = Math.max(x1, t.px[i]); z0 = Math.min(z0, t.pz[i]); z1 = Math.max(z1, t.pz[i]); } let p = ''; for (let i = 0; i < t.n; i += 6) p += (i ? 'L' : 'M') + (t.px[i] - x0).toFixed(0) + ' ' + (t.pz[i] - z0).toFixed(0); return { path: p + 'Z', box: `-30 -30 ${(x1 - x0 + 60).toFixed(0)} ${(z1 - z0 + 60).toFixed(0)}`, len: t.len }; });
TRACKS.forEach((d, i) => { const b = el('button'), ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path'); s.setAttribute('viewBox', outlines[i].box); p.setAttribute('d', outlines[i].path); s.append(p); const t = el('span'); t.append(el('strong', '', d.name), d.blurb, el('small')); b.append(s, t); b.onclick = () => { save.track = i; sound.ui(1); store(); refreshMenu(); }; $('tracks').append(b); });
PAINTS.forEach(([n, c], i) => { const b = el('button'); b.style.setProperty('--c', c); b.title = n; b.setAttribute('aria-label', n); b.onclick = () => { save.paint[look] = i; store(); showCar(); refreshMenu(); sound.ui(1); }; $('paints').append(b); });
const upCost = l => [1500, 3500, 7000][l];
function refreshMenu() {
  segs.forEach(f => f()); $('credits').textContent = save.credits.toLocaleString('en-US'); $('diff').style.visibility = save.mode === 'race' ? '' : 'hidden';
  [...$('tracks').children].forEach((b, i) => { b.classList.toggle('on', i === save.track); b.setAttribute('aria-pressed', i === save.track); const best = save.best[TRACKS[i].id]; b.querySelector('small').textContent = `${(outlines[i].len / 1000).toFixed(1)} km, best lap ${fmt(best)}`; });
  const c = carOf(look), own = save.owned.includes(look), up = save.up[look] || {}, sp = makeSpec(c, up); $('carName').textContent = c.name; $('carKind').textContent = c.kind;
  $('stats').replaceChildren(...[['Top speed', (sp.top - 60) / 36], ['Acceleration', (sp.acc - 9) / 9], ['Grip', (sp.grip - 19) / 13], ['Nitro', (sp.nitro - .6) / 1.1]].map(([n, v]) => { const d = el('div', 'stat', n), i = el('i'); i.style.setProperty('--v', clamp(v * 100, 5, 100) + '%'); d.append(i); return d; }));
  $('ups').replaceChildren(...UPGRADES.map(([k, n]) => { const l = up[k] | 0, r = el('div', 'up'), pip = el('div', 'pips'); for (let i = 0; i < 3; i++) pip.append(el('i', i < l ? 'f' : '')); const b = el('button', '', !own ? 'Buy car first' : l > 2 ? 'Maxed out' : upCost(l).toLocaleString('en-US')); b.disabled = !own || l > 2 || save.credits < upCost(l); b.setAttribute('aria-label', `Upgrade ${n}`); b.onclick = () => { save.credits -= upCost(l); save.up[look] = { ...up, [k]: l + 1 }; store(); sound.ui(1); refreshMenu(); }; r.append(el('b', '', n), pip, b); return r; }));
  [...$('paints').children].forEach((b, i) => b.classList.toggle('on', i === (save.paint[look] ?? 0)));
  const go = $('go'); go.disabled = false; go.style.opacity = 1; if (own) go.textContent = save.mode === 'race' ? 'Start race' : 'Start time trial'; else { go.textContent = `Buy for ${c.price.toLocaleString('en-US')}`; if (save.credits < c.price) { go.disabled = true; go.style.opacity = .6; go.textContent = `${(c.price - save.credits).toLocaleString('en-US')} credits short`; } }
  $('volFx').value = save.set.volFx; $('volMusic').value = save.set.volMusic;
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => { document.querySelectorAll('nav button').forEach(q => q.classList.toggle('on', q === b)); document.querySelectorAll('[data-page]').forEach(p => p.hidden = p.dataset.page !== b.dataset.tab); G.tab = b.dataset.tab; sound.ui(0); });
const cycle = d => { const i = CARS.findIndex(c => c.id === look); look = CARS[(i + d + CARS.length) % CARS.length].id; if (save.owned.includes(look)) { save.car = look; store(); } showCar(); refreshMenu(); sound.ui(0); };
$('prev').onclick = () => cycle(-1); $('next').onclick = () => cycle(1);
$('go').onclick = () => { const c = carOf(look); if (!save.owned.includes(look)) { if (save.credits < c.price) return; save.credits -= c.price; save.owned.push(look); save.car = look; store(); sound.ui(1); refreshMenu(); return; } save.car = look; store(); startRace(); };
for (const [id, k] of [['volFx', 'fx'], ['volMusic', 'music']]) $(id).oninput = e => { save.set[id] = sound.vol[k] = +e.target.value; sound.setVol(); store(); };
const app = window.outerLoop; $('exit').hidden = !app; $('exit').onclick = () => app?.quit();
$('full').onclick = () => { if (app) return app.fullscreen(); (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.() ?? document.documentElement.webkitRequestFullscreen?.())?.catch?.(() => { $('full').textContent = 'Use the window button instead'; }); };
addEventListener('pointerdown', () => { sound.start(); if (G.state === 'menu') sound.play('menu'); }, true);

// Tokens picked up are kept even when a race is left early.
function bankLoot() { if (G.loot) { save.credits += G.loot; G.loot = 0; store(); } }
function openMenu() { bankLoot(); G.state = 'menu'; sound.quiet(); sound.play('menu'); $('hud').hidden = $('pause').hidden = $('result').hidden = true; $('menu').hidden = false; look = save.car; if (W) { clearRace(); } showCar(); refreshMenu(); renderer.toneMappingExposure = 1; pipe.u.toneMappingExposure.value = .92; pipe.u.blur.value = pipe.u.ab.value = pipe.u.drops.value = 0; pipe.build(show.scene, camera, quality(), .2); resize(); }
function clearRace() { for (const v of G.cars) v.view?.dispose(); G.cars = []; G.ghost?.view.dispose(); G.ghost = null; W.dispose(); W = null; parts = items = itemView = null; live?.dispose(); live = null; }

// ---- race setup ---------------------------------------------------------------------------------
async function startRace() {
  if (G.state === 'loading') return; G.state = 'loading'; sound.start(); $('menu').hidden = $('result').hidden = $('pause').hidden = true; $('load').classList.remove('off'); await load(.03, TRACKS[save.track].name); if (W) clearRace();
  const def = TRACKS[save.track], q = quality(); W = await buildWorld(def, renderer, q, load); T = W.T; G.def = def; G.trial = save.mode === 'trial'; G.laps = G.trial ? 99 : def.laps;
  parts = new Particles(W.scene); sparks = new Sparks(W.scene); skids = new Skids(W.scene); rain = W.th.rain ? makeRain(W.scene) : null;
  headlight = null; if (W.th.head > .3) { headlight = new THREE.SpotLight(0xfff0d8, W.th.head * 80, 110, .5, .8, .9); W.scene.add(headlight, headlight.target); }
  await load(.86, 'Rolling out the cars'); const base = carOf(save.car), spec = makeSpec(base, save.up[save.car]), mine = makeCar(spec, true); mine.name = 'You'; mine.view = createCar(base.body, PAINTS[save.paint[save.car] ?? 0][1]);
  const grid = []; if (!G.trial) { const names = RIVALS.slice().sort(() => Math.random() - .5), cols = PAINTS.map((p, i) => i).filter(i => i !== save.paint[save.car]).sort(() => Math.random() - .5); for (let i = 0; i < 5; i++) { const b = CARS[(i * 3 + 1 + save.track) % 4], s = { ...makeSpec(b) }; for (const [k, m] of [['top', .8], ['acc', .75], ['grip', .75]]) s[k] = lerp(s[k], spec[k], m) * (1 + (i - 2) * .006); const c = makeCar(s, false); c.name = names[i]; c.view = createCar(b.body, PAINTS[cols[i % cols.length]][1], { darkRims: i % 2 }); grid.push(c); } }
  items = !G.trial && save.set.items === 'on' ? layItems(T, save.track + 1) : null; if (items) itemView = new ItemView(W.scene, T, items); grid.push(mine); G.cars = grid; G.me = mine; grid.forEach(c => W.scene.add(c.view.root)); lineUp();
  if (G.trial && ghosts[def.id]) { const v = createCar(ghosts[def.id].body, '#f6ecdc', { shadow: 0 }); v.root.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.material.type !== 'MeshBasicMaterial') { o.material = new THREE.MeshBasicMaterial({ color: 0x9fe8f0, transparent: true, opacity: .1, depthWrite: false, blending: THREE.AdditiveBlending }); } else o.visible = false; } }); W.scene.add(v.root); G.ghost = { view: v, data: ghosts[def.id].d }; }
  drawMapBase(); renderer.toneMapping = THREE.NoToneMapping; pipe.u.toneMappingExposure.value = W.th.exposure; pipe.u.drops.value = W.th.rain ? 1 : 0; pipe.build(W.scene, camera, q, W.th.bloom, { dir: W.sunDir, col: W.th.sunCol, k: W.th.shaft }); live?.dispose(); live = q.live ? new LiveCube(W.scene, q.live) : null; if (live) mine.view.live(live.rt.texture, def.theme === 'night' ? 1 : .6); resize();
  await load(.93, 'Last checks'); intro(0); updateViews(0, 1); render(1 / 60); await load(1, 'Go time'); beginGrid();
}
function lineUp() { bankLoot(); if (items) { resetItems(items); itemView.clear(); } G.cars.forEach((c, i) => { placeCar(c, T, T.len - 9 - i * 8, i % 2 ? 3.1 : -3.1); c.prog = -(9 + i * 8); c.laps = 0; c.finished = 0; c.lapStart = 0; c.nitro = c.isPlayer ? .5 : .6; c.driftScore = 0; c.ai = null; c.stuck = 0; c.bestLap = 0; c.lastLap = 0; c.pace = 1; c.vDisp = 0; c.over = c.guard = c.slick = 0; c.oilAt = null; Object.assign(c.inp, { steer: 0, throttle: 0, brake: 0, hand: false, nitro: false }); }); G.rec = []; G.clock = 0; G.time = 0; G.loot = 0; G.chainT = -9; G.driftBank = 0; G.driftNow = 0; G.order = [...G.cars]; }
function beginGrid() { G.state = 'grid'; G.t = params.has('test') ? 5 : 0; G.count = 4; say(''); $('hud').hidden = true; $('load').classList.add('off'); $('unit').textContent = save.set.units === 'mph' ? 'mph' : 'km/h'; W.startLights.forEach(l => l.material.color.set(0x1a0705)); sound.play(G.def.id); canvas.focus?.(); G.view = G.view || 0; camera.userData.init = false; }
function restart() { $('pause').hidden = $('result').hidden = true; lineUp(); beginGrid(); G.t = 3.2; }

// ---- input --------------------------------------------------------------------------------------
const keys = {}, MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'hand', ShiftLeft: 'nos', ShiftRight: 'nos', KeyN: 'nos', KeyB: 'back' };
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) return; const racing = ['grid', 'race', 'finish', 'pause'].includes(G.state); if (racing && (MAP[e.code] || e.code === 'Space') && G.state !== 'pause' && !(G.state === 'finish')) e.preventDefault(); if (MAP[e.code]) keys[MAP[e.code]] = true; if (e.repeat) return;
  if (G.state === 'menu') { if (e.target.tagName === 'INPUT') return; if (e.code === 'ArrowLeft') cycle(-1); if (e.code === 'ArrowRight') cycle(1); if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { save.track = (save.track + (e.code === 'ArrowUp' ? 2 : 1)) % 3; store(); refreshMenu(); e.preventDefault(); } if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') $('go').click(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') pause(); if (e.code === 'KeyC') { G.view = (G.view + 1) % 3; camera.userData.init = false; } if (e.code === 'KeyR' && G.state === 'race') resetCar(G.me, T); if (G.state === 'grid' && G.t < 3.2 && (e.code === 'Space' || e.code === 'Enter')) G.t = 3.2; });
addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (G.state === 'race' && !params.has('test')) pause(); });
let padPrev = {};
function pad() { let p = null; try { p = [...navigator.getGamepads?.() ?? []].find(g => g && g.connected && g.buttons.length > 9); } catch { } if (!p) return null; const b = i => p.buttons[i]?.value || 0, edge = (n, v) => { const r = v && !padPrev[n]; padPrev[n] = v; return r; }; let s = p.axes[0] || 0; s = Math.abs(s) < .1 ? 0 : Math.sign(s) * ((Math.abs(s) - .1) / .9) ** 1.4; if (b(14)) s = -1; if (b(15)) s = 1;
  if (edge('st', b(9) > .5)) { if (G.state === 'menu') $('go').click(); else if (G.state === 'finish') $('home').click(); else pause(); } if (edge('y', b(3) > .5) && G.state !== 'menu') { G.view = (G.view + 1) % 3; camera.userData.init = false; } if (edge('sel', b(8) > .5) && G.state === 'race') resetCar(G.me, T); if (G.state === 'menu') { if (edge('dl', b(14) > .5)) cycle(-1); if (edge('dr', b(15) > .5)) cycle(1); if (edge('dn', b(13) > .5)) { save.track = (save.track + 1) % 3; store(); refreshMenu(); } if (edge('a', b(0) > .5)) { sound.start(); $('go').click(); } }
  return { s, t: b(7), br: b(6), hand: b(0) > .5 || b(2) > .5, nos: b(1) > .5 || b(5) > .5, back: b(4) > .5 }; }
function readInput() { const I = G.me.inp, g = pad(), s = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); I.steer = s || g?.s || 0; I.throttle = keys.u ? 1 : g?.t || 0; I.brake = keys.d ? 1 : g?.br || 0; I.hand = !!(keys.hand || g?.hand); I.nitro = !!(keys.nos || g?.nos); G.back = !!(keys.back || g?.back); }
function pause() { if (G.state === 'race' || G.state === 'grid') { G.was = G.state; G.state = 'pause'; $('pause').hidden = false; sound.quiet(); $('resume').focus(); } else if (G.state === 'pause') { G.state = G.was; $('pause').hidden = true; document.activeElement?.blur?.(); } }
$('resume').onclick = pause; $('restart').onclick = restart; $('quit').onclick = $('home').onclick = openMenu; $('again').onclick = restart;

// ---- HUD ----------------------------------------------------------------------------------------
let msgT = 0; function say(t, small, dur = 1.1) { const m = $('msg'); m.className = small ? 's' : ''; m.textContent = t; if (t) { void m.offsetWidth; m.classList.add('in'); } msgT = dur; }
const arc = (a0, a1, r = 118) => { const P = a => [150 + Math.cos(a) * r, 146 + Math.sin(a) * r], [x0, y0] = P(a0), [x1, y1] = P(a1); return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; }, A0 = Math.PI * .93, A1 = Math.PI * 2.07;
$('arcBg').setAttribute('d', arc(A0, A1)); $('arcRed').setAttribute('d', arc(lerp(A0, A1, .87), A1)); $('arc').setAttribute('d', arc(A0, A1)); $('arc').setAttribute('pathLength', 100); for (let i = 0; i <= 8; i++) { const a = lerp(A0, A1, i / 8), l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('x1', 150 + Math.cos(a) * 98); l.setAttribute('y1', 146 + Math.sin(a) * 98); l.setAttribute('x2', 150 + Math.cos(a) * 106); l.setAttribute('y2', 146 + Math.sin(a) * 106); $('ticks').append(l); }
const mc = $('map').getContext('2d'); let mapBase, mapX;
function drawMapBase() { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.px[i]); x1 = Math.max(x1, T.px[i]); z0 = Math.min(z0, T.pz[i]); z1 = Math.max(z1, T.pz[i]); } const k = 310 / Math.max(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; mapX = (x, z) => [180 + (x - cx) * k, 180 + (z - cz) * k]; mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 360; const c = mapBase.getContext('2d'); c.lineJoin = 'round'; for (const [w, s] of [[17, 'rgba(16,26,28,.65)'], [8, '#f6ecdc']]) { c.beginPath(); for (let i = 0; i < T.n; i += 3) c[i ? 'lineTo' : 'moveTo'](...mapX(T.px[i], T.pz[i])); c.closePath(); c.lineWidth = w; c.strokeStyle = s; c.stroke(); } const [sx, sy] = mapX(T.px[0], T.pz[0]); c.fillStyle = '#ff4d2d'; c.fillRect(sx - 3, sy - 13, 6, 26); }
let hudT = 0, lastBoard = '';
function updateHud(dt) {
  const c = G.me, mph = save.set.units === 'mph', sp = Math.abs(c.v) * (mph ? 2.237 : 3.6); $('arc').style.strokeDasharray = `${clamp(c.rpm, 0, 1) * 100} 200`; $('nitro').style.transform = `scaleX(${c.nitro})`; $('nitro').parentElement.classList.toggle('hot', c.boosting);
  if (G.tip > 0 && G.state === 'race' && (G.tip -= dt) <= 0) { say('Hold Shift for extra gas', true, 2.6); save.hints++; store(); }
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').textContent = ''; hudT += dt; if (hudT < .05) return; hudT = 0;
  $('speed').textContent = Math.round(sp); $('gear').textContent = c.v < -1 ? 'R' : c.gear; $('time').textContent = fmt(Math.max(.001, G.trial ? G.time - c.lapStart : G.time)); $('wrong').classList.toggle('on', c.wrong > .8);
  $('loot').hidden = !items; $('lootN').textContent = (G.loot || 0).toLocaleString('en-US'); for (const [id, v, m] of [['pGas', c.over, 3.2], ['pGuard', c.guard, 14]]) { $(id).hidden = !(v > 0); $(id).style.setProperty('--v', v / m * 100 + '%'); }
  const lap = clamp(c.laps + 1, 1, G.laps); $('lap').textContent = G.trial ? `Lap ${lap}` : `Lap ${lap} of ${G.laps}`; $('last').textContent = [c.lastLap ? `Last ${fmt(c.lastLap)}` : '', save.best[G.def.id] ? `Best ${fmt(save.best[G.def.id])}` : ''].filter(Boolean).join('  ·  ');
  if (!G.trial) { const o = G.order, me = o.indexOf(c); $('pos').textContent = me + 1; const key = o.map(q => q.name).join() + Math.round(G.time * 2); if (key !== lastBoard) { lastBoard = key; $('board').replaceChildren(...o.map((q, i) => { const l = el('li', q === c ? 'me' : ''), gap = (q.prog - c.prog) / Math.max(20, Math.abs(c.v)); l.append(el('span', '', i + 1), el('span', '', q.name), el('span', '', q === c ? '' : (gap > 0 ? '+' : '−') + Math.abs(gap).toFixed(1))); return l; })); } }
  mc.clearRect(0, 0, 360, 360); mc.drawImage(mapBase, 0, 0); for (const q of G.cars) { const [x, y] = mapX(q.x, q.z), me = q === c; mc.beginPath(); mc.arc(x, y, me ? 13 : 9, 0, 7); mc.fillStyle = me ? '#ff4d2d' : '#ffb62e'; mc.fill(); mc.lineWidth = 3; mc.strokeStyle = '#101a1c'; mc.stroke(); }
}

// ---- views --------------------------------------------------------------------------------------
const up = new V3(0, 1, 0), tmp = new V3(), fwd = new V3();
function updateViews(dt, a) {
  for (const c of G.cars) {
    const v = c.view, x = lerp(c.px, c.x, a), y = lerp(c.py, c.y, a), z = lerp(c.pz, c.z, a), h = c.ph + wrapAngle(c.h - c.ph) * a; c.rx = x; c.ry = y; c.rz = z; c.rh = h; v.root.position.set(x, y, z);
    const s = c.pr.s, sl = T.lerpAt(T.slope, s), bk = T.lerpAt(T.bank, s), th = Math.atan2(T.lerpAt(T.tx, s), T.lerpAt(T.tz, s)) - h, cs = Math.cos(th), sn = Math.sin(th); v.root.rotation.set(-Math.atan(sl * cs - bk * sn), h, -Math.atan(-sl * sn - bk * cs), 'YXZ');
    v.chassis.rotation.set(c.pitch, 0, -c.roll); v.chassis.position.y = c.kerb ? Math.random() * .02 : Math.sin(G.clock * 31 + s) * .0015 * Math.min(1, c.v / 40);
    for (const w of v.wheels) { w.spin.rotation.x = c.wheel; if (w.front) w.steer.rotation.y = -c.st * lerp(.52, .16, clamp(c.v / 60, 0, 1)) - (c.drift ? c.slip * .5 : 0); }
    v.lights(W.th.head, c.brake > .1 || c.inp.hand ? 1 : 0); for (const f of v.flames) { f.visible = c.boosting; if (c.boosting) f.scale.set(1, 1, .55 + Math.random() * .65); }
  }
  if (G.ghost) { const d = G.ghost.data, t = Math.max(0, G.time - G.me.lapStart) * 10, i = Math.floor(t) * 3, ok = G.state === 'race' && i + 5 < d.length; G.ghost.view.root.visible = ok; if (ok) { const f = t % 1, X = k => lerp(d[i + k], d[i + 3 + k], f) / 100, h0 = d[i + 2] / 1000, h1 = d[i + 5] / 1000, p = T.project(X(0), X(1), null, {}); G.ghost.view.root.position.set(X(0), T.lerpAt(T.py, p.s) - T.lerpAt(T.bank, p.s) * p.d, X(1)); G.ghost.view.root.rotation.y = h0 + wrapAngle(h1 - h0) * f; } }
}
function effects(dt) {
  const wet = W.th.wet === 2; for (const c of G.cars) {
    if ((c.rx - camera.position.x) ** 2 + (c.rz - camera.position.z) ** 2 > 14000) continue; const sp = Math.abs(c.v), fx = Math.sin(c.rh), fz = Math.cos(c.rh), rx = -fz, rz = fx, K = c.view.B, slide = c.drift || Math.abs(c.slip) > .16 || (c.brake > .8 && sp > 22) || (c.throttle > .9 && sp < 9 && G.state === 'race' && c.gear === 1), key = c.name;
    for (const s of [-1, 1]) { const x = c.rx + fx * K.wr + rx * s * .8, z = c.rz + fz * K.wr + rz * s * .8, y = c.ry - T.lerpAt(T.bank, c.pr.s) * s * .8; skids.mark(key + s, x, y + .015, z, rx, rz, slide && sp > 3 ? (wet ? .18 : .5) : 0);
      if (slide && Math.random() < dt * 70) { const k = wet ? [.55, .6, .7] : W.th.sunCol === 0xffa566 ? [.92, .72, .66] : [.93, .93, .95], l = wet || W.th.lamps ? .55 : .9; parts.emit(x, y + .2, z, c.vx * .25 + (Math.random() - .5) * 2, .8 + Math.random(), c.vz * .25 + (Math.random() - .5) * 2, { life: .8 + Math.random() * .7, size: .7, grow: 4.5, r: k[0] * l, g: k[1] * l, b: k[2] * l, a: wet ? .14 : .3 }); }
      if (wet && sp > 18 && Math.random() < dt * sp * .55) parts.emit(x - fx * .6, y + .12, z - fz * .6, c.vx * .45 + (Math.random() - .5) * 2, 1.2 + Math.random() * 1.4, c.vz * .45 + (Math.random() - .5) * 2, { life: .55, size: .5, grow: 4, r: .42, g: .42, b: .5, a: .11 }); }
    if (c.boosting) { const [ex, ey] = c.view.K.exhaust[0]; if (Math.random() < dt * 40) parts.emit(c.rx - fx * 2.5, c.ry + ey, c.rz - fz * 2.5, c.vx * .7, .2, c.vz * .7, { life: .3, size: .5, grow: 2, r: .3, g: .8, b: 1.6, a: .16 }); }
    const hit = c.sparkW || 0; if (hit > 1.2) { const s = c.hitSide, n = Math.min(26, 3 + hit * 2 | 0); for (let i = 0; i < n; i++) sparks.emit(c.rx + rx * s * 1 + fx * (Math.random() * 3 - 1.4), c.ry + .3 + Math.random() * .4, c.rz + rz * s * 1 + fz * (Math.random() * 3 - 1.4), c.vx * (.5 + Math.random() * .4) - rx * s * Math.random() * 5, Math.random() * 4.5, c.vz * (.5 + Math.random() * .4) - rz * s * Math.random() * 5); }
    const ch = c.sparkC || 0; if (ch > 2) for (let i = 0; i < Math.min(18, ch * 2); i++) sparks.emit(c.hx, c.ry + .5, c.hz, c.vx * .8 + (Math.random() - .5) * 7, Math.random() * 4, c.vz * .8 + (Math.random() - .5) * 7);
    if (c === G.me) { const m = Math.max(hit, ch); if (m > 2.5 && G.clock - (G.lastHit || 0) > .16) { sound.crash(m); G.shake = Math.min(1, m / 16); G.lastHit = G.clock; } if (c.gear !== c.gPrev) { if (c.gear > (c.gPrev || 1)) { sound.shift(); if (Math.random() < .5) sound.pop(); } c.gPrev = c.gear; } }
    c.sparkW = c.sparkC = 0;
  } parts.update(dt); sparks.update(dt); skids.update();
}

// ---- cameras ------------------------------------------------------------------------------------
const cp = new V3(), cl = new V3();
function chase(dt) {
  const c = G.me, U = camera.userData, sp = clamp(c.v / 85, 0, 1.2), back = G.back ? -1 : 1; fwd.set(Math.sin(c.rh), 0, Math.cos(c.rh));
  if (G.view === 2) { const v = c.view.root; v.updateMatrixWorld(); cp.set(0, 1.0, c.view.K.front - .85); if (G.back) cp.z = -1.6; v.localToWorld(cp); camera.position.copy(cp); cl.set(0, .98, back * 14); v.localToWorld(cl); camera.up.set(0, 1, 0).applyQuaternion(v.quaternion).lerp(up, .5).normalize(); camera.lookAt(cl); }
  else { // the camera follows a blend of where the car points and where it is going
    const moving = Math.hypot(c.vx, c.vz) > 6 && c.v > 0, want = moving ? c.rh + wrapAngle(Math.atan2(c.vx, c.vz) - c.rh) * .55 : c.rh; if (!U.init) { U.h = want; U.y = c.ry; U.d = 5.9; U.init = true; } U.h += wrapAngle(want - U.h) * Math.min(1, dt * 6.5); U.y += (c.ry - U.y) * Math.min(1, dt * 14); const far = G.view === 1; U.d += ((far ? 8.4 : 5.7) + sp * .5 + clamp(c.ax, -14, 16) * .035 - U.d) * Math.min(1, dt * 4); const h = U.h + (G.back ? Math.PI : 0), dx = Math.sin(h), dz = Math.cos(h), hh = far ? 3 : 1.95;
    camera.position.set(c.rx - dx * U.d, U.y + hh, c.rz - dz * U.d); const p = T.project(camera.position.x, camera.position.z, c.pr.i, {}), lim = T.wall - .5; if (Math.abs(p.d) > lim) { const o = Math.abs(p.d) - lim; camera.position.x -= p.rx * Math.sign(p.d) * o; camera.position.z -= p.rz * Math.sign(p.d) * o; } camera.position.y = Math.max(camera.position.y, T.lerpAt(T.py, p.s) - T.lerpAt(T.bank, p.s) * p.d + 1.1);
    const sl = T.lerpAt(T.py, c.pr.s + 14) - T.lerpAt(T.py, c.pr.s); cl.set(c.rx + dx * 7, c.ry + .95 + (G.back ? 0 : sl * .55), c.rz + dz * 7); camera.up.set(0, 1, 0); if (!calm) { const r = clamp(-c.yr * .035, -.045, .045); U.roll = lerp(U.roll || 0, r, Math.min(1, dt * 4)); camera.up.set(Math.cos(h) * U.roll, 1, -Math.sin(h) * U.roll).normalize(); } camera.lookAt(cl); }
  G.shake = Math.max(0, (G.shake || 0) - dt * 2.4); if (!calm) { const k = G.shake * .16 + (c.kerb ? .018 : 0) + Math.max(0, sp - .7) * .018 + (c.boosting ? .018 : 0); camera.position.x += (Math.random() - .5) * k; camera.position.y += (Math.random() - .5) * k; }
  const fov = (G.view === 2 ? 66 : 58) + sp * 17 + (c.boosting ? 9 : 0), want = camera.aspect < 1.2 ? fov + 12 : fov; U.fov = lerp(U.fov || want, want, Math.min(1, dt * 3.5)); camera.fov = U.fov; camera.updateProjectionMatrix();
  pipe.u.blur.value = calm ? 0 : lerp(pipe.u.blur.value, clamp(sp - .35, 0, 1) * .085 + (c.boosting ? .085 : 0), Math.min(1, dt * 5)); pipe.u.ab.value = c.boosting ? .006 : .001;
}
function intro(t) { const c = G.me, k = clamp(t / 3.2, 0, 1), shot = k < .5 ? 0 : 1, q = (k * 2) % 1, h = c.h; camera.up.copy(up); if (!shot) { const p = T.pointAt(c.pr.s + 60 - q * 14, 1 - q * 2.5); camera.position.set(p.x, p.y + 1.5 + q * 1.4, p.z); camera.fov = 34; tmp.set(...(p => [p.x, p.y + 1, p.z])(T.pointAt(c.pr.s + 22, 0))); } else { const a = h + 2.6 - q * .7; camera.position.set(c.x + Math.sin(a) * 5.4, c.y + .75 + q * .4, c.z + Math.cos(a) * 5.4); camera.fov = 42; tmp.set(c.x, c.y + .6, c.z); } camera.lookAt(tmp); camera.updateProjectionMatrix(); fwd.set(Math.sin(h), 0, Math.cos(h)); }
function orbit(dt) { const c = G.me; G.orb = (G.orb || 0) + dt * .32; const a = c.rh + Math.PI + Math.sin(G.orb * .9 + .6) * .5, r = 7.2, U = camera.userData; camera.up.copy(up); tmp.set(c.rx + Math.sin(a) * r, c.ry + 1.7, c.rz + Math.cos(a) * r); const p = T.project(tmp.x, tmp.z, c.pr.i, {}), lim = T.wall - .4; if (Math.abs(p.d) > lim) { const o = Math.abs(p.d) - lim; tmp.x -= p.rx * Math.sign(p.d) * o; tmp.z -= p.rz * Math.sign(p.d) * o; } camera.position.copy(tmp); camera.fov = 50; cl.set(c.rx, c.ry + .7, c.rz); camera.lookAt(cl); camera.setViewOffset(innerWidth, innerHeight, innerWidth > 900 ? innerWidth * .17 : 0, 0, innerWidth, innerHeight); fwd.set(Math.sin(c.rh), 0, Math.cos(c.rh)); pipe.u.blur.value *= .9; pipe.u.ab.value = 0; }

// ---- simulation ---------------------------------------------------------------------------------
const STEP = 1 / 120; let acc = 0;
function simulate(frozen) {
  const me = G.me, skill = [.88, .955, 1.02][save.diff]; for (const c of G.cars) { if (c !== me || G.auto || G.state === 'finish') { if (!frozen) drive(c, T, G.cars, STEP, c === me ? .9 : skill, items, c === me ? .95 : [.7, .85, .95][save.diff]); else c.inp.throttle = .5 + .5 * Math.sin(G.clock * 9 + c.x); if (!c.isPlayer) { const gap = c.prog - me.prog; c.pace = 1 - clamp(gap / 700, -.055, .075); } }
    // slipstream
    c.draft = 0; if (!frozen && c.v > 25) for (const o of G.cars) { if (o === c) continue; const d = o.prog - c.prog; if (d > 4 && d < 26 && Math.abs(o.pr.d - c.pr.d) < 1.7) c.draft = Math.max(c.draft, 1 - (d - 4) / 22); }
    stepCar(c, T, STEP, frozen); c.sparkW = Math.max(c.sparkW || 0, c.hitWall); }
  if (frozen) return; collide(G.cars); G.time += STEP; if (items) stepItems(items, G.cars, G.time, touched);
  for (const c of G.cars) { c.sparkC = Math.max(c.sparkC || 0, c.hitCar); if (c.stuck > 2.5 && c !== me) resetCar(c, T); const L = Math.floor(c.prog / T.len); if (L > c.laps && !c.finished) { c.laps = L; const t = G.time - c.lapStart; c.lapStart = G.time; c.lastLap = t; if (!c.bestLap || t < c.bestLap) c.bestLap = t; if (c === me) lapDone(t); if (L >= G.laps) { c.finished = G.time; if (c === me) finish(); } } }
  if (G.trial) { const n = Math.floor((G.time - me.lapStart) * 10); while (G.rec.length <= n * 3) G.rec.push(Math.round(me.x * 100), Math.round(me.z * 100), Math.round(me.h * 1000)); }
  if (me.drift && Math.abs(me.slip) > .15) { G.driftNow += Math.abs(me.slip) * me.v * STEP * 9; G.driftHold = .7; } else if (G.driftNow > 0) { if (me.hitWall > 3) { G.driftNow = 0; $('drift').textContent = 'Drift lost'; } G.driftHold -= STEP; if (G.driftHold <= 0) { G.driftBank += G.driftNow; G.driftNow = 0; } }
}
const PRIZE_TEXT = { nitro: 'Nitro full', gas: 'Extra gas!', guard: 'Guard on', jackpot: `Jackpot +${JACKPOT}` };
function touched(kind, c, o, bonus) {
  if (KINDS[kind]?.hazard && kind !== 'oil') itemView.knock(o); if (c !== G.me) return; const mine = G.state === 'race';
  if (kind === 'token' || kind === 'jackpot') { if (!mine) return; G.loot += kind === 'token' ? TOKEN + bonus : JACKPOT; G.chain = G.time - (G.chainT ?? -9) < 1.2 ? (G.chain || 0) + 1 : 0; G.chainT = G.time; const e = $('loot'); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); }
  if (kind === 'token') { sound.token(G.chain, bonus); if (bonus) say(`Clean sweep +${bonus}`, true, .9); }
  else if (PRIZE_TEXT[kind]) { sound.prize(kind); say(PRIZE_TEXT[kind], true, 1.1); }
  else if (kind === 'oil') { sound.oil(); say('Oil!', true, .8); G.shake = Math.max(G.shake || 0, .35); }
  else if (kind === 'saved') sound.prize('guard');
  else { sound.knock(kind); G.shake = Math.max(G.shake || 0, kind === 'crate' ? .7 : .25); }
}
function lapDone(t) { const id = G.def.id, best = save.best[id], rec = !best || t < best; if (rec && !G.auto) { save.best[id] = t; store(); if (G.trial) { ghosts[id] = { body: carOf(save.car).body, d: G.rec.slice() }; try { localStorage.setItem('outerloop.ghosts', JSON.stringify(ghosts)); } catch { } } } G.rec = []; if (G.me.laps < G.laps) say(rec && best ? `New best lap ${fmt(t)}` : G.laps - G.me.laps === 1 ? 'Final lap' : `Lap ${fmt(t)}`, true, 2.2); sound.beep(false); }
function finish() {
  G.state = 'finish'; G.orb = 0; const order = rank(), place = order.indexOf(G.me) + 1, prize = Math.round([4000, 2600, 1700, 1100, 700, 400][place - 1] * [1, 1.35, 1.8][save.diff] * (1 + save.track * .12) / 50) * 50, drift = Math.round((G.driftBank + G.driftNow) / 12), loot = G.loot; save.credits += prize + drift; bankLoot(); store(); say(['', 'You win', 'Second place', 'Third place'][place] || 'Finished', true, 2.5); sound.beep(true);
  setTimeout(() => { if (G.state !== 'finish') return; $('hud').hidden = true; $('result').hidden = false; $('rTitle').textContent = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][place]; G.rowT = 0; rows(); const parts = [drift ? `${drift.toLocaleString('en-US')} from drifting` : '', loot ? `${loot.toLocaleString('en-US')} picked up on the road` : ''].filter(Boolean); $('prize').textContent = `${(prize + drift + loot).toLocaleString('en-US')} credits earned` + (parts.length ? `, ${parts.join(', ')}` : ''); $('home').focus(); }, params.has('test') ? 50 : 2300);
}
const rank = () => [...G.cars].sort((a, b) => (a.finished && b.finished) ? a.finished - b.finished : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog);
function rows() { $('rows').replaceChildren(...rank().map((c, i) => { const r = el('tr', c === G.me ? 'me' : ''); r.append(el('td', '', i + 1), el('td', '', c.name), el('td', '', c.spec.name), el('td', '', c.finished ? fmt(c.finished) : 'still racing')); return r; })); }

// ---- frame --------------------------------------------------------------------------------------
function render(dt) {
  if (G.skip) return;
  renderer.info.reset(); pipe.u.time.value = G.clock % 97;
  if (G.state === 'menu') { pipe.render(dt); return; }
  if (headlight) { const c = G.me; headlight.position.set(c.rx + Math.sin(c.rh) * 1.9, c.ry + .75, c.rz + Math.cos(c.rh) * 1.9); headlight.target.position.set(c.rx + Math.sin(c.rh) * 24, c.ry - .4, c.rz + Math.cos(c.rh) * 24); headlight.target.updateMatrixWorld(); }
  W.update(dt, G.clock, camera, { x: G.me.rx, y: G.me.ry, z: G.me.rz }, { x: fwd.x, z: fwd.z }); if (rain) { const u = rain.material.uniforms; u.t.value = G.clock; u.c.value.copy(camera.position); u.v.value.set(G.me.vx, 0, G.me.vz); }
  if (itemView) itemView.update(dt, G.clock, camera.position, G.time, G.cars);
  if (live) live.update(renderer, G.me.rx, G.me.ry + .9, G.me.rz, [G.me.view.root, rain, parts.mesh, W.cones].filter(Boolean));
  if (W.mirror) W.mirror(camera, [rain, parts.mesh, skids.mesh, sparks.mesh]); pipe.render(dt);
}
function frame(dt) {
  G.clock += dt; const st = G.state;
  if (st === 'menu') { pad(); show.turn += dt * .16; show.drop = Math.max(0, (show.drop || 0) - dt * 2.2); const c = show.car; c.root.rotation.y = show.turn; c.chassis.position.y = Math.sin(show.drop * 9) * show.drop * .04; for (const w of c.wheels) if (w.front) w.steer.rotation.y = .32; camera.clearViewOffset(); camera.up.copy(up); const wide = innerWidth > 700; camera.fov = wide ? 30 : 44; camera.position.set(0, 1.75, 11.2); camera.lookAt(0, .55, 0); camera.setViewOffset(innerWidth, innerHeight, wide ? -innerWidth * .05 : 0, -innerHeight * (wide ? .07 : .02), innerWidth, innerHeight); camera.updateProjectionMatrix(); adapt(dt); render(dt); return; }
  if (st === 'loading' || st === 'boot') return;
  if (st === 'pause') { pad(); render(0); return; }
  readInput(); camera.clearViewOffset(); let frozen = false;
  if (st === 'grid') { frozen = true; G.t += dt; if (G.t >= 3.2) { if ($('hud').hidden) { $('hud').hidden = false; $('board').hidden = G.trial; document.querySelector('.h-pos b').hidden = document.querySelector('.h-pos span').hidden = G.trial; } const n = 4 - Math.floor((G.t - 3.2) / .85); if (n !== G.count && n > 0 && n < 4) { G.count = n; say(n); sound.beep(false); W.startLights[3 - n].material.color.setRGB(6, .5, .2); } if (G.t > 3.2 + .85 * 4) { G.state = 'race'; G.tip = save.hints < 4 ? 2.2 : 0; say('Go'); sound.beep(true); W.startLights.forEach(l => l.material.color.setRGB(.6, 5, 2)); const r = G.me.rpm; if (r > .55 && r < .84) { G.me.nitro = Math.min(1, G.me.nitro + .25); say('Perfect start', true, 1.6); G.launch = .8; } } } }
  acc += Math.min(dt, .1); while (acc >= STEP) { if (G.launch > 0 && G.state === 'race') { G.launch -= STEP; G.me.vx += Math.sin(G.me.h) * 5 * STEP; G.me.vz += Math.cos(G.me.h) * 5 * STEP; } simulate(frozen); acc -= STEP; }
  G.order = rank(); updateViews(dt, acc / STEP); for (const c of G.cars) if (c !== G.me) c.view.root.visible = (c.rx - camera.position.x) ** 2 + (c.rz - camera.position.z) ** 2 > 6.5; if (G.state === 'finish') { orbit(dt); G.rowT += dt; if (!$('result').hidden && G.rowT > .5) { G.rowT = 0; rows(); } } else if (G.state === 'grid' && G.t < 3.2) intro(G.t); else chase(dt);
  effects(dt); updateHud(dt); const D = $('drift'); if (G.driftNow > 40) { D.textContent = `Drift ${Math.round(G.driftNow)}`; } D.classList.toggle('on', G.driftNow > 40);
  let near = null; for (const c of G.cars) { if (c === G.me) continue; const dx = c.rx - camera.position.x, dz = c.rz - camera.position.z, d = Math.hypot(dx, dz); if (!near || d < near.dist) near = { c, dist: d, dx, dz }; } if (near) { const rv = (near.dx * (near.c.vx - G.me.vx) + near.dz * (near.c.vz - G.me.vz)) / Math.max(1, near.dist); near.dop = clamp(1 - rv / 340, .8, 1.25); near.pan = clamp((near.dx * -fwd.z + near.dz * fwd.x) / Math.max(4, near.dist), -1, 1); } sound.drive(G.me, near, W.th.wet, G.state !== 'pause');
  adapt(dt); render(dt);
}
let prev = 0; function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, (t - prev) / 1000 || .016); prev = t; try { frame(dt); } catch (e) { if (!G.err) { G.err = e; console.error(e); } } }

(async () => {
  await load(.2, 'Starting up'); try { await Promise.race([Promise.all(['800 italic 40px', '600 italic 20px', '500 20px', '700 20px'].map(f => document.fonts.load(`${f} "Barlow Condensed"`))), new Promise(r => setTimeout(r, 2500))]); } catch { }
  await load(.5, 'Polishing the bodywork'); buildShowroom(); openMenu(); render(0); await load(1, 'Ready'); $('load').classList.add('off');
  if (params.has('test')) Object.assign(window, { G, frame, startRace, save, openMenu, camera, renderer, cycle, keys, show: () => show, W: () => W, T: () => T, pipe, refreshMenu, showCar, items: () => items }); else requestAnimationFrame(loop); document.title = params.has('test') ? 'ready' : 'Outer Loop';
})();
