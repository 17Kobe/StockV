const fs = require('fs');
const base = 'D:/Code/Other/StockV/site/picks/';
const files = 'dialogs ui util watch watch-table watch-dialog detail xd analysis store rail-hide reorder data asset-charts asset-data asset-dialogs asset-store asset-ui'.split(' ');
// 已有的字典 key
const en = fs.readFileSync('D:/Code/Other/StockV/site/i18n/en.js', 'utf8');
const have = new Set();
for (const m of en.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)) have.add(JSON.parse('"' + m[1] + '"'));
const keys = new Map();
for (const f of files) {
    const s = fs.readFileSync(base + f + '.js', 'utf8');
    for (const m of s.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) {
        const k = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
        if (!keys.has(k)) keys.set(k, new Set());
        keys.get(k).add(f);
    }
}
const out = [];
for (const [k, v] of keys) if (!have.has(k)) out.push(k);
fs.writeFileSync('D:/Code/Other/StockV/.tmp_work/E_tmp/keys_found.json', JSON.stringify(out, null, 1));
console.log(out.length);
console.log(out.map((k) => JSON.stringify(k)).join('\n'));
