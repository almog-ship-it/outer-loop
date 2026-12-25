// Post-processing, particles, skid marks and rain.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { softDot } from './textures.js';

// A single NaN or infinite pixel would be smeared into a huge black block by the bloom blur. Test the bits, because Metal's fast maths may drop isnan().
const SAFE = `
vec3 safe(vec3 c){ uvec3 e=floatBitsToUint(c)&0x7f800000u; return any(equal(e,uvec3(0x7f800000u)))?vec3(0.):clamp(c,0.,6e4); }
`;

const Final = {
  uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, blur: { value: 0 }, vig: { value: .9 }, ab: { value: 0 }, time: { value: 0 }, fade: { value: 0 }, sat: { value: 1.06 }, center: { value: new THREE.Vector2(.5, .54) }, aspect: { value: 1.6 }, drops: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
  fragmentShader: `#include <common>
    #include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse; uniform float blur,vig,ab,time,fade,sat,aspect,drops; uniform vec2 center; varying vec2 vUv;
    ${SAFE}
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 uv=vUv; vec2 d=uv-center; float r=length(d*vec2(1.,.85)); 
      if(drops>0.){ vec2 g=uv*vec2(aspect,1.)*13.; g.y+=floor(g.x)*.37; vec2 id=floor(g); float rnd=h(id); float ph=fract(time*(.12+rnd*.16)+rnd*7.); vec2 c=vec2(.3+.4*h(id+3.),.25+.5*h(id+5.)); vec2 q=fract(g)-c; float rad=.02+.11*(1.-ph); float s=step(.7,rnd)*(1.-smoothstep(0.,rad,length(q))); uv-=q*s*.05*drops; }
      float amt=blur*smoothstep(.12,.75,r); vec3 c=vec3(0.);
      if(amt>.0005){ float j=h(gl_FragCoord.xy+time)*.6; for(int i=0;i<9;i++){ float t=(float(i)+j)/9.; c+=min(safe(texture2D(tDiffuse,uv-d*amt*t).rgb),vec3(30.)); } c/=9.; } else c=safe(texture2D(tDiffuse,uv).rgb);
      if(ab>.0001 && amt<.0005){ vec2 o=d*ab*r; c.r=mix(c.r,safe(texture2D(tDiffuse,uv+o).rgb).r,.6); c.b=mix(c.b,safe(texture2D(tDiffuse,uv-o).rgb).b,.6); }
      c*=1.-vig*smoothstep(.35,1.05,length((vUv-.5)*vec2(1.15,1.)))*.62;
      c=ACESFilmicToneMapping(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=mix(c*vec3(.96,.99,1.06),c*vec3(1.03,1.,.95),smoothstep(0.,.8,l));
      c=clamp(c,0.,1.); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); c+=(h(gl_FragCoord.xy*.7+time)-.5)/160.; gl_FragColor=vec4(c*(1.-fade),1.); }`,
};

// Half-resolution ambient occlusion (red) and sun shafts (green), then a depth-aware blend back over the frame.
class AirPass extends Pass {
  constructor(camera, sun, sunCol, k) { super(); this.cam = camera; this.sun = sun; const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }', dep = 'uniform sampler2D tD; uniform mat4 pi; vec3 vpos(vec2 u,float d){ vec4 p=pi*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }';
    this.rt = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
    this.a = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, pi: { value: new THREE.Matrix4() }, pj: { value: new THREE.Matrix4() }, sp: { value: new THREE.Vector3() }, asp: { value: 1 } }, vertexShader: vs, fragmentShader: 'varying vec2 vUv; uniform mat4 pj; uniform vec3 sp; uniform float asp;' + dep + `
      void main(){ float d=texture2D(tD,vUv).r; float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float ao=1.;
        if(d<1.){ vec3 p=vpos(vUv,d); vec3 n=normalize(cross(dFdx(p),dFdy(p))); float R=clamp(-p.z*.05,.55,2.6), occ=0.; vec2 sc=vec2(pj[0][0],pj[1][1])*.5*R/-p.z; for(int i=0;i<12;i++){ float fi=(float(i)+ign)/12.; float a=float(i)*2.39996+ign*6.2831; vec2 u=vUv+vec2(cos(a),sin(a))*sc*sqrt(fi); float dd=texture2D(tD,u).r; if(dd>=1.) continue; vec3 v=vpos(u,dd)-p; float l=length(v); occ+=max(0.,dot(v/l,n)-.09)*(1.-smoothstep(R*.6,R*1.7,l)); } ao=clamp(1.-occ/12.*2.5,0.,1.); ao=mix(ao,1.,smoothstep(90.,240.,-p.z)); }
        float sh=0.; if(sp.z>0.){ vec2 st=(sp.xy-vUv)/26.; vec2 u=vUv+st*ign; for(int i=0;i<26;i++){ if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) sh+=step(1.,texture2D(tD,u).r)*(1.-float(i)/40.); u+=st; } sh=sh/26.*sp.z*exp(-length((sp.xy-vUv)*vec2(asp,1.))*2.1); }
        gl_FragColor=vec4(ao,sh,0.,1.); }` });
    this.b = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, tA: { value: this.rt.texture }, tD: { value: null }, pi: this.a.uniforms.pi, px: { value: new THREE.Vector2() }, sc: { value: new THREE.Color(sunCol).multiplyScalar(k) } }, vertexShader: vs, fragmentShader: 'varying vec2 vUv; uniform sampler2D tDiffuse,tA; uniform vec2 px; uniform vec3 sc;' + dep + SAFE + `
      void main(){ vec4 c=texture2D(tDiffuse,vUv); c.rgb=safe(c.rgb); float d0=texture2D(tD,vUv).r, z0=vpos(vUv,d0).z; vec2 s=vec2(0.); float w=0.,sh=0.; for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec2 u=vUv+(vec2(x,y)+.5)*px; vec2 a=texture2D(tA,u).rg; float z=vpos(u,texture2D(tD,u).r).z, q=exp(-abs(z-z0)*4./max(1.,-z0*.08)); s.x+=a.x*q; w+=q; sh+=a.y; }
        float ao=w>.01?s.x/w:1.; float l=dot(c.rgb,vec3(.33)); ao=mix(ao,1.,smoothstep(.7,2.2,l)); c.rgb*=mix(vec3(ao),vec3(1.),.12)*1.; c.rgb+=sc*sh/16.; gl_FragColor=c; }` }); this.q = new FullScreenQuad(); }
  setSize(w, h) { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.rt.setSize(a, b); this.b.uniforms.px.value.set(1 / a, 1 / b); this.a.uniforms.asp.value = w / h; }
  render(r, write, read) { const A = this.a.uniforms, B = this.b.uniforms, c = this.cam; A.tD.value = B.tD.value = read.depthTexture; A.pi.value.copy(c.projectionMatrixInverse); A.pj.value.copy(c.projectionMatrix); const v = new THREE.Vector3().copy(this.sun).transformDirection(c.matrixWorldInverse), f = -v.z; if (f > .02) { v.multiplyScalar(100).applyMatrix4(c.projectionMatrix); A.sp.value.set(v.x * .5 + .5, v.y * .5 + .5, Math.min(1, f * 2)); } else A.sp.value.z = 0; this.q.material = this.a; r.setRenderTarget(this.rt); this.q.render(r); B.tDiffuse.value = read.texture; this.q.material = this.b; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
  dispose() { this.rt.dispose(); this.a.dispose(); this.b.dispose(); this.q.dispose(); }
}

// A small cube of the surroundings, refreshed two sides per frame, for moving reflections on the player's car.
export class LiveCube {
  constructor(scene, size) { this.scene = scene; this.i = 0; this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.CubeCamera(.3, 900, this.rt); }
  update(r, x, y, z, hide, all) { const c = this.cam; c.position.set(x, y, z); if (c.coordinateSystem !== r.coordinateSystem) { c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); } c.updateMatrixWorld(true); const old = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const au = r.shadowMap.autoUpdate, t = r.getRenderTarget(); r.shadowMap.autoUpdate = false; for (let k = 0; k < (all ? 6 : 2); k++) { const f = this.i; this.i = (f + 1) % 6; this.rt.texture.generateMipmaps = f === 5; r.setRenderTarget(this.rt, f); r.clear(); r.render(this.scene, c.children[f]); } r.setRenderTarget(t); r.shadowMap.autoUpdate = au; hide.forEach((o, i) => o.visible = old[i]); }
  dispose() { this.rt.dispose(); }
}

export class Pipeline {
  constructor(renderer) { this.r = renderer; this.final = new ShaderPass(new THREE.ShaderMaterial({ ...Final, uniforms: THREE.UniformsUtils.clone(Final.uniforms), depthTest: false, depthWrite: false, toneMapped: false })); this.u = this.final.material.uniforms; }
  build(scene, camera, q, bloom, air) {
    this.rp?.dispose?.(); this.air?.dispose(); this.air = null; this.composer?.dispose(); this.bloom?.dispose();
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: q.msaa }); if (air && q.air) { rt.depthTexture = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType); }
    const c = this.composer = new EffectComposer(this.r, rt); c.setPixelRatio(1); c.setSize(s.x, s.y); this.rp = new RenderPass(scene, camera); c.addPass(this.rp); if (air && q.air) { this.air = new AirPass(camera, air.dir, air.col, air.k); c.addPass(this.air); }
    this.bloom = null; if (q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), bloom, .55, .92); const hp = this.bloom.materialHighPassFilter; hp.fragmentShader = SAFE + hp.fragmentShader.replace(/(vec4 texel = texture2D\( tDiffuse, vUv \);)/, '$1 texel.rgb = safe( texel.rgb );'); c.addPass(this.bloom); } c.addPass(this.final); this.u.aspect.value = s.x / s.y;
  }
  resize() { if (!this.composer) return; const s = this.r.getDrawingBufferSize(new THREE.Vector2()); this.composer.setSize(s.x, s.y); this.u.aspect.value = s.x / s.y; }
  render(dt) { this.composer.render(dt); }
}

export class Particles {
  constructor(scene, n = 700) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.g = new Float32Array(n); this.a = new Float32Array(n); this.k = new Float32Array(n); this.base = new Float32Array(n);
    const geo = this.geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); geo.setAttribute('aC', new THREE.BufferAttribute(this.c, 4)); geo.setAttribute('aS', new THREE.BufferAttribute(this.s, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: softDot(128, 1.4) }, h: { value: 800 } }, vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; uniform float h; void main(){ vC=aC; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(aS*h/max(.5,-m.z),700.); gl_Position=projectionMatrix*m; if(aC.a<=0.) gl_Position=vec4(9.,9.,9.,1.); }', fragmentShader: 'uniform sampler2D t; varying vec4 vC; void main(){ gl_FragColor=vec4(vC.rgb,texture2D(t,gl_PointCoord).a*vC.a); }' });
    this.mesh = new THREE.Points(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, { life = 1, size = 1, grow = 2, r = 1, g = 1, b = 1, a = .4, grav = 0 } = {}) { const i = this.i; this.i = (i + 1) % this.n; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c.set([r, g, b, a], i * 4); this.base[i] = size; this.g[i] = grow; this.life[i] = this.max[i] = life; this.a[i] = a; this.k[i] = grav; }
  update(dt) { const { p, v, c, s, life, max } = this; for (let i = 0; i < this.n; i++) { if (life[i] <= 0) { c[i * 4 + 3] = 0; continue; } life[i] -= dt; const t = 1 - Math.max(0, life[i]) / max[i], k = i * 3; v[k + 1] -= this.k[i] * dt; const dr = this.k[i] ? 1 : Math.exp(-dt * 1.6); v[k] *= dr; v[k + 2] *= dr; p[k] += v[k] * dt; p[k + 1] = Math.max(p[k + 1] + v[k + 1] * dt, this.k[i] ? -99 : -99); p[k + 2] += v[k + 2] * dt; s[i] = this.base[i] * (1 + this.g[i] * t); c[i * 4 + 3] = this.a[i] * (1 - t) * Math.min(1, t * 12 + .1); }
    for (const k of ['position', 'aC', 'aS']) this.geo.attributes[k].needsUpdate = true; }
}

// Streaks for sparks and rain are line segments, so they stay sharp at speed.
export class Sparks {
  constructor(scene, n = 260) { this.n = n; this.i = 0; this.p = new Float32Array(n * 6); this.q = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.l = new Float32Array(n); this.col = new Float32Array(n * 6); const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.mesh.frustumCulled = false; scene.add(this.mesh); }
  emit(x, y, z, vx, vy, vz) { const i = this.i; this.i = (i + 1) % this.n; this.q.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.l[i] = .25 + Math.random() * .5; }
  update(dt) { for (let i = 0; i < this.n; i++) { const k = i * 3, j = i * 6; if (this.l[i] <= 0) { this.col.fill(0, j, j + 6); continue; } this.l[i] -= dt; this.v[k + 1] -= 13 * dt; for (let a = 0; a < 3; a++) { this.q[k + a] += this.v[k + a] * dt; this.p[j + a] = this.q[k + a]; this.p[j + 3 + a] = this.q[k + a] - this.v[k + a] * .035; } const e = Math.max(0, this.l[i]) * 9; this.col.set([e, e * .55, e * .18, e * .3, e * .08, 0], j); } this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true; }
}

export class Skids {
  constructor(scene, n = 1400) { this.n = n; this.i = 0; this.p = new Float32Array(n * 12); this.c = new Float32Array(n * 16); const idx = []; for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh); this.last = {}; }
  mark(key, x, y, z, rx, rz, a) { const L = this.last[key]; if (a <= 0) { this.last[key] = null; return; } const w = .13, cur = [x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w, a]; if (L) { if ((L[0] - cur[0]) ** 2 + (L[2] - cur[2]) ** 2 < .16) return; const i = this.i; this.i = (i + 1) % this.n; this.p.set([...L.slice(0, 6), ...cur.slice(0, 6)], i * 12); this.c.set([.01, .01, .01, L[6], .01, .01, .01, L[6], .01, .01, .01, a, .01, .01, .01, a], i * 16); this.dirty = true; } this.last[key] = cur; }
  update() { if (this.dirty) { this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true; this.dirty = false; } }
}

export function makeRain(scene, n = 2600) { const p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set(a, i * 6); p.set(a, i * 6 + 3); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, v: { value: new THREE.Vector3() } }, vertexShader: 'attribute float e; uniform float t; uniform vec3 c,v; varying float a; void main(){ vec3 B=vec3(44.,20.,44.); vec3 q=position*B; q.y-=t*26.; q=mod(q-c,B)-B*.5+c; vec3 d=vec3(1.2,-26.,.6)-v; q-=e*d*.022; a=(1.-e)*.8+.1; vec4 m=viewMatrix*vec4(q,1.); a*=smoothstep(1.,4.,-m.z)*(1.-smoothstep(10.,26.,-m.z)); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(vec3(.62,.7,.85)*.34*a,1.); }' }), o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o); return o; }
