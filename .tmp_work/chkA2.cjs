const fs = require('fs');
const tr = JSON.parse(fs.readFileSync('D:/Code/Other/StockV/.tmp_work/tr/A.json', 'utf8'));
let bad = 0;
for (const [k, v] of Object.entries(tr)) {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
  for (const l of ['en', 'ja', 'ko']) {
    if (!v[l]) { console.log('missing', l, k); bad++; continue; }
    if (ph(v[l]) !== ph(k)) { console.log('ph mismatch', l, k); bad++; }
    if (l !== 'ja' && /[\u4e00-\u9fff]/.test(v[l])) { console.log('han', l, k); bad++; }
  }
}
// keys used
const used = new Set();
for (const f of ['policy.js', 'policy-result.js']) {
  const s = fs.readFileSync('D:/Code/Other/StockV/site/picks/views/' + f, 'utf8');
  for (const m of s.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) used.add(m[1]);
  // constants: label/desc/text values with Han
  for (const m of s.matchAll(/(?:label|default_limit_desc|limit_desc|text): '([^']*)'/g)) used.add(m[1]);
  for (const m of s.matchAll(/^\s+(?:\w+|\d+(?:\.\d+)?): '([^']*[\u4e00-\u9fff][^']*)',?$/gm)) used.add(m[1]);
  for (const m of s.matchAll(/\['[\d.]+', '([^']*)'\]/g)) used.add(m[1]);
}
for (const m of fs.readFileSync('D:/Code/Other/StockV/site/picks/views/policy.js','utf8').matchAll(/default_limit_desc: '([^']*)'/g)) used.add(m[1]);
const hanOnly = [...used].filter((k) => /[\u4e00-\u9fff]/.test(k));
const missing = hanOnly.filter((k) => !tr[k]);
console.log('missing in tr:', missing);
console.log('unused tr keys:', Object.keys(tr).filter((k) => !used.has(k)));
console.log('total', Object.keys(tr).length, 'bad', bad);
