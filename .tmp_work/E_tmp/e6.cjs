const ed=require('D:/Code/Other/StockV/.tmp_work/E_tmp/edlib.cjs');
ed('detail.js',[
["const WD = ['日', '一', '二', '三', '四', '五', '六'];\r\n","" ],
["return WD[new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)).getDay()];","return I18n.weekday(new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)).getDay());"],
["${esc(rec || '-')}","${esc(rec ? t(rec) : '-')}"],
]);
