const fs = require('fs');
const T = require('./tr_data.cjs');
const en = fs.readFileSync('D:/Code/Other/StockV/site/i18n/en.js', 'utf8');
const have = new Set();
for (const m of en.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)) have.add(JSON.parse('"' + m[1] + '"'));
const out = {};
const dup = [];
const skipped = [];
const ph = (s) => (s.match(/\{[a-zA-Z]+\}/g) || []).sort().join(',');
for (const [zh, e, j, k] of T) {
    if (zh in out) { dup.push(zh); continue; }
    if (have.has(zh)) { skipped.push(zh); continue; }
    for (const [lang, v] of [['en', e], ['ja', j], ['ko', k]]) {
        if (ph(v) !== ph(zh)) console.error('PLACEHOLDER MISMATCH', lang, zh);
        if (v == null || v === '') console.error('EMPTY', lang, zh);
    }
    out[zh] = { en: e, ja: j, ko: k };
}
// 檢查：程式裡 t('…') 找到的 key 是否都有翻譯
const found = JSON.parse(fs.readFileSync('D:/Code/Other/StockV/.tmp_work/E_tmp/keys_found.json', 'utf8'));
const missing = found.filter((k) => !(k in out) && !have.has(k));
console.log('輸出', Object.keys(out).length, '重複', dup, '已在字典略過', skipped.length, skipped);
console.log('程式中有但未翻譯：', missing);
// 繁體字檢查（en 譯文不得含 CJK）
for (const [zh, v] of Object.entries(out)) if (/[\u3400-\u9fff]/.test(v.en)) console.error('EN has CJK', zh);
fs.writeFileSync('D:/Code/Other/StockV/.tmp_work/tr/E.json', JSON.stringify(out, null, 2));
