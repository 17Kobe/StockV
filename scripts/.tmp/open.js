const store = await import('/picks/store.js'); await store.init();
const P = await import('/picks/views/policy.js');
window.__pv = P.open('0050');
await new Promise(r => setTimeout(r, 300));
const root = document.querySelector('.ikx-pol');
root.querySelector('[data-tab="simple"]').click();
await new Promise(r => setTimeout(r, 15000));
return { mode: root.className, cards: [...root.querySelectorAll('.tpl-card')].map(c => c.querySelector('.tpl-name').textContent + ' | ' + c.querySelector('[data-ref=stats]').innerText.replace(/\s+/g, ' ')) };
