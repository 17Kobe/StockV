const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://localhost:8766/.tmp_work/blank.html');
  await p.addScriptTag({url:'http://localhost:8766/site/shadowfit.js'});
  for (const f of process.argv.slice(2)) console.log(f, JSON.stringify(await p.evaluate(u=>ShadowFit.measure(u), '/site/assets/'+f)));
  await b.close();
})();
