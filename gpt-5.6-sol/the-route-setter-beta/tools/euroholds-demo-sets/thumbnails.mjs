// Miniature con lo stesso generatore usato dall'app al caricamento di una presa.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const [,, fe, sets, only] = process.argv; const { chromium } = createRequire(path.join(fe,'package.json'))('playwright');
const jobs=[]; for (const s of fs.readdirSync(sets)) { if (only && !only.split(',').includes(s)) continue; const h=path.join(sets,s,'holds'); if(!fs.existsSync(h)) continue; for (const d of fs.readdirSync(h)) for (const f of fs.readdirSync(path.join(h,d))) if (f.endsWith('.glb')) jobs.push(path.join(h,d,f)); }
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}); const p=await b.newPage(); p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://127.0.0.1:5173/'); 
await p.evaluate(async()=>{const m=await import('/src/holds/holdThumbnail.ts'); window.m=m; const C=Object.values(m).find(v=>typeof v==='function'&&v.prototype?.dispose); window.g=new C(); window.k=Object.getOwnPropertyNames(C.prototype).filter(x=>!['constructor','dispose','ensureRenderer'].includes(x));});
console.log(await p.evaluate(()=>window.k));
for (const j of jobs) { const u=await p.evaluate(async(s)=>{const a=Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer; const o=await m.parseHoldGlb(a); const bl=await g.renderModel(o); const r=new FileReader(); return await new Promise(ok=>{r.onload=()=>ok(r.result);r.readAsDataURL(bl)})},fs.readFileSync(j).toString('base64')); fs.writeFileSync(path.join(path.dirname(j),'PREV_'+path.basename(j,'.glb')+'.png'),Buffer.from(u.split(',')[1],'base64')); }
console.log(jobs.length,'miniature'); await b.close();
