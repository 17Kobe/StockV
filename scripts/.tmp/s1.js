const store = await import('/picks/store.js'); await store.init();
// 清掉測試時套用過的範本，從清單開始
const s = store.get('2330'); if (s.policy?.settings?.template) { delete s.policy.settings.template; }
const P = await import('/picks/views/policy.js');
P.open('2330');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await sleep(300);
const root = [...document.querySelectorAll('.ikx-pol')].pop();
root.querySelector('[data-tab="simple"]').click();
await sleep(10000);
window.__root = root;
return [...root.querySelectorAll('.sp-tile')].map(x => x.innerText.replace(/\s+/g, ' '));
