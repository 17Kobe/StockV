const fs = require('fs');
const keys = process.argv.slice(2);
let en = {};
global.I18n = { add: (l, d) => { if (l === 'en') en = d; } };
eval(fs.readFileSync('D:/Code/Other/StockV/site/i18n/en.js', 'utf8'));
console.log(keys.map((k) => k + ' => ' + (en[k] ?? '--')).join('\n'));
