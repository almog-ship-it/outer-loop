// Rules check: layout is fair on every track, rivals cope with hazards, oil never leaves a car stranded.
import {TRACKS,buildTrack} from '../js/track.js'; import * as P from '../js/physics.js'; import * as I from '../js/items.js';
for(const [ti,d] of TRACKS.entries()){const T=buildTrack(d),it=I.layItems(T,ti+1),n={};it.list.forEach(o=>n[o.kind]=(n[o.kind]||0)+1);
 const gap=Math.min(...it.blocks.map(b=>Math.max(b.lo+T.half,T.half-b.hi)));console.log(d.id,JSON.stringify(n),'blocks',it.blocks.length,'narrowest clear side',gap.toFixed(1),'m');
 for(const care of [0,.75,.95]){I.resetItems(it);const ev={},cars=P.CARS.concat(P.CARS[0],P.CARS[1]).map((c,i)=>{const k=P.makeCar(P.makeSpec(c),i==5);P.placeCar(k,T,T.len-9-i*8,i%2?3:-3);k.prog=-9-i*8;return k});let st=0,wall=0,loot=0;const lap=cars.map(()=>[]);let slipMax=0,oilWall=0;
  for(let t=0;t<200;t+=1/120){for(const c of cars){P.drive(c,T,cars,1/120,1,it,care);const o=c.slick;P.stepCar(c,T,1/120);if(c.slick>0)slipMax=Math.max(slipMax,Math.abs(c.slip));if(c.hitWall>3){wall++;if(o>0)oilWall++}if(c.stuck>2){st++;P.resetCar(c,T)}const L=Math.floor(c.prog/T.len);if(L>=1&&lap[cars.indexOf(c)].length<L)lap[cars.indexOf(c)].push(+t.toFixed(1));if(isNaN(c.x))throw 'nan'}P.collide(cars);
   I.stepItems(it,cars,t,(k,c,o,b)=>{ev[k]=(ev[k]||0)+1;if(k=='token')loot+=I.TOKEN+b;if(k=='jackpot')loot+=I.JACKPOT})}
  console.log('  care',care,'laps',JSON.stringify(lap.map(l=>l[1])),'stuck',st,'wall',wall,'wall on oil',oilWall,'max slip',(slipMax*57.3).toFixed(0),'loot',loot,JSON.stringify(ev))}}
