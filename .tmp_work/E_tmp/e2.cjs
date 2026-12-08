const ed=require('D:/Code/Other/StockV/.tmp_work/E_tmp/edlib.cjs');
ed('watch-dialog.js',[
["`｜中跌 +${b.mediumDropBonus}`","`｜${t('中跌')} +${b.mediumDropBonus}`"],
["`｜大跌 +${b.bigDropBonus}`","`｜${t('大跌')} +${b.bigDropBonus}`"],
["`｜二波 +${b.secondWaveBonus}`","`｜${t('二波')} +${b.secondWaveBonus}`"],
["`｜跌幅 ${dec(","`｜${t('跌幅')} ${dec("],
["${esc(d.dropType)}</span>","${esc(t(d.dropType))}</span>"],
["<div class=\"rec-formula-detail\">基礎 ${d.th}","<div class=\"rec-formula-detail\">${t('基礎')} ${d.th}"],
["${r.s.signalBadge ? `｜${t('訊號')} ${esc(r.s.signalBadge)}` : ''}","${r.s.signalBadge ? `｜${t('訊號')} ${esc(signalText(r.s.signalBadge))}` : ''}"],
["import { esc, t, tn, logoSvg } from './util.js';","import { esc, t, tn, logoSvg, signalText } from './util.js';"],
]);
