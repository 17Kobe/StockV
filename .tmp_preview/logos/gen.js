const fs=require('fs');
const f=n=>+n.toFixed(2);
// 圓角多邊形
function roundPoly(pts,r){let d='';const n=pts.length;
 for(let i=0;i<n;i++){const p=pts[i],a=pts[(i-1+n)%n],b=pts[(i+1)%n];
  const u=(q)=>{const dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);return [p[0]+dx/l*r,p[1]+dy/l*r]};
  const s=u(a),e=u(b);d+=(i?'L':'M')+f(s[0])+','+f(s[1])+'Q'+f(p[0])+','+f(p[1])+' '+f(e[0])+','+f(e[1]);}
 return d+'Z';}
const L={};
// 台積電：晶圓（無文字）
{let dies='';const R=40.5,s=7.4,g=1.2;
 for(let i=-6;i<6;i++)for(let j=-6;j<6;j++){const x=50+i*s+g/2,y=50+j*s+g/2,w=s-g;
  const ok=[[x,y],[x+w,y],[x,y+w],[x+w,y+w]].every(([px,py])=>Math.hypot(px-50,py-50)<=R);
  if(ok)dies+=`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(w)}" rx="0.8"/>`;}
 L['2330']=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="wf-2330" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b6470"/><stop offset="1" stop-color="#23272e"/></linearGradient>
    <linearGradient id="die-2330" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f3f6"/><stop offset="1" stop-color="#a9b2bd"/></linearGradient>
  </defs>
  <rect width="100" height="100" rx="22" fill="#fff"/>
  <circle cx="50" cy="50" r="44" fill="url(#wf-2330)"/>
  <g fill="url(#die-2330)">${dies}</g>
  <circle cx="50" cy="94.5" r="2.6" fill="#fff"/>
</svg>`;}
// 聯發科：黃色平行四邊形 + 字標中的 M
{const y0=18,y1=82,k=0.588*(y1-y0);
 const ban=roundPoly([[3+k,y0],[97,y0],[97-k,y1],[3,y1]],5);
 const M=[[4.982,10.975],[4.982,11.961],[5.551,10.977],[6.201,10.975],[6.201,12.916],[5.654,12.916],[5.654,11.725],[4.982,12.916],[4.436,12.916],[4.436,11.725],[3.748,12.915],[3.213,12.915],[4.334,10.977]];
 const sc=28/1.941,cx=(3.213+6.201)/2,cy=(10.975+12.916)/2;
 const mp=M.map(([x,y])=>f(50+(x-cx)*sc)+','+f(50+(y-cy)*sc)).join(' ');
 L['2454']=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="22" fill="#fff"/>
  <path d="${ban}" fill="#F5A300"/>
  <polygon points="${mp}" fill="#fff"/>
</svg>`;}
// 波克夏：BH
L['BRK-B']=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="22" fill="#2E3192"/>
  <text x="50" y="68" text-anchor="middle" font-size="50" font-weight="700" fill="#fff" font-family="'Times New Roman',Times,Georgia,serif" letter-spacing="-1">BH</text>
  <rect x="22" y="76" width="56" height="2.5" fill="#fff" opacity=".85"/>
</svg>`;
// 元大金：藍色漸層圓 + 白色「大」形切割（無文字）
{const lp=[[0,0],[44.6,0],[44.6,6],[39.3,40],[0,40]],rp=lp.map(([x,y])=>[100-x,y]);
 const ll=[[0,52],[34,52],[12.4,100],[0,100]],rl=ll.map(([x,y])=>[100-x,y]);
 const P=a=>a.map(p=>p.join(',')).join(' ');
 L['2885']=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="yt-2885" gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="94"><stop offset="0" stop-color="#003b94"/><stop offset="1" stop-color="#00a2ea"/></linearGradient>
    <clipPath id="cp-2885"><circle cx="50" cy="50" r="44"/></clipPath>
  </defs>
  <rect width="100" height="100" rx="22" fill="#fff"/>
  <g clip-path="url(#cp-2885)" fill="url(#yt-2885)">
    <polygon points="${P(lp)}"/><polygon points="${P(rp)}"/>
    <polygon points="${P(ll)}"/><polygon points="${P(rl)}"/>
    <path d="M45,56.45A5.4,5.4 0 0 1 55,56.45L72.9,100H27.1Z"/>
  </g>
</svg>`;}
// 台達電：官方三角徽記（無 DELTA 字樣）
L['2308']=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="22" fill="#fff"/>
  <g transform="translate(6 13.76) scale(0.906) translate(-68.74 -111.295)" fill="#0087DC">
    <path d="M117.408,111.295l-48.668,80h97.095Zm9.28,70.683a11.3,11.3,0,0,1-6.133-1.8c-.038.028-.082.064-.129.1-5.509,3.82-11.5,6.269-17.06,6.289-.3,0-.591-.005-.879-.02a12.973,12.973,0,0,1-9.269-4.087,11.574,11.574,0,0,1-3.014-7.188c-.007-.184-.014-.374-.014-.576.072-6.834,4.746-14.218,11.14-20.237,6.414-5.951,14.69-10.512,22.816-10.594a.881.881,0,0,1,.122-.007,12.59,12.59,0,0,1,9.2,3.472,12.008,12.008,0,0,1,3.317,8.617,18.362,18.362,0,0,1-1.548,7.141,11.371,11.371,0,0,1-8.545,18.890m3.772-31.666a8.368,8.368,0,0,0-6.193-2.215h-.082c-6.49,0-14.128,3.980-19.972,9.457-5.9,5.434-9.864,12.382-9.788,17.143,0,.118,0,.247.009.392a7.433,7.433,0,0,0,1.92,4.53,8.691,8.691,0,0,0,6.336,2.7c.222.007.451.018.676.018,4.1.016,9.241-1.9,14.053-5.142a11.367,11.367,0,0,1,14.315-16.790,13.5,13.5,0,0,0,.813-4.456,7.788,7.788,0,0,0-2.087-5.635"/>
  </g>
</svg>`;
fs.writeFileSync('new.json',JSON.stringify(L,null,1));
