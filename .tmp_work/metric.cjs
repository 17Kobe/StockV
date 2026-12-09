const { chromium } = require('D:/Code/Other/iKDx/node_modules/playwright');
const fs=require('fs');
(async () => {
  let files=[];
  for(const d of ['critters','animals','icons']) for(const f of fs.readdirSync('site/assets/'+d)) if(/\.svg$/.test(f)) files.push(d+'/'+f);
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('http://localhost:8766/.tmp_work/blank.html');
  const res = await p.evaluate(async (files)=>{
    const N=96, out={};
    for(const f of files){
      const im=new Image(); im.src='/site/assets/'+f; await im.decode();
      const c=document.createElement('canvas'); c.width=c.height=N; const x=c.getContext('2d',{willReadFrequently:true});
      x.drawImage(im,0,0,N,N); const d=x.getImageData(0,0,N,N).data;
      let sh=0, solid=0, shBottom=-1, solBottom=-1, shMinX=N,shMaxX=-1, soMinX=N, soMaxX=-1, shOut=0;
      for(let y=0;y<N;y++)for(let xx=0;xx<N;xx++){const i=(y*N+xx)*4,a=d[i+3];
        if(a>=128){solid++; solBottom=Math.max(solBottom,y); soMinX=Math.min(soMinX,xx);soMaxX=Math.max(soMaxX,xx);}
        else if(a>=20&&a<170&&d[i]<=100&&d[i+1]<=100&&d[i+2]<=100){sh++; shBottom=Math.max(shBottom,y); shMinX=Math.min(shMinX,xx); shMaxX=Math.max(shMaxX,xx);}
      }
      out[f]={sh,solid,shBottom,solBottom,shW:shMaxX-shMinX+1,soW:soMaxX-soMinX+1};
    }
    return out;
  }, files);
  fs.writeFileSync('.tmp_work/metric.json',JSON.stringify(res));
  await b.close();
})();
