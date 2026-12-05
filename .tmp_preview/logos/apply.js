const fs=require('fs');
const L=JSON.parse(fs.readFileSync('new.json','utf8'));
const C={
 '2330':"// TSMC 台積電 — 白底 + 格線晶圓（散佈黑色晶粒）+ 紅色官方 tsmc 字標（白色描邊）+ 紅底線",
 '2454':"// MediaTek 聯發科 — 白底 + 品牌黃色平行四邊形（斜度放緩）+ 字標中的白色 M（同步修正斜度）",
 'BRK-B':"// BRK-B 波克夏 — 品牌深藍底 + 白色襯線 BH + 底線（公司無圖形商標，空間有限只放縮寫）",
 '2885':"// 元大金 2885 — 白底 + 藍色漸層圓，白色十字與人字切割成五塊（官方徽記），不放文字",
 '2308':"// Delta 台達電 — 白底 + 官方藍色三角徽記（內含白色軌道環與圓點），不放 DELTA 字樣",
};
const keyRe={'2330':'2330','2454':'2454','BRK-B':"'BRK-B'",'2885':'2885','2308':'2308'};
function patchVue(file){
 let s=fs.readFileSync(file,'utf8');
 for(const k of Object.keys(L)){
  const re=new RegExp('(\\n)([ \\t]*\\/\\/[^\\n]*\\n)?([ \\t]*)'+keyRe[k]+': `[\\s\\S]*?`,');
  const m=s.match(re); if(!m) throw new Error(file+' 找不到 '+k);
  const ind=m[3]||'        ';
  const body=L[k].split('\n').map((l,i)=>i===0?l:ind+(l.startsWith('  ')?'    '+l.trimStart().replace(/^/, ' '.repeat(l.length-l.trimStart().length-2)):l)).join('\n');
  s=s.replace(re,()=>`\n${ind}${C[k]}\n${ind}${keyRe[k]}: \`${body}\`,`);
 }
 fs.writeFileSync(file,s);console.log('patched',file);
}
patchVue('D:/Code/iKDx/src/components/stock/StockLogo.vue');
patchVue('D:/Code/StockV/site/picks/libs/stock-logos.js');
// 地圖用 corp-logos.js（單行字串）
{const file='D:/Code/StockV/site/corp-logos.js';let s=fs.readFileSync(file,'utf8');
 for(const k of ['2330','2454','2308']){
  const re=new RegExp('\\n "'+k+'": "(?:[^"\\\\]|\\\\.)*",?');
  const m=s.match(re); if(!m) throw new Error('corp 找不到 '+k);
  const one=L[k].split('\n').map(l=>l.trim()).join('');
  s=s.replace(re,()=>'\n "'+k+'": '+JSON.stringify(one)+(m[0].endsWith(',')?',':''));
 }
 fs.writeFileSync(file,s);console.log('patched',file);}
