const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
const fs=require('fs');
(async () => {
  const dirs=['critters','animals'];
  let files=[];
  for(const d of dirs) for(const f of fs.readdirSync('site/assets/'+d)) if(/\.svg$/.test(f)) files.push(d+'/'+f);
  const per=+process.argv[2]||96, page=+process.argv[3]||0, mode=process.argv[4]||'cur';
  const sub=files.slice(page*per,(page+1)*per);
  const cells=sub.map(f=>`<div class=c><svg width=150 height=150 viewBox="0 0 150 150"><defs><radialGradient id=g><stop offset=0 stop-color="#0f1a08"/><stop offset=.55 stop-color="#0f1a08" stop-opacity=.85 /><stop offset=1 stop-color="#0f1a08" stop-opacity=0 /></radialGradient></defs>
  ${mode==='cur'?`<ellipse cx=75 cy=${140-150*0.03} rx=${150*0.36} ry=${150*0.1} fill="url(#g)" opacity=.45 />`:''}
  <image href="../site/assets/${f}" x=0 y=0 width=150 height=150 transform="translate(0,-5)"/></svg><span>${f.replace('.svg','')}</span></div>`).join('');
  fs.writeFileSync('.tmp_work/sheet.html',`<style>body{margin:0;background:#7da552;display:flex;flex-wrap:wrap;width:1800px}.c{width:150px;position:relative}.c span{position:absolute;left:0;bottom:0;font:10px sans-serif;color:#fff;background:#0008}</style>${cells}`);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1800, height: 900 } });
  await p.goto('file:///D:/Code/Other/StockV/.tmp_work/sheet.html'); await p.waitForTimeout(1500); await p.screenshot({path:'.tmp_work/sheet_'+mode+'_'+page+'.png',fullPage:true});
  await b.close();
})();
