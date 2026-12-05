const fs=require('fs');const H={'User-Agent':'Mozilla/5.0 logo-research'};
const files={mu2024:'Micron Technology logo 2024.svg',mu:'Micron Technology logo.svg',ctbc:'CTBC-logo.svg',fox:'Foxconn logo (2).svg',foxtw:'FoxconnLOGO-tw.svg',cht:'Chunghwa Telecom.svg',lion:'Lion Travel Keelung Branch and KSCC headquarters 20190112.jpg',lion2:'LION TRAVEL SERVICE 雄獅旅行社(台北捷運復興站超級精華地段門市) - panoramio.jpg'};
(async()=>{for(const [k,n] of Object.entries(files)){const jpg=n.endsWith('.jpg');
 const u='https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(n)+(jpg?'?width=1200':'');
 const r=await fetch(u,{headers:H});const b=Buffer.from(await r.arrayBuffer());const f='ref2_'+k+(jpg?'.jpg':'.svg');fs.writeFileSync(f,b);console.log(k,r.status,b.length);}})();
