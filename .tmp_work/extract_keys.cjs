// 靜態掃描：找出程式碼裡呼叫 t() / $t() / data-i18n 的繁中 key，扣掉 zh-CN 字典已有的，輸出缺的
const fs = require('fs'), path = require('path');
const site = 'D:/Code/Other/StockV/site';
function walk(d, o = []) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) {
            if (['assets', 'vendor', 'libs', 'i18n'].includes(f.name)) continue;
            walk(p, o);
        } else if (/\.(js|html)$/.test(f.name) && !/^_scan/.test(f.name)) o.push(p);
    }
    return o;
}
const files = walk(site);
const dictSrc = fs.readFileSync(site + '/i18n/zh-CN.js', 'utf8');
const dict = new Set();
for (const m of dictSrc.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)) dict.add(JSON.parse('"' + m[1] + '"'));
const keys = {};
const han = /[\u4e00-\u9fff]/;
for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    const re = /(?<![\w.])\$?t\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
    for (const m of s.matchAll(re)) {
        let k = m[2];
        if (m[1] === "'") k = k.replace(/\\'/g, "'");
        if (han.test(k) && !k.includes('${')) (keys[k] ??= new Set()).add(path.relative(site, f));
    }
    for (const m of s.matchAll(/data-i18n(?:-aria|-title)?="([^"]+)"/g)) {
        if (han.test(m[1])) (keys[m[1]] ??= new Set()).add(path.relative(site, f));
    }
}
const miss = Object.keys(keys).filter(k => !dict.has(k));
console.log('used', Object.keys(keys).length, 'dict', dict.size, 'missing', miss.length);
fs.writeFileSync(__dirname + '/missing_keys.json', JSON.stringify(Object.fromEntries(miss.map(k => [k, [...keys[k]].join(',')])), null, 1));
