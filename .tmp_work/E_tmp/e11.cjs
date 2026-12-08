const ed = require('D:/Code/Other/StockV/.tmp_work/E_tmp/edlib.cjs');
ed('D:/Code/Other/StockV/site/picks/asset-store.js', [
    ["name: it.name || '未命名', delta:", "name: it.name || t('未命名'), delta:"],
    ["import { getFromDb, putToDb } from './libs/idb-lib.js';", "import { getFromDb, putToDb } from './libs/idb-lib.js';\nimport { t } from './util.js';"],
]);
