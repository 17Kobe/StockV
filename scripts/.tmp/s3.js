const root = window.__root;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
root.querySelector('[data-act="sp-back"]')?.click(); await sleep(200);
root.querySelector('[data-act="sp-open"][data-tpl="' + window.__tpl + '"]').click();
await sleep(2500);
root.querySelector('.sp-detail').scrollIntoView({ block: 'start' });
await sleep(300);
return root.querySelector('.sp-explain').textContent + ' | ' + root.querySelector('.sp-legend').innerText.replace(/\n/g, ' / ');
