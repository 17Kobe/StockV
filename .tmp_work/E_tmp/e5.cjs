const ed=require('D:/Code/Other/StockV/.tmp_work/E_tmp/edlib.cjs');
ed('watch-table.js',[
["<span class=\"wl-unit lbl\">次/年</span>`","<span class=\"wl-unit lbl\">${t('次/年')}</span>`"],
["<span class=\"wl-unit lbl\">分</span>`","<span class=\"wl-unit lbl\">${t('分')}</span>`"],
["font-weight:600\">${r.leftDropType}</span>`","font-weight:600\">${t(r.leftDropType)}</span>`"],
["title=\"${r.targetYear} 年目標\"","title=\"${t('{y} 年目標', { y: r.targetYear })}\""],
["const title = (k) => (k === 'upside' ? `${longYear} 漲幅` : k === 'targetMid' ? `${longYear} 目標` : C[k][0]);","const title = (k) => (k === 'upside' ? t('{y} 漲幅', { y: longYear }) : k === 'nearUpside' ? t('{y} 漲幅', { y: NEAR_YEAR }) : k === 'targetMid' ? t('{y} 目標', { y: longYear }) : t(C[k][0]));"],
["${t(title(k))}${sortable","${title(k)}${sortable"],
]);
