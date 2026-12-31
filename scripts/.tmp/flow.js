const store = await import('/picks/store.js'); await store.init();
document.querySelectorAll('.ikx-ov .ikx-x, .ikx-close').forEach(b => b.click());
const P = await import('/picks/views/policy.js');
P.open('2330');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await sleep(300);
const root = [...document.querySelectorAll('.ikx-pol')].pop();
const out = {};
out.initialMode = root.className;
root.querySelector('[data-tab="simple"]').click();
await sleep(12000);
// 天地單：最佳化
const card = root.querySelector('[data-card="oco"]');
card.querySelector('[data-act="tpl-opt"]').click();
for (let i = 0; i < 60 && root.querySelector('[data-card="oco"] [data-act="tpl-opt"]').disabled; i++) await sleep(1000);
await sleep(6000);
const c2 = root.querySelector('[data-card="oco"]');
out.optNote = c2.querySelector('[data-ref=note]').textContent;
out.params = [...c2.querySelectorAll('.tpl-input')].map(i => i.value);
out.ocoStats = c2.querySelector('[data-ref=stats]').innerText.replace(/\s+/g, ' ');
// 移動停利：在進階中編輯
root.querySelector('[data-card="trailing"] [data-act="tpl-adv"]').click();
await sleep(5000);
out.afterAdv = root.className;
out.advSell = [...root.querySelectorAll('[data-ref="sell"] .policy-row')].map(r => r.innerText.replace(/\s+/g, ' '));
out.current = root.querySelector('[data-ref="cur"]').innerText.replace(/\s+/g, ' ').slice(0, 300);
// 自訂分頁
root.querySelector('[data-tab="custom"]').click();
await sleep(200);
root.querySelector('[data-act="cr-new"][data-side="buy"]').click();
await sleep(200);
root.querySelector('.cr-item.buy [data-act="cr-add-group"]').click();
await sleep(200);
const sel = root.querySelector('.cr-item.buy .cr-cond[data-path="0"] [data-f="op"]');
out.customSentence = [...root.querySelectorAll('.cr-item.buy .cr-cond')].map(c => c.querySelector('.cr-prefix').textContent + ' ' + [...c.querySelectorAll('select,input')].map(x => x.tagName === 'SELECT' ? x.selectedOptions[0].text : x.value).join(' '));
await sleep(8000);
out.currentAfterCustom = root.querySelector('[data-ref="cur"]').innerText.replace(/\s+/g, ' ').slice(0, 400);
return out;
