const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const names=['tatara-yami','black-ship','galleon-manila','treasure-ship','fleet-columbus','caravel-dias','ship-dagama','ship-victoria','dhow','yacht-vendee','flying-dutchman','amazon-boat','hk-junk-boat','icebreaker','mississippi-steamboat','fram-polar-ship','evergreen-container-ship','rms-olympic','venice-gondola','nile-felucca','greek-trireme','turtle-ship'].map(n=>'critters/'+n+'.svg');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1800, height: 800 } });
  p.on('console',m=>console.log(m.text()));
  await p.goto('http://localhost:8766/.tmp_work/blank.html');
  await p.addScriptTag({url:'http://localhost:8766/site/shadowfit.js'});
  await p.evaluate(async (names)=>{
    document.body.style.cssText='margin:0;background:#1d6aa6;display:flex;flex-wrap:wrap;width:1800px;font:10px sans-serif;color:#fff';
    const Z=150;
    for(const f of names){
      const url='/site/assets/'+f; const fit=await ShadowFit.measure(url);
      for(const dir of [1,-1]){
        const e=ShadowFit.hullEllipse(fit,Z,dir);
        const d=document.createElement('div'); d.style.cssText='width:150px;height:160px;position:relative';
        d.innerHTML=`<svg width=150 height=150><defs><radialGradient id=sg><stop offset=0 stop-color="#031428"/><stop offset=.55 stop-color="#031428" stop-opacity=.85 /><stop offset=1 stop-color="#031428" stop-opacity=0 /></radialGradient></defs><g transform="translate(75,140)"><ellipse rx=${e.rx} ry=${e.ry} fill="url(#sg)" opacity=.5 transform="translate(${e.cx},${e.cy}) rotate(${e.ang})"/><g transform="scale(${dir},1)"><image href="${url}" x=${-Z/2} y=${-Z} width=${Z} height=${Z} /></g></g></svg><span style="position:absolute;left:0;bottom:0">${f.slice(9,-4)} ${dir} a=${fit.hull.a.toFixed(2)} b=${fit.hull.b.toFixed(2)} ${fit.hull.ang.toFixed(0)}°</span>`;
        document.body.appendChild(d);
      }
    }
  }, names);
  await p.waitForTimeout(800);
  await p.screenshot({path:'.tmp_work/sc_boats.png',fullPage:true});
  await b.close();
})();
