const store = await import('/picks/store.js'); await store.init();
const P = await import('/picks/views/policy.js');
P.open('2330');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await sleep(300);
const root = [...document.querySelectorAll('.ikx-pol')].pop();
root.querySelector('[data-tab="simple"]').click(); await sleep(9000);
let txt = root.innerText;
const cjk = new Set();
for (const id of ['smart_dca','dca','oco','trailing','kd_swing','dip','ma_trend']) {
  root.querySelector('[data-act="sp-back"]')?.click(); await sleep(100);
  root.querySelector(`[data-act="sp-open"][data-tpl="${id}"]`).click(); await sleep(800);
  txt += root.innerText + [...root.querySelectorAll('svg text')].map(x=>x.textContent).join(' ');
}
root.querySelector('.sp-detail').scrollIntoView({ block: 'start' });
return [...new Set(txt.match(/[\u4e00-\u9fff][^\n]{0,15}/g) || [])].filter(s => !/台積電/.test(s));
