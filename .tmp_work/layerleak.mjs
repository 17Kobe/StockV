// 量測：在「個股」與「全球市場」之間來回切換 N 次，看 DOM 節點、事件監聽、JS heap、canvas 數量有沒有一直漲（記憶體殘留）
// node layerleak.mjs <port> [次數]
import { spawn, execSync } from 'node:child_process';
const PORT = +process.argv[2] || 8123, N = +(process.argv[3] || 20);
const dbg = 9300 + Math.floor(Math.random() * 600);
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${dbg}`,
  `--user-data-dir=${process.env.TEMP}/stockv-leak-${Date.now()}`, '--window-size=1600,900', '--no-first-run', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = `http://127.0.0.1:${dbg}`;
let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(base + '/json/list')).json(); if (list.find((t) => t.type === 'page')) break; } catch {} await sleep(200); }
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Page.enable'); await send('Runtime.enable'); await send('Performance.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
// 記 canvas 建立數、blob URL 建立 / 釋放數
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__lk={cv:0,blob:0,revoke:0,io:0,ro:0,mo:0};
  const oc=document.createElement.bind(document);document.createElement=(t,...a)=>{if(String(t).toLowerCase()==='canvas')window.__lk.cv++;return oc(t,...a)};
  const cu=URL.createObjectURL;URL.createObjectURL=(o)=>{window.__lk.blob++;return cu(o)};const ru=URL.revokeObjectURL;URL.revokeObjectURL=(u)=>{window.__lk.revoke++;return ru(u)};
  for(const k of ['IntersectionObserver','ResizeObserver','MutationObserver']){const O=window[k];if(!O)continue;window[k]=class extends O{constructor(...a){super(...a);window.__lk[k==='IntersectionObserver'?'io':k==='ResizeObserver'?'ro':'mo']++}}}` });
await ev(`localStorage.setItem('layer', JSON.stringify('stocks'))`).catch(() => {});
await send('Page.navigate', { url: `http://localhost:${PORT}/` });
await sleep(20000);
const metrics = async () => {
  await send('HeapProfiler.collectGarbage').catch(() => {});
  const m = Object.fromEntries(((await send('Performance.getMetrics')).result?.metrics || []).map((x) => [x.name, x.value]));
  const pg = await ev(`(()=>({canvasInDom:document.querySelectorAll('canvas').length,lk:JSON.stringify(window.__lk),picksNodes:(document.querySelector('#picks')||{querySelectorAll:()=>[]}).querySelectorAll('*').length,svgInPicks:(document.querySelector('#picks')||{querySelectorAll:()=>[]}).querySelectorAll('svg').length}))()`);
  return `nodes=${m.Nodes} listeners=${m.JSEventListeners} heap=${(m.JSHeapUsedSize / 1048576).toFixed(1)}MB layout=${m.LayoutObjects} docs=${m.Documents} | ${JSON.stringify(pg)}`;
};
await send('HeapProfiler.enable');
console.log('start      ', await metrics());
const click = (k) => ev(`document.querySelector('.rl[data-k=${k}]').click()`);
for (let i = 1; i <= N; i++) {
  await click('picks'); await sleep(2500);
  await click('stocks'); await sleep(2500);
  if (i === 1 || i % 5 === 0) console.log(`round ${String(i).padStart(3)}`, await metrics());
}
ws.close();
try { execSync(`taskkill /PID ${proc.pid} /T /F`, { stdio: 'ignore' }); } catch {}
process.exit(0);
