import {TRACKS,buildTrack} from '../js/track.js'; import * as P from '../js/physics.js';
for(const d of TRACKS){const T=buildTrack(d);let mr=1e9,mi=0,gap=1e9,gi,gr=0;
 for(let i=0;i<T.n;i++){const r=1/Math.abs(T.curv[i]);if(r<mr){mr=r;mi=i}gr=Math.max(gr,Math.abs(T.slope[i]));
  for(let j=i+40;j<T.n;j++){if(T.n-j+i<40)continue;const g=Math.hypot(T.px[i]-T.px[j],T.pz[i]-T.pz[j]);if(g<gap){gap=g;gi=[T.px[i]|0,T.pz[i]|0]}}}
 console.log(d.id,'len',T.len|0,'minR',mr.toFixed(0),'at',T.px[mi]|0,T.pz[mi]|0,'gap',gap.toFixed(0),gi,'grade',gr.toFixed(3),'v',Math.min(...T.vmax).toFixed(0),(T.vmax.reduce((a,b)=>a+Math.min(b,85),0)/T.n).toFixed(0));
 const cars=P.CARS.concat(P.CARS[0],P.CARS[1]).map((c,i)=>{const k=P.makeCar(P.makeSpec(c));P.placeCar(k,T,100-i*9,i%2?3:-3);k.prog=0-i*9;return k});let hits=0,ch=0,st=0,t=0;const lap=cars.map(()=>[]),dmax=[0];
 for(;t<200;t+=1/120){for(const c of cars){P.drive(c,T,cars,1/120,1);P.stepCar(c,T,1/120);if(c.hitWall>2)hits++;if(c.hitCar>2)ch++;if(c.stuck>2){st++;P.resetCar(c,T)};const L=Math.floor(c.prog/T.len);if(L>=1&&lap[cars.indexOf(c)].length<L)lap[cars.indexOf(c)].push(+t.toFixed(1));if(isNaN(c.x))throw 'nan'}P.collide(cars)}
 console.log('  laps',JSON.stringify(lap),'wall',hits,'carhit',ch,'stuck',st)}
