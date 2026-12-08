import json, opencc, re
import os
_d = os.path.join(os.path.dirname(opencc.__file__), 'dictionary', 'JPVariants.txt')
_jp = {}
for _l in open(_d, encoding='utf8'):
    _p = _l.rstrip(chr(10)).split(chr(9))
    if len(_p) == 2 and len(_p[0]) == 1:
        _jp[_p[0]] = _p[1].split(' ')[0]
_jp['臺'] = '台'
class _T:
    def convert(self, s): return ''.join(_jp.get(c, c) for c in s)
t2jp = _T()
names = json.load(open('names.json', encoding='utf8'))  # [[name, id], ...]
rows = {}
for l in open('names_table.txt', encoding='utf8').read().splitlines():
    if not l.strip(): continue
    z, e, j, k = l.split('|')
    rows[z] = (e, t2jp.convert(z) if j == '=' else j, k)
han = re.compile('[一-鿿]')
miss = [(n, i) for n, i in names if han.search(n) and n not in rows]
print('missing', miss)
extra = [z for z in rows if z not in {n for n, _ in names}]
print('extra', extra)
# 簡體覆寫：字元層級轉換會出現與大陸慣用譯名不同的專有名詞
cn_over = {'網飛': '奈飞', '超微半導體': '超威半导体', '波克夏': '伯克希尔·哈撒韦', '禮來': '礼来', '洛克希德馬丁': '洛克希德·马丁',
           '萬事達信用卡': '万事达卡', '亞德諾半導體': '亚德诺半导体', '麥當勞': '麦当劳', '華特迪士尼': '迪士尼', '台積電ADR': '台积电ADR'}
def dump(fn, lang, label, idx, over=None):
    d = {}
    for n, _ in names:
        if n in rows: d[n] = rows[n][idx]
    if over: d.update(over)
    body = ',\n'.join('  %s: %s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False)) for k, v in d.items())
    open(fn, 'w', encoding='utf8', newline='\n').write(
        "/* %s 股票 / ETF / 基金名稱字典。key = 繁體中文名稱（資料來源的 name），value = 譯名；由 i18n.js 載入（I18n.tn）。\n * 查不到的名稱會顯示原文。新增股票時請把名稱補進來（I18n.missingNames() 可列出缺的）。 */\nI18n.addNames('%s', {\n%s\n});\n" % (label, lang, body))
    print(fn, len(d))
dump('../site/i18n/names-en.js', 'en', 'English', 0)
dump('../site/i18n/names-ja.js', 'ja', '日本語', 1)
dump('../site/i18n/names-ko.js', 'ko', '한국어', 2)
# 簡體：逐字轉換 + 少數覆寫（其餘靠 i18n.js 的逐字轉換，不用列）
dump_cn = {n: cn_over[n] for n in cn_over if n in {x for x, _ in names}}
body = ',\n'.join('  %s: %s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False)) for k, v in dump_cn.items())
open('../site/i18n/names-zh-CN.js', 'w', encoding='utf8', newline='\n').write(
    "/* 简体中文 股票名稱字典。大部分名稱由 i18n.js 的「繁→簡逐字轉換」處理，這裡只放大陸慣用譯名和逐字轉換結果不同的名稱。 */\nI18n.addNames('zh-CN', {\n%s\n});\n" % body)
