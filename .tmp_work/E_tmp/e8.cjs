const ed=require('D:/Code/Other/StockV/.tmp_work/E_tmp/edlib.cjs');
ed('analysis.js',[
["desc: `尚未出現明確雙${nm}結構` }","desc: top ? '尚未出現明確雙頂結構' : '尚未出現明確雙底結構' }"],
["desc: `${nm}部間距不足` }","desc: top ? '頂部間距不足' : '底部間距不足' }"],
["desc: `兩${nm}落差過大` }","desc: top ? '兩頂落差過大' : '兩底落差過大' }"],
]);
ed('detail.js',[["info && infoDialog(info.title, info.msg);","info && infoDialog(t(info.title), t(info.msg));"]]);
