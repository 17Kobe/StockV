const fs=require('fs');
const a=JSON.parse(fs.readFileSync('tr/D_raw.json','utf8')),b=JSON.parse(fs.readFileSync('tr/D_extra.json','utf8'));
const all={...a,...b};
const en=fs.readFileSync('../site/i18n/en.js','utf8');
const have=new Set([...en.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)].map(m=>JSON.parse('"'+m[1]+'"')));
const out={};
for(const[k,v]of Object.entries(all)){if(have.has(k)){console.log('skip existing',k);continue}
 for(const l of['en','ja','ko']){if(!v[l])throw new Error(k+' missing '+l);
  if(/[一-鿿]/.test(v[l])&&l!=='ja')console.log('CJK in',l,k);
  const ph=(k.match(/\{\w+\}/g)||[]).sort().join();if(ph!==(v[l].match(/\{\w+\}/g)||[]).sort().join())console.log('PH mismatch',l,k)}
 out[k]=v}
fs.writeFileSync('tr/D.json',JSON.stringify(out,null,1));
console.log(Object.keys(out).length);
const files=['profit-dialogs','profit-table','profit-charts','profit-data','chart-tip','charts'].map(f=>'../site/picks/'+f+'.js');
const miss=new Set();
for(const f of files){const s=fs.readFileSync(f,'utf8');
 for(const m of s.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)){const k=m[1].replace(/\\'/g,"'");if(!have.has(k)&&!(k in out))miss.add(f.split('/').pop()+': '+k)}}
console.log([...miss].join('\n'));
const mk=require('./missing_keys.json');
for(const[k,v]of Object.entries(mk))if(/(profit-dialogs|profit-table|profit-charts|profit-data|chart-tip)\.js|picks\\charts\.js/.test(v)&&!have.has(k)&&!(k in out))console.log('MISSING mk',k);
