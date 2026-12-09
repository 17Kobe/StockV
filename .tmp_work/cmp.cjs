const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const [,, hash, x, y, steps, out, cw='500', ch='350'] = process.argv;
  const b = await chromium.launch();
  for (const [tag, port] of [['new',8765],['old',8767]]) {
    const p = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
    p.on('pageerror', e => console.log(tag,'ERR', e.message));
    await p.goto(`http://localhost:${port}/index.html#` + hash);
    await p.waitForTimeout(7000);
    await p.mouse.move(+x, +y);
    for (let i=0;i<+steps;i++){ await p.mouse.wheel(0,-100); await p.waitForTimeout(300); }
    await p.waitForTimeout(4000);
    await p.screenshot({ path: `${out}_${tag}.png`, clip:{x:Math.max(0,+x-cw/2),y:Math.max(0,+y-ch/2),width:+cw,height:+ch} });
    await p.close();
  }
  await b.close();
})();
