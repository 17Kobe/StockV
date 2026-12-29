import { createRequire } from 'node:module';
const { chromium } = createRequire('D:/Code/Other/iKDx/package.json')('playwright');
const b = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch());
for (const theme of ['dark', 'light']) {
  const c = await b.newContext({ viewport: { width: 900, height: 900 } });
  await c.addInitScript((t) => {
    const e = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
    localStorage.setItem('stockv.auth.token', `${e({alg:'none'})}.${e({exp: Math.floor(Date.now()/1000)+86400})}.s`);
    localStorage.setItem('stockv.auth.user', JSON.stringify({ id: 'u', email: 'k@x.com', name: 'Kobe', tier: 'paid' }));
    localStorage.setItem('stockv.auth.syncedAt', String(Date.now()));
    localStorage.setItem('stockv.sync.enabled', 'true');
    window.STOCKV_AUTH_API = 'http://127.0.0.1:1';
  }, theme);
  await c.route(/^https?:\/\/(?!127\.0\.0\.1|cdn\.jsdelivr\.net)/, (r) => r.abort());
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:8765/index.html');
  await p.waitForSelector('#btnSet');
  if (theme === 'light') await p.evaluate(() => localStorage.setItem('stockv.theme', JSON.stringify('light')));
  await p.click('#btnSet');
  await p.waitForSelector('#sheet .sync-box .sw');
  if (theme === 'light') { await p.evaluate(() => document.documentElement.dataset.theme = 'light'); }
  await p.waitForTimeout(500);
  await (await p.$('#sheet .sync-box')).screenshot({ path: `sw-${theme}-on.png` });
  await p.evaluate(() => document.querySelector('#sheet .sw').classList.remove('on'));
  await (await p.$('#sheet .sync-box')).screenshot({ path: `sw-${theme}-off.png` });
  await c.close();
}
await b.close();
