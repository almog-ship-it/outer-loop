import * as THREE from 'three';
export const THEMES = {
  dusk: { shaft: .55, sun: [0.42, 0.13, 0.9], sunCol: 0xffa566, sunI: 4.2, hemi: [0xa79ac4, 0x6a5048, 1.05], fog: 0xd79a86, fogD: .0006, top: 0x3a5c9a, mid: 0xd99a9c, hor: 0xffc48a, cloud: .44, cloudLit: 0xffb596, cloudDark: 0x7d6a92, stars: .25, exposure: .98, lamps: 1, head: .7, bloom: .3, wet: 1, road: 74, rain: 0, env: .75 },
  morning: { shaft: .4, sun: [-0.62, 0.5, -0.5], sunCol: 0xffe2b4, sunI: 4.6, hemi: [0xb6d2f2, 0x6d6a48, 1.0], fog: 0xbfd2dd, fogD: .00062, top: 0x3d84c9, mid: 0x93c1e2, hor: 0xdbe9ee, cloud: .5, cloudLit: 0xffffff, cloudDark: 0x9fb2c6, stars: 0, exposure: .82, lamps: 0, head: .15, bloom: .22, wet: 0, road: 84, rain: 0, env: .7 },
  night: { shaft: 0, sun: [0.3, 0.7, 0.35], sunCol: 0x7f97d6, sunI: .55, hemi: [0x39416e, 0x1b1418, 1.0], fog: 0x241d30, fogD: .0026, top: 0x0a0d1c, mid: 0x1b1a34, hor: 0x5a3448, cloud: .7, cloudLit: 0x3b2a3e, cloudDark: 0x0a0b14, stars: 0, exposure: 1.12, lamps: 1, head: 1, bloom: .3, wet: 2, road: 52, rain: 1, env: .8 },
};
export function skyMaterial(t) {
  const c = h => new THREE.Color(h);
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: c(t.top) }, mid: { value: c(t.mid) }, hor: { value: c(t.hor) }, sunC: { value: c(t.sunCol) }, sunD: { value: new THREE.Vector3(...t.sun).normalize() }, cl: { value: c(t.cloudLit) }, cd: { value: c(t.cloudDark) }, cloud: { value: t.cloud }, stars: { value: t.stars }, night: { shaft: 0, value: t === THEMES.night ? 1 : 0 }, time: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,mid,hor,sunC,sunD,cl,cd; uniform float cloud,stars,night,time;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=n2(p)*a; p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(hor,mid,smoothstep(0.,.2,y)); c=mix(c,top,smoothstep(.1,.62,y));
        float sd=max(dot(v,sunD),0.); if(night<.5){ c+=sunC*(pow(sd,6.)*.22+pow(sd,48.)*.5+pow(sd,420.)*1.6); c+=sunC*smoothstep(.99955,.9998,sd)*28.; }
        vec2 uv=v.xz/(y+.09)*1.25; float n=fb(uv+time*.004), m=fb(uv*2.3+7.); float a=smoothstep(1.-cloud-.12,1.-cloud+.32,n*.75+m*.33)*smoothstep(.005,.14,v.y);
        float lit=clamp(fb(uv+sunD.xz*.16)-n+.5,0.,1.); vec3 cc=mix(cl,cd,smoothstep(.25,.75,lit)); cc+=sunC*pow(sd,10.)*.7*(1.-a*.6)*(1.-night);
        c=mix(c,cc,a*.88);
        if(stars>0.){ vec2 q=v.xz/(1.+v.y)*160.; float s=h2(floor(q)); vec2 f=fract(q)-.5; c+=step(.985,s)*(1.-smoothstep(0.,.16,length(f)))*stars*(1.-a)*smoothstep(.25,.7,v.y); }
        if(v.y<0.) c=mix(c,hor*.55,smoothstep(0.,.25,-v.y));
        gl_FragColor=vec4(c,1.); }` });
}
export function makeSky(t) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), skyMaterial(t)); m.frustumCulled = false; m.renderOrder = -10; m.onBeforeRender = (r, s, cam) => {}; return m; }

// Environment for reflections: the sky plus a dark ground and, at night, blocks of city light.
export function makeEnv(renderer, t) {
  const s = new THREE.Scene(), sky = makeSky(t); sky.scale.setScalar(50); sky.material = sky.material.clone(); s.add(sky);
  const g = new THREE.Mesh(new THREE.CircleGeometry(48, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(t.fog).multiplyScalar(t.rain ? .25 : .3) })); g.rotation.x = -Math.PI / 2; g.position.y = -1.2; s.add(g);
  if (t.rain || t.lamps) { const cols = t.rain ? [0xff7a4a, 0xffd9a0, 0x58d8c8, 0xffb060, 0x9fc0ff] : [0xffd2a0]; for (let i = 0; i < (t.rain ? 34 : 10); i++) { const a = i * 2.4, h = 3 + (i * 7 % 11), b = new THREE.Mesh(new THREE.BoxGeometry(1.4 + i % 3, h, .2), new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % cols.length]).multiplyScalar(t.rain ? 1.5 : .6) })); b.position.set(Math.cos(a) * 26, h / 2 - 1, Math.sin(a) * 26); b.lookAt(0, h / 2, 0); s.add(b); } }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, .012, .1, 100); p.dispose(); return rt;
}
