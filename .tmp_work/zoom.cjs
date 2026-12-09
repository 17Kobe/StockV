const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const [,, hash, x, y, steps, out] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  await p.goto('http://localhost:8765/index.html#' + hash);
  await p.waitForTimeout(7000);
  await p.mouse.move(+x, +y);
  for (let i=0;i<+steps;i++){ await p.mouse.wheel(0,-300); await p.waitForTimeout(250); }
  await p.waitForTimeout(3000);
  await p.screenshot({ path: out });
  await b.close();
})();
