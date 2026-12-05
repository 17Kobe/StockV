const fs=require('fs');
const a=fs.readFileSync(process.argv[2],'utf8');
const keys=JSON.parse(process.argv[4]);
const o={};for(const k of keys){const m=a.match(new RegExp('\\n\\s*'+k+':\\s*`([\\s\\S]*?)`'));o[k]=m&&m[1];}
fs.writeFileSync(process.argv[3],JSON.stringify(o,null,1));
