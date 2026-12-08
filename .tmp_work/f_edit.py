def sub(p, pairs):
    s=open(p,encoding='utf-8',newline='').read()
    for a,b in pairs:
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    open(p,'w',encoding='utf-8',newline='').write(s)

sub('index.html',[
 ('<div id="attrib">地形資料 © Mapzen','<div id="attrib"><span data-i18n="地形資料">地形資料</span> © Mapzen'),
 ('aria-label="擲骰子" title="擲骰子">','aria-label="擲骰子" title="擲骰子" data-i18n-aria="擲骰子" data-i18n-title="擲骰子">'),
])

sub('app.js',[
("""                    ? `📈 大盤 +${pct.toFixed(2)}%：居民高舉雙手歡呼、蹦蹦跳跳！`
                    : pct <= -0.15
                      ? d.look && d.look.iso
                          ? `📉 大盤 ${pct.toFixed(2)}%：居民垂頭喪氣、唉聲嘆氣。`
                          : `📉 大盤 ${pct.toFixed(2)}%：居民垂頭喪氣，邊哭邊擦眼淚。`
                      : '➖ 大盤平盤：居民悠閒散步，偶爾揮揮手。';""",
"""                    ? $t('📈 大盤 +{pct}%：居民高舉雙手歡呼、蹦蹦跳跳！', { pct: pct.toFixed(2) })
                    : pct <= -0.15
                      ? d.look && d.look.iso
                          ? $t('📉 大盤 {pct}%：居民垂頭喪氣、唉聲嘆氣。', { pct: pct.toFixed(2) })
                          : $t('📉 大盤 {pct}%：居民垂頭喪氣，邊哭邊擦眼淚。', { pct: pct.toFixed(2) })
                      : $t('➖ 大盤平盤：居民悠閒散步，偶爾揮揮手。');"""),
("""                title: `${m ? m.short || m.zh : ''}居民`,
                kind: '人物文化',
                desc: outfit ? `穿著${outfit}。他們會隨該國主要指數的漲跌有不同反應。` : '會隨該國主要指數的漲跌有不同反應。',
                mood,""",
"""                title: $t('{name}居民', { name: m ? m.short || m.zh : '' }),
                kind: '人物文化',
                desc: outfit ? $t('穿著{outfit}。他們會隨該國主要指數的漲跌有不同反應。', { outfit: $t(outfit) }) : $t('會隨該國主要指數的漲跌有不同反應。'),
                tr: true,
                mood,"""),
("""<div class="tn">${esc($t(info.title))}</div>` +""","""<div class="tn">${esc(info.tr ? info.title : $t(info.title))}</div>` +"""),
("""<div class="td">${esc($t(info.desc))}</div>${info.mood""","""<div class="td">${esc(info.tr ? info.desc : $t(info.desc))}</div>${info.mood"""),
("""        const animalName = override ? override[0] : tipKey ? tips[tipKey][1] : '';
        const desc = override ? override[1] : tipKey ? tips[tipKey][3] : `${name}的代表動物。`;""",
"""        const animalName = override ? $t(override[0]) : tipKey ? $t(tips[tipKey][1]) : '';
        const desc = override ? $t(override[1]) : tipKey ? $t(tips[tipKey][3]) : $t('{name}的代表動物。', { name });"""),
("""esc(animalName || name + '的代表動物')}</div>` +
            `<span class="tk" data-k="動物">動物</span>""","""esc(animalName || $t('{name}的代表動物', { name }))}</div>` +
            `<span class="tk" data-k="動物">${esc($t('動物'))}</span>"""),
("""<b>${$t('總部')}</b>　${c.addr}</div>""","""<b>${$t('總部')}</b>　${$t(c.addr)}</div>"""),
])
