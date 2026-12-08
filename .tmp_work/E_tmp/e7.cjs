const ed=require('D:/Code/Other/StockV/.tmp_work/E_tmp/edlib.cjs');
ed('detail.js',[
["data-t=\"W\">W${t('底')}</button>","data-t=\"W\">${t('W底')}</button>"],
["data-t=\"M\">M${t('頭')}</button>","data-t=\"M\">${t('M頭')}</button>"],
["`${+m}${t('月')}`","t('{n}月', { n: +m })"],
["`${m.m}${t('月')}（${fmtPct(m.avg, 1)}，${m.total} ${t('年中')} ${m.avg >= 0 ? m.pos : m.total - m.pos} ${t('年')}${m.avg >= 0 ? t('收紅') : t('收黑')}）`;",
 "t(m.avg >= 0 ? '{m}月（{pct}，{total} 年中 {n} 年收紅）' : '{m}月（{pct}，{total} 年中 {n} 年收黑）', { m: m.m, pct: fmtPct(m.avg, 1), total: m.total, n: m.avg >= 0 ? m.pos : m.total - m.pos });"],
["? `${t('近 5 年呈現明顯季節性：')}${strong.map(mtxt).join('、')}`","? t('近 5 年呈現明顯季節性：{list}', { list: strong.map(mtxt).join(t('、')) })"],
["? `${t('近 5 年無明顯季節性規律（沒有單月命中率達 80%）。相對較強：')}${mtxt(best)}；${t('相對較弱：')}${mtxt(worst)}`","? t('近 5 年無明顯季節性規律（沒有單月命中率達 80%）。相對較強：{best}；相對較弱：{worst}', { best: mtxt(best), worst: mtxt(worst) })"],
["<td>${m.m}${t('月')}${m.strong","<td>${t('{n}月', { n: m.m })}${m.strong"],
["font-size=\"10\" fill=\"${C.text}\">${m}${t('月')}</text>","font-size=\"10\" fill=\"${C.text}\">${t('{n}月', { n: m })}</text>"],
["（${lv.numberOfAnalystOpinions || '-'} ${t('位')}）","（${t('{n} 位', { n: lv.numberOfAnalystOpinions || '-' })}）"],
]);
ed('ui.js',[
["const what = `${esc(tn(row.name))} ${t('在')} ${esc(row.sellDate)} ${t('的賣出記錄嗎？')}`;\r\n","const nm = esc(tn(row.name)),\r\n            dt = esc(row.sellDate);\r\n"],
["const msg = restore ? `${t('確定要還原')} ${what}<br>${t('將刪除此筆歷史並還原為持有狀態。')}` : `${t('確定要刪除')} ${what}`;","const msg = restore ? `${t('確定要還原 {name} 在 {date} 的賣出記錄嗎？', { name: nm, date: dt })}<br>${t('將刪除此筆歷史並還原為持有狀態。')}` : t('確定要刪除 {name} 在 {date} 的賣出記錄嗎？', { name: nm, date: dt });"],
]);
