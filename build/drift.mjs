import {TRACKS,buildTrack} from '../js/track.js'; import * as P from '../js/physics.js';
// a very wide, flat test pad so walls do not interfere
const T=buildTrack({...TRACKS[2],width:400}); for(const id of [0,2]){const c=P.makeCar(P.makeSpec(P.CARS[id]),true);P.placeCar(c,T,200,0);c.vx=Math.sin(c.h)*42;c.vz=Math.cos(c.h)*42;const o=[];
for(let i=0;i<120*4;i++){const t=i/120;c.inp={steer:t<1.6?1:t<2.4?-.5:0,throttle:1,brake:0,hand:t>.1&&t<.5,nitro:false};P.stepCar(c,T,1/120);if(i%40==0)o.push(`${t.toFixed(1)}:v${c.v.toFixed(0)} slip${(c.slip*57).toFixed(0)} ${c.drift?'D':'-'}`)}console.log(o.join(' | '),'nitro',c.nitro.toFixed(2))}
// 0-100 and 0-200 km/h, stopping distance
for(const s of P.CARS){const c=P.makeCar(P.makeSpec(s),true);P.placeCar(c,T,200,0);let a,b,t=0;for(;t<40&&!b;t+=1/120){c.inp={steer:0,throttle:1,brake:0};P.stepCar(c,T,1/120);if(!a&&c.v>27.8)a=t;if(c.v>55.6)b=t}let x=c.x,z=c.z;for(;c.v>1&&t<60;t+=1/120){c.inp={steer:0,throttle:0,brake:1};P.stepCar(c,T,1/120)}console.log(s.name,'0-100',a?.toFixed(1),'0-200',b?.toFixed(1),'brake 200-0 m',Math.hypot(c.x-x,c.z-z).toFixed(0))}
