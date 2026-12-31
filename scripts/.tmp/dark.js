document.querySelectorAll('.ikx').forEach(e => e.classList.add('dark'));
const root = window.__root;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
root.querySelector('[data-act="sp-back"]')?.click(); await sleep(200);
root.querySelector('[data-act="sp-open"][data-tpl="kd_swing"]').click();
await sleep(2500);
root.querySelector('.sp-detail').scrollIntoView({ block: 'start' });
await sleep(300);
return document.querySelectorAll('.ikx.dark').length;
