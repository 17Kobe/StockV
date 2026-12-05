const fs=require('fs');const H={'User-Agent':'Mozilla/5.0 logo-research'};
(async()=>{
for(const n of ['tesla','micron','bitcoin','foxconn','chunghwatelecom','ctbc']){const r=await fetch(`https://raw.githubusercontent.com/simple-icons/simple-icons/develop/icons/${n}.svg`);console.log('SI',n,r.status);if(r.ok)fs.writeFileSync('si_'+n+'.svg',await r.text());}
for(const q of process.argv.slice(2)){const u='https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&format=json&srlimit=6&srsearch='+encodeURIComponent(q);
 const j=await (await fetch(u,{headers:H})).json();console.log('==',q);j.query.search.forEach(x=>console.log('  ',x.title));}
})();
