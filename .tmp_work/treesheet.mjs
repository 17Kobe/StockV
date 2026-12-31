// ?¨æ?ï¼šnode treesheet.mjs out.png  ?”â€???site/terrain.js ?„æ¨¹ç²¾é??«æ?ä¸€å¼µé?è¦½å?ï¼ˆå¤§??+ ?°å?æ¯”ä??„æ¨¹?—ï?
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = process.argv[2] || 'treesheet.png';
const W = 1400, H = 1000;
const dbg = 9960 + Math.floor(Math.random() * 30);
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${process.env.TEMP}/stockv-tree-${dbg}`, `--window-size=${W},${H}`, '--no-first-run'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json(); if (list.find((t) => t.type === 'page')) break; } catch {} await sleep(200); }
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') console.log('EXC', JSON.stringify(d.params.exceptionDetails).slice(0, 600)); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'about:blank' }); await sleep(600);
let src = fs.readFileSync('../site/terrain.js', 'utf8').replace('window.Terrain = { init, draw, prefetch, reset };', 'window.Terrain = { init, draw, prefetch, reset, buildSprites, SPR };');
const r0 = await send('Runtime.evaluate', { expression: src + '\n;1' });
if (r0.result.exceptionDetails) console.log('ERR', JSON.stringify(r0.result.exceptionDetails).slice(0, 800));
const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(()=>{
const T=window.Terrain; T.buildSprites(); const S=T.SPR;
document.body.style.cssText='margin:0;background:#888';
const c=document.createElement('canvas');c.width=${W};c.height=${H};document.body.append(c);const G=c.getContext('2d');
G.imageSmoothingQuality='high';
// ?Œæ™¯ï¼šä??Šè??°ã€ä??Šé›ª??
G.fillStyle='rgb(92,158,64)';G.fillRect(0,0,${W},${H / 2});
G.fillStyle='rgb(226,234,242)';G.fillRect(0,${H / 2},${W},${H / 2});
const rows=[['pine','fir','tree','maple','treeO','birch','bare'],['pineSnow','firSnow','bareSnow']];
// å¤§å?ï¼šæ?æ¬?
let x=10,Y=5;
for(const n of rows[0]){const [vars,an]=S[n];for(const v of vars){const im=v[1];const w=im.width*0.6,h=im.height*0.6;if(x+w>1390){x=10;Y+=120;}G.drawImage(im,x,Y,w,h);x+=w+2;}}
x=10;Y=505;
for(const n of rows[1]){const [vars,an]=S[n];for(const v of vars){const im=v[1];const w=im.width*0.6,h=im.height*0.6;if(x+w>1390){x=10;Y+=120;}G.drawImage(im,x,Y,w,h);x+=w+2;}}
// ?°å?æ¯”ä??„æ¨¹?—ï?ä¸‰ç¨®?¾å¤§?ç?
const forest=(types,X0,Y0,Wd,Hd,tk,seed)=>{let s=seed;const R=()=>{s=(s*16807)%2147483647;return s/2147483647};const L=[];
 const TC=12*Math.pow(tk,0.86);for(let yy=0;yy<Hd;yy+=TC)for(let xx=0;xx<Wd;xx+=TC){if(R()>0.62)continue;const t=types[(R()*types.length)|0];L.push([X0+xx+R()*TC,Y0+yy+R()*TC,t,R(),(R()*6)|0]);}
 L.sort((a,b)=>a[1]-b[1]);
 const TW={pine:9,pineSnow:9,fir:8,firSnow:8,birch:9};
 for(const [u,v,t,q,vi] of L){const [vars,an]=S[t];const pair=vars[vi%vars.length];const size=(TW[t]||10.5)*tk*(0.85+q*0.3);const im=size>pair[0].width*0.5?pair[1]:pair[0];const w=size,h=size*im.height/im.width;G.drawImage(im,u-w/2,v-h*an,w,h);}
};
forest(['pine','fir'],10,240,300,230,1,7);
forest(['pine','fir','tree','tree'],330,240,300,230,1,9);
forest(['pine','fir'],650,200,300,280,2.2,11);
forest(['tree','birch','pine'],980,200,410,280,2.2,13);
forest(['pineSnow','firSnow'],10,740,300,250,1,7);
forest(['pineSnow','firSnow','bareSnow'],330,740,300,250,1,9);
forest(['pineSnow','firSnow'],650,720,340,270,2.2,11);
forest(['pineSnow','firSnow'],1010,700,380,290,3.5,15);
return 1})()` });
if (r.result.exceptionDetails) console.log('ERR2', JSON.stringify(r.result.exceptionDetails).slice(0, 800));
await sleep(300);
const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log(out);
ws.close(); proc.kill(); process.exit(0);
