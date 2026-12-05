// 用法：node render.js <svg 檔目錄或 logos.json> <out.png>
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const [src,out]=process.argv.slice(2);
const items=JSON.parse(fs.readFileSync(src,'utf8'));
const row=(sz,bg)=>`<div style="display:flex;gap:16px;padding:10px;background:${bg};align-items:center">`+
 Object.entries(items).map(([k,v])=>`<div style="text-align:center;color:#888;font:11px sans-serif"><div style="width:${sz}px;height:${sz}px">${v.replace('<svg','<svg width="100%" height="100%"')}</div>${sz>40?k:''}</div>`).join('')+'</div>';
const html=`<html><body style="margin:0;background:#222">${row(160,'#222')}${row(48,'#222')}${row(20,'#1b1b1b')}${row(20,'#f4f4f4')}</body></html>`;
const h=path.resolve(out.replace(/\.png$/,'.html'));fs.writeFileSync(h,html);
const n=Object.keys(items).length;
execFileSync('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--hide-scrollbars',`--window-size=${n*176+20},400`,`--screenshot=${path.resolve(out)}`,'file:///'+h.replace(/\\/g,'/')],{stdio:'ignore'});
console.log('ok',out);
