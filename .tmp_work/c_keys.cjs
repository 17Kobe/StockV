const fs = require('fs');
const keys = new Set();
for (const f of ['eps', 'roe', 'pe', 'dividend']) {
    const s = fs.readFileSync('D:/Code/Other/StockV/site/picks/views/' + f + '.js', 'utf8');
    for (const m of s.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) keys.add(m[1]);
}
for (const k of ['便宜', '合理偏低', '合理', '合理偏高', '昂貴']) keys.add(k);
const en = fs.readFileSync('D:/Code/Other/StockV/site/i18n/en.js', 'utf8');
const out = [...keys].filter((k) => !en.includes('"' + k + '":'));
console.log(keys.size, out.length);
console.log(out.map((k) => JSON.stringify(k)).join('\n'));
console.log('EXIST:', [...keys].filter((k) => !out.includes(k)));
