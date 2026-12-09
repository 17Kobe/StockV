const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
(async () => {
  const [,, x,y,steps,out]=process.argv;
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1400,height:900}, deviceScaleFactor:2});
  await p.goto('http://localhost:8765/index.html#all'); await p.waitForTimeout(9000);
  await p.mouse.move(+x,+y);
  for(let i=0;i<+steps;i++){await p.mouse.wheel(0,-120);await p.waitForTimeout(250);}
  await p.waitForTimeout(5000);
  await p.screenshot({path:out, clip:{x:+x-350,y:+y-220,width:700,height:440}});
  await b.close();
})();
