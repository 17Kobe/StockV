"""合併各組翻譯到 site/i18n/{en,ja,ko,zh-CN}.js

用法：python merge_tr.py
- tr/*.json：{ key: {en, ja, ko} }
- 簡體：用 OpenCC tw2sp（詞彙層級）+ 財務用語覆寫轉換，不手寫
- 只新增字典沒有的 key；已有的不動
"""
import json, glob, re, os, sys
import opencc

SITE = os.path.join(os.path.dirname(__file__), '..', 'site', 'i18n')
tw2sp = opencc.OpenCC('tw2sp')

# 大陸財經習慣用語（在 OpenCC 之前先替換繁體原文）
TERMS = [
    ('殖利率', '股息率'), ('本益比', '市盈率'), ('報酬率', '回报率'), ('股利', '股息'), ('配息', '派息'),
    ('自選股', '自选股'), ('自選', '自选'), ('持倉', '持仓'), ('除息', '除息'),
    ('黃金交叉', '金叉'), ('死亡交叉', '死叉'), ('週K', '周K'), ('週 K', '周 K'), ('週線', '周线'),
    ('K線', 'K线'), ('布林', '布林'), ('資產負債', '资产负债'),
]
# OpenCC 之後再修正（詞彙轉換誤傷時）
FIX = [('硅', '矽')] if False else []


def to_cn(s):
    for a, b in TERMS:
        s = s.replace(a, '\x00' + b + '\x00')  # 保護替換結果不被 OpenCC 再處理
    parts = s.split('\x00')
    return ''.join(p if i % 2 else tw2sp.convert(p) for i, p in enumerate(parts))


def read_dict(path):
    src = open(path, encoding='utf8').read()
    keys = set()
    for m in re.finditer(r'^\s*"((?:[^"\\]|\\.)*)":', src, re.M):
        keys.add(json.loads('"' + m.group(1) + '"'))
    return src, keys


def append(path, entries):
    src, keys = read_dict(path)
    new = {k: v for k, v in entries.items() if k not in keys}
    if not new:
        return 0
    crlf = '\r\n' in src
    src = src.replace('\r\n', '\n')
    idx = src.rindex('\n});')
    body = ',\n'.join('  %s: %s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False)) for k, v in new.items())
    # 最後一筆後面可能沒逗號
    head = src[:idx].rstrip()
    if not head.endswith(','):
        head += ','
    out = head + '\n' + body + '\n' + src[idx + 1:]
    open(path, 'w', encoding='utf8', newline='').write(out.replace('\n', '\r\n') if crlf else out)
    return len(new)


def main():
    tr = {}
    for f in sorted(glob.glob(os.path.join(os.path.dirname(__file__), 'tr', '[A-F].json'))):
        d = json.load(open(f, encoding='utf8'))
        for k, v in d.items():
            if k in tr:
                continue
            tr[k] = v
    han = re.compile(r'[一-鿿]')
    bad = []
    for k, v in tr.items():
        for lang in ('en', 'ja', 'ko'):
            if lang not in v or not v[lang]:
                bad.append((k, lang, 'missing'))
            elif lang != 'ja' and han.search(v[lang]):
                bad.append((k, lang, 'has-han:' + v[lang]))
            ph = set(re.findall(r'\{\w+\}', k))
            if lang in v and set(re.findall(r'\{\w+\}', v[lang])) != ph:
                bad.append((k, lang, 'placeholder:' + v[lang]))
    if bad:
        print('PROBLEMS', len(bad))
        for b in bad[:60]:
            print(b)
        if '--force' not in sys.argv:
            sys.exit(1)
    n = {}
    for lang in ('en', 'ja', 'ko'):
        n[lang] = append(os.path.join(SITE, lang + '.js'), {k: v[lang] for k, v in tr.items() if lang in v})
    # zh-CN：所有 tr 的 key + 額外指定的 key 檔
    extra = []
    if os.path.exists(os.path.join(os.path.dirname(__file__), 'cn_keys.json')):
        extra = json.load(open(os.path.join(os.path.dirname(__file__), 'cn_keys.json'), encoding='utf8'))
    cn = {k: to_cn(k) for k in list(tr.keys()) + extra}
    n['zh-CN'] = append(os.path.join(SITE, 'zh-CN.js'), cn)
    print('added', n)


main()
