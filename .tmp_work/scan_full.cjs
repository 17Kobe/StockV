// 多語系驗證：逐一點開分頁 / 對話框，收集 pageerror、畫面上還是繁體的文字（簡體用 OpenCC 對照由外部腳本做）
const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright-core');
const fs = require('fs');
const lang = process.argv[2] || 'en';
const out = { lang, errors: [], text: {} };
const han = /[\u4e00-\u9fff]/;
(async () => {
    const b = await chromium.launch();
    const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
    p.on('pageerror', (e) => out.errors.push(String(e.message).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::|CORS/.test(m.text())) out.errors.push('console: ' + m.text().slice(0, 200)); });
    await p.goto(`http://localhost:8765/index.html?lang=${lang}#picks`);
    await p.waitForTimeout(9000);
    const grab = async (tag) => {
        out.text[tag] = await p.evaluate(() => {
            const s = new Set();
            const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (w.nextNode()) { const v = w.currentNode.nodeValue.trim(); if (/[\u4e00-\u9fff]/.test(v) && !w.currentNode.parentElement.closest('script,style')) s.add(v); }
            document.querySelectorAll('[title],[aria-label],[placeholder]').forEach((e) => ['title', 'aria-label', 'placeholder'].forEach((a) => { const v = e.getAttribute(a); if (v && /[\u4e00-\u9fff]/.test(v)) s.add('@' + v); }));
            return [...s];
        });
    };
    const shot = async (n) => p.screenshot({ path: `shots/${lang}_${n}.png` });
    fs.mkdirSync('shots', { recursive: true });
    await grab('home'); await shot('home');
    const closeAll = async () => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } };
    const tryClick = async (sel, tag, wait = 1500) => {
        try { const el = p.locator(sel).first(); if (!(await el.count())) { out.errors.push('NOSEL ' + sel); return; } await el.click({ timeout: 3000 }); await p.waitForTimeout(wait); await grab(tag); await shot(tag.replace(/\W/g, '')); } catch (e) { out.errors.push('CLICKFAIL ' + sel + ' ' + e.message.slice(0, 80)); }
    };
    await tryClick('[data-view="list"]', 'listview');
    await tryClick('[data-tab="diff"]', 'tab_diff');
    await tryClick('[data-tab="div"]', 'tab_div');
    await tryClick('[data-tab="stock"]', 'tab_stock');
    await tryClick('[data-view="card"]', 'cardview');
    // 卡片動作
    for (const act of ['trade', 'policy', 'holding', 'signal', 'result', 'more']) {
        await tryClick(`.pk-cardbar [data-act="${act}"]`, 'act_' + act); await closeAll();
    }
    // 詳情頁
    await tryClick('.pk-card .pk-name', 'detail', 3000);
    for (const a of ['signal']) { await tryClick(`.pd-sig`, 'detail_signal'); await closeAll(); }
    // 詳情頁分頁
    const tabs = await p.locator('[class*="pd-tab"], .pd-tabs button').count().catch(() => 0);
    for (let i = 0; i < Math.min(tabs, 10); i++) { try { await p.locator('.pd-tabs button').nth(i).click({ timeout: 2000 }); await p.waitForTimeout(1500); await grab('detail_tab' + i); } catch (e) {} }
    await shot('detail_last');
    await closeAll();
    await tryClick('.pk-fab', 'add', 2500);
    fs.writeFileSync(`scan_${lang}.json`, JSON.stringify(out, null, 1));
    await b.close();
    console.log(lang, 'errors', out.errors.length, JSON.stringify(out.errors.slice(0, 8)));
})();
