const fs=require('fs');
const a=fs.readFileSync(process.argv[2],'utf8');
const ex=k=>{const m=a.match(new RegExp('\\n\\s*'+k+':\\s*`([\\s\\S]*?)`'));return m&&m[1];};
const o={};for(const [n,k] of [['2330','2330'],['2454','2454'],['BRK-B',"'BRK-B'"],['2885','2885'],['2308','2308']])o[n]=ex(k);
fs.writeFileSync(process.argv[3],JSON.stringify(o,null,1));
