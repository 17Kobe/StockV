// 簡易 CDP 執行器：node cdp.mjs <js 檔> [截圖.png]
// js 檔內容是一段 async 函式本體，在頁面中執行，回傳值會印出
import fs from 'node:fs';
const [file, shot] = process.argv.slice(2);
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((p) => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
const logs = [];
ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') logs.push('EXC ' + JSON.stringify(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) logs.push(msg.params.type + ' ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable');
if (process.env.PHONE) await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
if (file && file.startsWith('NAV:')) { await send('Page.enable'); console.log(JSON.stringify(await send('Page.navigate', { url: file.slice(4) }))); }
else if (file) {
    const body = fs.readFileSync(file, 'utf8');
    const res = await send('Runtime.evaluate', { expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true, timeout: 180000 });
    if (res.result?.exceptionDetails) console.log('ERROR', res.result.exceptionDetails.exception?.description || res.result.exceptionDetails.text);
    else console.log(JSON.stringify(res.result?.result?.value, null, 1));
}
if (shot) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(shot, Buffer.from(r.result.data, 'base64'));
}
if (logs.length) console.log('--- console ---\n' + logs.slice(0, 30).join('\n'));
ws.close();
