require('D:/Code/Other/StockV/.tmp_work/E_tmp/edlib.cjs')('dialogs.js',[
["signalClass, logoSvg","signalClass, signalText, logoSvg"],
["${esc(REASON[r] || (typeof r === 'string' ? r : JSON.stringify(r)))}","${esc(REASON[r] ? t(REASON[r]) : typeof r === 'string' ? r : JSON.stringify(r))}"],
["${esc(b || t('目前沒有訊號'))}","${esc(b ? signalText(b) : t('目前沒有訊號'))}"],
["`<span class=\"tp us\">${x.type === 'us_etf' ? 'US ETF' : '美股'}</span>`","`<span class=\"tp us\">${x.type === 'us_etf' ? 'US ETF' : t('美股')}</span>`"],
["? '<span class=\"tp fund\">基金</span>'","? `<span class=\"tp fund\">${t('基金')}</span>`"],
["${x.type === 'tpex' ? '上櫃' : '台股'}","${t(x.type === 'tpex' ? '上櫃' : '台股')}"],
]);
