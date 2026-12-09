const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
const fs=require('fs');
(async () => {
  const dirs=['critters','animals','icons'];
  let files=[];
  for(const d of dirs) for(const f of fs.readdirSync('site/assets/'+d)) if(/\.(svg|png)$/.test(f) && !/^(flags)/.test(f)) files.push(d+'/'+f);
  const per=+process.argv[2]||96, page=+process.argv[3]||0, only=process.argv[4];
  const sub=(only?files.filter(f=>f.includes(only)):files.slice(page*per,(page+1)*per));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1800, height: 900 } });
  p.on('console',m=>{if(m.type()!=='log')console.log(m.text())});
  await p.goto('http://localhost:8766/.tmp_work/blank.html');
  await p.addScriptTag({url:'http://localhost:8766/site/shadowfit.js'});
  const res = await p.evaluate(async (sub)=>{
    document.body.style.cssText='margin:0;background:#7da552;display:flex;flex-wrap:wrap;width:1800px';
    const out={};
    for(const f of sub){
      const url='/site/assets/'+f;
      let fit=null; try{ fit=await ShadowFit.measure(url);}catch(e){console.log(e.message)}
      out[f]=fit;
      const d=document.createElement('div'); d.style.cssText='width:150px;position:relative';
      const Z=150;
      let ell='';
      if(fit && !fit.baked && !fit.ground){ const e=ShadowFit.ellipse(fit,Z); ell=`<ellipse cx=${75+e.cx} cy=${140+e.cy} rx=${e.rx} ry=${e.ry} fill="url(#g)" opacity=.45 />`; }
      const tag = !fit?'NULL': fit.baked?'baked':fit.ground?'ground':'ell';
      d.innerHTML=`<svg width=150 height=150 viewBox="0 0 150 150"><defs><radialGradient id=g><stop offset=0 stop-color="#0f1a08"/><stop offset=.55 stop-color="#0f1a08" stop-opacity=.85 /><stop offset=1 stop-color="#0f1a08" stop-opacity=0 /></radialGradient></defs>${ell}<image href="${url}" x=0 y=0 width=150 height=150 transform="translate(0,-10)"/></svg><span style="position:absolute;left:0;bottom:0;font:10px sans-serif;color:#fff;background:${fit&&fit.baked?'#a008':fit&&fit.ground?'#06a8':'#0008'}">${tag} ${f.replace(/\.(svg|png)/,'')}</span>`;
      document.body.appendChild(d);
    }
    return out;
  }, sub);
  await p.waitForTimeout(800);
  await p.screenshot({path:'.tmp_work/sheet2_'+(only||page)+'.png',fullPage:true});
  fs.writeFileSync('.tmp_work/fits_'+(only||page)+'.json',JSON.stringify(res,null,1));
  await b.close();
})();
