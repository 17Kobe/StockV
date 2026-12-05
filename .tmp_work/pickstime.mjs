// 量測：點「個股」到自選股出現要多久，並錄這段時間的 CPU profile
// node pickstime.mjs <port> [等待地圖穩定 ms] [次數]
import { spawn } from 'node:child_process';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = +process.argv[2] || 8000, SETTLE = +(process.argv[3] || 12000), RUNS = +(process.argv[4] || 2), dbg = 9700 + (PORT % 100);
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${process.env.TEMP}/stockv-picks-${PORT}`,
  '--window-size=1600,900', '--no-first-run', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json(); if (list.find((t) => t.type === 'page')) break; } catch {} await sleep(200); }
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Page.enable'); await send('Runtime.enable'); await send('Profiler.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
// 記 IndexedDB 開啟 / 交易時間
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__idb=[];const _o=indexedDB.open.bind(indexedDB);indexedDB.open=(...a)=>{const t=performance.now();const r=_o(...a);r.addEventListener('success',()=>{window.__idb.push([a[0]+' open',Math.round(t),Math.round(performance.now())]);const db=r.result;const _tx=db.transaction.bind(db);db.transaction=(...b)=>{const tx=_tx(...b);const t1=performance.now();tx.addEventListener('complete',()=>window.__idb.push([a[0]+' '+b[0],Math.round(t1),Math.round(performance.now())]));return tx};});return r};` });
const url = `http://localhost:${PORT}/`;
for (let r = 0; r < RUNS; r++) {
  await ev(`localStorage.setItem('layer', JSON.stringify('stocks'))`).catch(() => {});
  await send('Page.navigate', { url });
  await sleep(SETTLE);
  const prof = !!process.env.PROF;
  if (prof) await send('Profiler.start');
  const t0 = await ev(`(()=>{const b=document.querySelector('.rl[data-k=picks]');window.__t0=performance.now();b.click();return window.__t0})()`);
  let tShell = 0, tCards = 0, tStable = 0, last = -1, lastChange = 0;
  const st = Date.now();
  while (Date.now() - st < 15000) {
    const s = await ev(`(()=>{const p=document.querySelector('#picks');if(!p||p.hidden)return null;const e=p.querySelector('.pk-empty');const n=p.querySelectorAll('.pk-card,.pk-row,tr').length;return {t:performance.now()-window.__t0,empty:!!e&&/載入/.test(e.textContent),n}})()`);
    if (s) {
      if (!tShell) tShell = s.t;
      if (!tCards && !s.empty && s.n > 0) tCards = s.t;
      if (s.n !== last) { last = s.n; lastChange = s.t; }
    }
    await sleep(30);
  }
  let top = '';
  if (prof) {
    const { result } = await send('Profiler.stop');
    const nodes = result.profile.nodes, byId = new Map(nodes.map((n) => [n.id, n]));
    const dt = result.profile.timeDeltas, samples = result.profile.samples; const self = new Map();
    // 只算點擊後前 4 秒
    let acc = 0; const t0us = result.profile.startTime;
    for (let i = 0; i < samples.length; i++) { acc += dt[i] || 0; if (acc > 4e6) break; self.set(samples[i], (self.get(samples[i]) || 0) + (dt[i] || 0) / 1000); }
    const parent = new Map(); for (const n of nodes) for (const c of n.children || []) parent.set(c, n.id);
    const tot = {}, sf = {};
    const key = (n) => n.callFrame.functionName + '@' + n.callFrame.url.split('/').pop().split('?')[0] + ':' + n.callFrame.lineNumber;
    for (const [nid, ms] of self) { const n = byId.get(nid); sf[key(n)] = (sf[key(n)] || 0) + ms; const seen = new Set(); let p = nid; while (p != null) { const m = byId.get(p); const k = key(m); if (!seen.has(k)) { tot[k] = (tot[k] || 0) + ms; seen.add(k); } p = parent.get(p); } }
    top = '\n--- self\n' + Object.entries(sf).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => Math.round(v) + 'ms ' + k).join('\n') +
      '\n--- total\n' + Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => Math.round(v) + 'ms ' + k).join('\n');
  }
  const idb = (await ev('JSON.stringify(window.__idb.filter(x=>x[1]>=' + Math.floor(t0) + '-50).map(x=>[x[0],x[1]-' + Math.floor(t0) + ',x[2]-x[1]]))')) || '';
  console.log(`run${r + 1}: 圖層出現 ${Math.round(tShell)}ms | 自選股出現 ${Math.round(tCards)}ms | 最後一次變動 ${Math.round(lastChange)}ms（${last} 列）`);
  console.log('  IDB（相對點擊的開始時間、耗時）:', idb.slice(0, 600), top);
}
ws.close(); proc.kill(); process.exit(0);
