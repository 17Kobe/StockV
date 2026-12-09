const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1400,height:900}});
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m=>{ if(m.type()==='warning'||m.type()==='error') console.log(m.type(), m.text().slice(0,200)); });
  await p.goto('http://localhost:8765/index.html#'+(process.argv[2]||'asia')); await p.waitForTimeout(12000);
  const r = await p.evaluate(()=>{
    const q=(sel)=>[...document.querySelectorAll(sel)];
    const vis=(e)=>{let n=e;while(n&&n.nodeType===1){if(getComputedStyle(n).display==='none')return false;n=n.parentNode;}return true;};
    const stat=(sel)=>{const a=q(sel).filter(vis);const on=a.filter(e=>parseFloat(getComputedStyle(e).opacity)>0.01);
      const bad=a.filter(e=>['rx','ry','cx','cy'].some(k=>{const v=e.getAttribute(k);return v!==null&&!isFinite(+v)}));
      return {visible:a.length,shown:on.length,bad:bad.length, sample:on.slice(0,2).map(e=>['cx','cy','rx','ry'].map(k=>e.getAttribute(k)).join(','))};};
    return {an:stat('.an .shadow'), cr:stat('.cr .shadow'), lm:stat('.lm-sh')};
  });
  console.log(JSON.stringify(r));
  await b.close();
})();
