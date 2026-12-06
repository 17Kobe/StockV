// 錄一段追蹤記錄，統計主執行緒（CrRendererMain）與其他執行緒各類事件花的時間
// node tracesum.mjs <port> [等待穩定 ms] [錄多久 ms] [query]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = +process.argv[2] || 8000, SETTLE = +(process.argv[3] || 12000), DUR = +(process.argv[4] || 4000), QS = process.argv[5] || '';
const dbg = 9800 + (PORT % 100);
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${process.env.TEMP}/stockv-trace-${PORT}`,
  '--window-size=1600,900', '--no-first-run', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.CFLAGS ? process.env.CFLAGS.split(' ') : [])], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json(); if (list.find((t) => t.type === 'page')) break; } catch {} await sleep(200); }
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const events = []; let done; const fin = new Promise((r) => (done = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  if (d.method === 'Tracing.dataCollected') events.push(...d.params.value); if (d.method === 'Tracing.tracingComplete') done(); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result?.result?.value;
await send('Page.enable'); await send('Runtime.enable');
if (!process.env.NOFOCUS) await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await send('Page.navigate', { url: `http://localhost:${PORT}/${QS}` });
await sleep(SETTLE);
if (process.env.EVAL) await ev(process.env.EVAL);
await send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordContinuously',
  includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'cc', 'gpu', 'viz', 'toplevel', 'v8.execute'] } });
if (process.env.DURING) ev(process.env.DURING);
await sleep(DUR);
await send('Tracing.end');
await fin;
if (process.env.SAVE) fs.writeFileSync(process.env.SAVE, JSON.stringify(events));
const tn = {}, pn = {};
for (const e of events) if (e.ph === 'M') { if (e.name === 'thread_name') tn[e.pid + ':' + e.tid] = e.args.name; if (e.name === 'process_name') pn[e.pid] = e.args.name; }
// 每條執行緒：計算各事件「自身時間」（扣掉同執行緒內被包住的子事件）
const byThread = {};
for (const e of events) { if (e.ph !== 'X' || !e.dur) continue; const k = e.pid + ':' + e.tid; (byThread[k] = byThread[k] || []).push(e); }
const out = [];
for (const [k, arr] of Object.entries(byThread)) {
  arr.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  const self = {}, stack = []; let busy = 0;
  for (const e of arr) {
    while (stack.length && stack[stack.length - 1].ts + stack[stack.length - 1].dur <= e.ts) stack.pop();
    if (stack.length) { const p = stack[stack.length - 1]; self[p.name] = (self[p.name] || 0) - Math.min(e.dur, p.ts + p.dur - e.ts); } else busy += e.dur;
    self[e.name] = (self[e.name] || 0) + e.dur; stack.push(e);
  }
  const name = (pn[k.split(':')[0]] || '?') + ' / ' + (tn[k] || k);
  out.push([busy, name, Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 10)]);
}
out.sort((a, b) => b[0] - a[0]);
for (const [busy, name, top] of out.slice(0, 9)) {
  console.log(`\n[${name}] 忙 ${(busy / 1000).toFixed(0)}ms / ${DUR}ms`);
  console.log('   ' + top.filter(([, v]) => v > 5000).map(([n, v]) => `${n}=${(v / 1000).toFixed(0)}`).join(', '));
}
// GPU 主執行緒上最長的幾個工作（驅動逾時大約是單一工作超過 2 秒）
const gk = Object.keys(tn).find((k) => tn[k] === 'CrGpuMain');
if (gk) { const top = (byThread[gk] || []).filter((e) => e.dur > 0).sort((a, b) => b.dur - a.dur).slice(0, 6); console.log('\nGPU 最長工作:', top.map((e) => `${e.name}=${(e.dur / 1000).toFixed(0)}ms`).join(', ')); }
ws.close(); proc.kill(); process.exit(0);
