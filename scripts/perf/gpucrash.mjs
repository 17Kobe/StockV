// 重現「GPU 行程重啟後地圖變白」：載入頁面 → 開 chrome://gpucrash 讓 GPU 行程當掉 → 看地圖畫面
// node gpucrash.mjs <port> [query] [輸出檔名前綴]
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
const PORT = +process.argv[2] || 8123, QS = process.argv[3] || '', OUT = process.argv[4] || 'gpu';
const dbg = 9300 + Math.floor(Math.random() * 600);
const dir = `${process.env.TEMP}/stockv-gpu-${Date.now()}`;
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${dir}`,
  '--window-size=1400,800', '--no-first-run', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = `http://127.0.0.1:${dbg}`;
let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(base + '/json/list')).json(); if (list.find((t) => t.type === 'page')) break; } catch {} await sleep(200); }
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const logs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 200));
  if (d.method === 'Log.entryAdded') logs.push('log: ' + d.params.entry.text.slice(0, 200));
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = (e) => Promise.race([send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }).then((r) => r.result?.result?.value), sleep(8000).then(() => '__TIMEOUT__')]);
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
// 記錄每張 canvas 的 contextlost / contextrestored
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cl={lost:0,restored:0,glLost:0,glRestored:0};
  const og=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(t,o){const c=og.call(this,t,o);if(c&&!this.__w){this.__w=1;
    this.addEventListener('contextlost',()=>window.__cl.lost++);this.addEventListener('contextrestored',()=>window.__cl.restored++);
    this.addEventListener('webglcontextlost',()=>window.__cl.glLost++);this.addEventListener('webglcontextrestored',()=>window.__cl.glRestored++);}return c};` });
await send('Page.navigate', { url: process.env.URL || `http://localhost:${PORT}/${QS}` });
await sleep(+(process.env.WAIT || 25000));
const probe = `(()=>({cl:JSON.stringify(window.__cl),log:(JSON.parse(localStorage['stockv-dbg-log']||'[]').filter(l=>/GPU|sea:/.test(l)).slice(-4).join(' / '))}))()`;
const shot = async (name) => { const r = await Promise.race([send('Page.captureScreenshot', { format: 'jpeg', quality: 55 }), sleep(8000).then(() => null)]); if (r && r.result) fs.writeFileSync(name, Buffer.from(r.result.data, 'base64')); else console.log('screenshot timeout', name); };
if (process.env.PRE) { console.log('pre', await ev(process.env.PRE)); await sleep(2000); }
console.log('before', JSON.stringify(await ev(probe)));
await shot(OUT + '-before.jpg');
// 讓 GPU 行程當掉
{
  const v = await (await fetch(base + '/json/version')).json();
  const bw = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((r) => (bw.onopen = r));
  const done = new Promise((r) => (bw.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) r(d); }));
  bw.send(JSON.stringify({ id: 1, method: 'Browser.crashGpuProcess' }));
  console.log('crashGpuProcess', JSON.stringify(await Promise.race([done, sleep(3000).then(() => 'timeout')])).slice(0, 200));
  bw.close();
}
for (const s of [1, 4, 10]) {
  await sleep(s === 1 ? 1000 : s === 4 ? 3000 : 6000);
  console.log(`after ${s}s`, JSON.stringify(await ev(probe)));
}
await shot(OUT + '-after.jpg');
// 拖一下地圖，看地形會不會重畫回來
if (process.env.DRAG) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 400, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 10; i++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700 + i * 10, y: 400, button: 'left' });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 800, y: 400, button: 'left', clickCount: 1 });
  await sleep(3000);
  console.log('after drag', JSON.stringify(await ev(probe)));
  await shot(OUT + '-drag.jpg');
}
console.log(logs.filter((l) => /lost|restor|GPU|WebGL|EXC|error/i.test(l)).slice(0, 15).join('\n'));
ws.close();
if (!process.env.KEEP) { try { execSync(`taskkill /PID ${proc.pid} /T /F`, { stdio: "ignore" }); } catch {} }
process.exit(0);
