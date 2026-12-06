// 數合成圖層（composited layers）數量與總面積：全球市場 vs 個股。圖層太多 / 太大，每層都要 GPU 記憶體
// node layers.mjs <port>
import { spawn, execSync } from 'node:child_process';
const PORT = +process.argv[2] || 8123;
const dbg = 9300 + Math.floor(Math.random() * 600);
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${dbg}`,
  `--user-data-dir=${process.env.TEMP}/stockv-layers-${Date.now()}`, '--window-size=1600,900', '--no-first-run', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = `http://127.0.0.1:${dbg}`;
let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(base + '/json/list')).json(); if (list.find((t) => t.type === 'page')) break; } catch {} await sleep(200); }
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); let layers = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  if (d.method === 'LayerTree.layerTreeDidChange' && d.params.layers) layers = d.params.layers; };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await send('Page.navigate', { url: `http://localhost:${PORT}/` });
await sleep(18000);
await ev(`document.querySelector('.rl[data-k=stocks]').click()`);
await sleep(3000);
await send('LayerTree.enable');
const report = async (name) => {
  await sleep(2500);
  const draw = layers.filter((l) => l.drawsContent);
  const area = draw.reduce((s, l) => s + l.width * l.height, 0);
  // 每個圖層對應哪個 DOM 節點
  const by = {};
  for (const l of draw) {
    let k = '(無節點)';
    if (l.backendNodeId) {
      const r = await send('DOM.describeNode', { backendNodeId: l.backendNodeId });
      const n = r.result?.node;
      if (n) { const at = n.attributes || []; const g = (a) => { const i = at.indexOf(a); return i >= 0 ? at[i + 1] : ''; }; k = n.localName + (g('id') ? '#' + g('id') : '') + (g('class') ? '.' + g('class').split(' ')[0] : ''); }
    }
    by[k] = by[k] || [0, 0]; by[k][0]++; by[k][1] += l.width * l.height;
  }
  console.log(`\n== ${name}：畫內容的圖層 ${draw.length} 個，總面積 ${(area / 1e6).toFixed(1)} MPx（約 ${(area * 4 / 1048576).toFixed(0)} MB）`);
  console.log(Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 12).map(([k, [n, a]]) => `   ${n} 個 ${(a / 1e6).toFixed(2)}MPx  ${k}`).join('\n'));
};
await report('全球市場');
await ev(`document.querySelector('.rl[data-k=picks]').click()`);
await sleep(3000);
await report('個股');
await ev(`document.querySelector('.rl[data-k=stocks]').click()`);
await sleep(3000);
await report('切回全球市場');
ws.close();
try { execSync(`taskkill /PID ${proc.pid} /T /F`, { stdio: 'ignore' }); } catch {}
process.exit(0);
