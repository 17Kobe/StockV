const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1400,height:900}});
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8765/index.html#'+process.argv[2]); await p.waitForTimeout(12000);
  const r = await p.evaluate(()=>[...document.querySelectorAll('.lm')].filter(g=>g.style.display!=='none').map(g=>({img:g.querySelector('.lm-img')?.getAttribute('href')?.slice(0,60), sh:['cx','cy','rx','ry'].map(k=>g.querySelector('.lm-sh').getAttribute(k)).join(','), op:g.querySelector('.lm-sh').style.opacity})));
  console.log(JSON.stringify(r,null,0));
  const a = await p.evaluate(()=>[...document.querySelectorAll('.an .shadow')].map(e=>({op:e.style.opacity, a:['cx','cy','rx','ry'].map(k=>e.getAttribute(k)).join(',')})).slice(0,5));
  console.log(JSON.stringify(a));
  await b.close();
})();
