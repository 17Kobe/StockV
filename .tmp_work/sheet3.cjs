const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const names=process.argv.slice(3);
  const out=process.argv[2];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 600 }, deviceScaleFactor:1 });
  p.on('console',m=>console.log(m.text())); await p.goto('http://localhost:8766/.tmp_work/blank.html');
  await p.addScriptTag({url:'http://localhost:8766/site/shadowfit.js'});
  await p.evaluate(async (names)=>{
    document.body.style.cssText='margin:0;background:#c9955a;font:12px sans-serif';
    const Z=220;
    for(const mode of ['old','new']){
      const row=document.createElement('div'); row.style.cssText='display:flex'; document.body.appendChild(row);
      for(const f of names){
        const url='/site/assets/'+f;
        const fit=await ShadowFit.measure(url);
        let ell='';
        const g='<defs><radialGradient id=g><stop offset=0 stop-color="#0f1a08"/><stop offset=.55 stop-color="#0f1a08" stop-opacity=.85 /><stop offset=1 stop-color="#0f1a08" stop-opacity=0 /></radialGradient></defs>';
        if(mode==='old') ell=`<ellipse cx=${Z/2} cy=${Z-8-Z*0.03} rx=${Z*0.36} ry=${Z*0.1} fill="url(#g)" opacity=.45 />`;
        else if(!fit.baked&&!fit.ground){const e=ShadowFit.ellipse(fit,Z-16); ell=`<ellipse cx=${Z/2+e.cx} cy=${Z-8+e.cy} rx=${e.rx} ry=${e.ry} fill="url(#g)" opacity=.45 />`;}
        const d=document.createElement('div'); d.style.width=Z+'px';
        console.log(mode,f,JSON.stringify(fit),ell.slice(0,80)); d.innerHTML=`<svg width=${Z} height=${Z}>${g}${ell}<image href="${url}" x=8 y=0 width=${Z-16} height=${Z-16} /></svg><div>${mode} ${f}</div>`;
        row.appendChild(d);
      }
    }
  }, names);
  await p.waitForTimeout(800);
  await p.screenshot({path:out,fullPage:true});
  await b.close();
})();
