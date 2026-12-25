// Whole races with pickups and hazards on, driven by the autopilot, plus the switches around them.
import {createRequire} from 'module'; import fs from 'fs'; const {chromium}=createRequire(import.meta.url)('playwright');
const b=await chromium.launch({channel:'chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1280,height:800}}); const NM=new URL('./node_modules/three/',import.meta.url).pathname;
await p.route('https://cdn.jsdelivr.net/npm/three@0.180.0/**',r=>r.fulfill({body:fs.readFileSync(NM+new URL(r.request().url()).pathname.split('three@0.180.0/')[1]),contentType:'text/javascript'}));
p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,600))); p.on('console',m=>m.type()=='error'&&console.log(m.text().slice(0,900)));
await p.goto('http://localhost:8123/index.html?test=1&q=low'); await p.waitForFunction(()=>document.title=='ready',null,{timeout:120000});
for(const t of [0,1,2]){ console.log(t,await p.evaluate(async t=>{save.track=t;save.mode='race';save.diff=t;await startRace();G.auto=true;G.skip=true;const c0=save.credits;let n=0,off=0,maxLoot=0;while(G.state!=='finish'&&n<9000){frame(1/30);n++;maxLoot=Math.max(maxLoot,G.loot)}const v=G.cars.map(c=>c.finished|0);await new Promise(r=>setTimeout(r,150));return JSON.stringify({state:G.state,sec:n/30|0,pos:document.getElementById('rTitle').textContent,maxLoot,lootLeft:G.loot,gain:save.credits-c0,prize:document.getElementById('prize').textContent,err:String(G.err||'')})},t));
 await p.evaluate(()=>{G.skip=false;frame(1/60)}); await p.screenshot({path:`/tmp/ir_${t}.png`,timeout:90000}); }
console.log('restart/leave',await p.evaluate(()=>{const o={};document.getElementById('again').click();G.skip=true;o.reset=items().list.every(q=>q.gone===0)&&G.loot===0;for(let i=0;i<1500;i++)frame(1/30);o.loot=G.loot;const c=save.credits;openMenu();o.kept=save.credits-c===o.loot;return JSON.stringify(o)}));
console.log('trial',await p.evaluate(async()=>{save.mode='trial';await startRace();const a=items();G.skip=true;for(let i=0;i<30;i++)frame(1/30);return JSON.stringify({items:a,hud:document.getElementById('loot').hidden})}));
console.log('off',await p.evaluate(async()=>{save.mode='race';save.set.items='off';await startRace();for(let i=0;i<30;i++)frame(1/30);return JSON.stringify({items:items(),err:String(G.err||'')})}));
await p.evaluate(()=>{openMenu();G.skip=false;document.querySelector('[data-tab=settings]').click();frame(.05)}); await p.screenshot({path:'/tmp/ir_set.png',timeout:90000}); await b.close();
