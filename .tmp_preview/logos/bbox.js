// 用法：node bbox.js file.svg → 以 chrome 算出每個 path 的 bbox
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const svg=fs.readFileSync(process.argv[2],'utf8').replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/g,'');
const html=`<html><body>${svg}<pre id=o></pre><script>
const r=[...document.querySelectorAll('path,polygon')].map((p,i)=>{const b=p.getBBox();return i+': x '+b.x.toFixed(2)+'..'+(b.x+b.width).toFixed(2)+' y '+b.y.toFixed(2)+'..'+(b.y+b.height).toFixed(2)});
document.getElementById('o').textContent='@@'+r.join('\\n')+'@@';</script></body></html>`;
const h=path.resolve('bbox_tmp.html');fs.writeFileSync(h,html);
const out=execFileSync('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--dump-dom','file:///'+h.replace(/\\/g,'/')],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
console.log(out.split('@@')[1]);
