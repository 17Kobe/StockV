import sys
def apply(path, edits):
    s = open(path, encoding='utf8', newline='').read()
    for e in edits:
        old, new = e[0], e[1]
        cnt = e[2] if len(e) > 2 else 1
        n = s.count(old)
        if n != cnt:
            print('COUNT MISMATCH', n, 'expected', cnt, repr(old[:80])); sys.exit(1)
        s = s.replace(old, new)
    open(path, 'w', encoding='utf8', newline='').write(s)
    print('ok', path, len(edits))
