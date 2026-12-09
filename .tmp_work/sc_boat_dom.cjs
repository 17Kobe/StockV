const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const hash=process.argv[2]||'all';
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1400,height:900}, deviceScaleFactor:2});
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8765/index.html#'+hash); await p.waitForTimeout(12000);
  const r = await p.evaluate(()=>[...document.querySelectorAll('.cr .hullsh')].filter(e=>{let n=e;while(n&&n.nodeType===1){if(getComputedStyle(n).display==='none')return false;n=n.parentNode}return true}).map(e=>{const r=e.getBoundingClientRect();const g=e.closest('.cr').getBoundingClientRect();return {op:e.style.opacity,tf:e.getAttribute('transform'),rx:e.getAttribute('rx'),ry:e.getAttribute('ry'),x:Math.round(g.x+g.width/2),y:Math.round(g.y+g.height/2)}}));
  console.log(JSON.stringify(r));
  let i=0;
  for (const o of r.filter(o=>o.x>100&&o.x<1300&&o.y>60&&o.y<850).slice(0,6)) { await p.screenshot({path:`.tmp_work/sc_boat_${hash}_${i++}.png`, clip:{x:o.x-45,y:o.y-55,width:90,height:80}}); }
  await b.close();
})();
