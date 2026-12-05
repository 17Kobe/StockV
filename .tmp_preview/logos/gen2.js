const fs=require('fs');
const f=n=>+n.toFixed(2);
const L=JSON.parse(fs.readFileSync('new.json','utf8'));
function roundPoly(pts,r){let d='';const n=pts.length;
 for(let i=0;i<n;i++){const p=pts[i],a=pts[(i-1+n)%n],b=pts[(i+1)%n];
  const u=(q)=>{const dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);return [p[0]+dx/l*r,p[1]+dy/l*r]};
  const s=u(a),e=u(b);d+=(i?'L':'M')+f(s[0])+','+f(s[1])+'Q'+f(p[0])+','+f(p[1])+' '+f(e[0])+','+f(e[1]);}
 return d+'Z';}
// 台積電：格線晶圓 + 黑色晶粒 + 紅色官方 tsmc 字標 + 紅底線
{const cx=50,cy=46,R=40.8,c=6.8,x0=cx-R,y0=cy-R;
 let lines='';for(let k=1;k<12;k++){const x=f(x0+k*c),y=f(y0+k*c);
  lines+=`<line x1="${x}" y1="0" x2="${x}" y2="100"/><line x1="0" y1="${y}" x2="100" y2="${y}"/>`;}
 const cells=[[4,1],[7,1],[2,2],[9,3],[5,3],[3,8],[7,8],[5,9],[9,9],[2,10],[6,10]];
 const dies=cells.map(([i,j])=>`<rect x="${f(x0+i*c)}" y="${f(y0+j*c)}" width="${c}" height="${c}"/>`).join('');
 const letters=fs.readFileSync('tsmc_letters.txt','utf8');
 const sc=94/268.72,tx=f(3-2*sc),ty=f(cy+1-(64.21+67.68/2)*sc);
 L['2330']=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <defs><clipPath id="cp-2330"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath></defs>
  <rect width="100" height="100" rx="22" fill="#fff"/>
  <g clip-path="url(#cp-2330)">
    <g stroke="#1a1a1a" stroke-width="0.7">${lines}</g>
    <g fill="#1a1a1a">${dies}</g>
  </g>
  <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#1a1a1a" stroke-width="1.4"/>
  <path transform="translate(${tx} ${ty}) scale(${f(sc*1000)/1000})" d="${letters}" fill="#E60012" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/>
  <rect x="16" y="91" width="68" height="4.5" fill="#E60012"/>
</svg>`;}
// 聯發科：平行四邊形斜度降低（0.588 → 0.3），M 同步修正斜度
{const y0=18,y1=82,sl=0.3,k=sl*(y1-y0);
 const ban=roundPoly([[3+k,y0],[97,y0],[97-k,y1],[3,y1]],5);
 const M=[[4.982,10.975],[4.982,11.961],[5.551,10.977],[6.201,10.975],[6.201,12.916],[5.654,12.916],[5.654,11.725],[4.982,12.916],[4.436,12.916],[4.436,11.725],[3.748,12.915],[3.213,12.915],[4.334,10.977]];
 const cy=(10.975+12.916)/2,shear=M.map(([x,y])=>[x+(y-cy)*(0.578-sl),y]);
 const xs=shear.map(p=>p[0]),cx=(Math.min(...xs)+Math.max(...xs))/2,sc=32/1.941;
 const mp=shear.map(([x,y])=>f(50+(x-cx)*sc)+','+f(50+(y-cy)*sc)).join(' ');
 L['2454']=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="22" fill="#fff"/>
  <path d="${ban}" fill="#F5A300"/>
  <polygon points="${mp}" fill="#fff"/>
</svg>`;}
fs.writeFileSync('new.json',JSON.stringify(L,null,1));
