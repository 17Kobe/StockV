const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const [,, hash='asia', out='shot.png', w='1400', h='900'] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8765/index.html#' + hash);
  await p.waitForTimeout(9000);
  await p.screenshot({ path: out });
  await b.close();
})();
