// 用 Playwright 開 ?lang=<code>#picks，列出畫面上還是繁體的文字與 I18n.missingKeys()
const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright-core');
const lang = process.argv[2] || 'zh-CN';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1900, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto(`http://localhost:8765/index.html?lang=${lang}#picks`);
  await p.waitForTimeout(12000);
  await p.screenshot({ path: `scan_${lang}.png` });
  const r = await p.evaluate(() => {
    const out = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const s = w.currentNode.nodeValue.trim(); if (/[\u4e00-\u9fff]/.test(s)) out.add(s); }
    document.querySelectorAll('[title],[aria-label],[placeholder]').forEach(e => ['title','aria-label','placeholder'].forEach(a => { const s = e.getAttribute(a); if (s && /[\u4e00-\u9fff]/.test(s)) out.add('@' + s); }));
    return { text: [...out], missing: I18n.missingKeys() };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
