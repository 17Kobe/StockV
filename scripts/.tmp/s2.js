const root = window.__root;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
root.querySelector('[data-act="sp-open"][data-tpl="' + (window.__tpl || 'oco') + '"]').click();
await sleep(2500);
root.querySelector('.sp-detail').scrollIntoView({ block: 'start' });
await sleep(300);
return { explain: root.querySelector('.sp-explain').textContent, legend: root.querySelector('.sp-legend').innerText, result: root.querySelector('[data-ref=result]').innerText.replace(/\s+/g,' '), svg: root.querySelector('.sp-chart svg')?.outerHTML.length };
