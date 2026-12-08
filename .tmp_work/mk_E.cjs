const m=require('./missing_keys.json');
const mine=new Set('dialogs ui util watch watch-table watch-dialog detail xd analysis store rail-hide reorder data asset-charts asset-data asset-dialogs asset-store asset-ui'.split(' '));
const out=[];for(const [k,v] of Object.entries(m)){const fs=v.split(',').map(x=>x.split(/[\\/]/).pop().replace('.js',''));if(fs.some(f=>mine.has(f)))out.push(JSON.stringify(k)+'  '+v)}
console.log(out.length);console.log(out.join('\n'))
