const fs=require('fs');
module.exports=(f,edits)=>{let s=fs.readFileSync(f,'utf8');
for(const [o,n] of edits){const c=s.split(o).length-1;if(c!==1){console.error('NOT UNIQUE/FOUND ('+c+'):',o);process.exit(1);}s=s.replace(o,()=>n);}
fs.writeFileSync(f,s);console.log('ok',edits.length,f);};
