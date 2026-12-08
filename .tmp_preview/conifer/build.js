const fs=require('fs');const s=fs.readFileSync('site/terrain.js','utf8');
const a=s.indexOf('/* ================= 手繪精靈');const b=s.indexOf('// 各種樹在地圖上');
const code=s.slice(a,b);
const html=`<html><body style="margin:0;background:#6a9a50"><canvas id=o width=1000 height=560></canvas><script>
const IS_WORKER=false;function newCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
${code}
buildSprites();const o=document.getElementById('o').getContext('2d');
const g2=o.createLinearGradient(0,0,1000,0);g2.addColorStop(0,'#7aa858');g2.addColorStop(1,'#cfd8d0');o.fillStyle=g2;o.fillRect(0,0,1000,560);
let x=10;for(const k of ['pine','fir','pineSnow','firSnow']){for(const v of SPR[k][0]){o.drawImage(v[1],x,10,v[1].width*.72,v[1].height*.72);x+=v[1].width*.72+4}}
// 小圖：模擬地圖上一片森林
const r=((s)=>()=>{s=(s*16807)%2147483647;return s/2147483647})(7);
for(let row=0;row<2;row++){const items=[];for(let i=0;i<110;i++)items.push([r()*460+(row?500:10),220+r()*320]);items.sort((p,q)=>p[1]-q[1]);
for(const [px,py] of items){const k=(row?['pineSnow','firSnow']:['pine','fir'])[r()<.55?0:1];const vs=SPR[k][0];const im=vs[(r()*vs.length)|0][0];const sc=0.34;o.drawImage(im,px,py,im.width*sc,im.height*sc)}}
</script></body></html>`;
fs.writeFileSync('.tmp_preview/conifer/p.html',html);
