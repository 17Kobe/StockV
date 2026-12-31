import io
p = 'site/terrain.js'
s = io.open(p, encoding='utf-8').read()
def rd(f): return io.open('.tmp_work/' + f, encoding='utf-8').read()
def rep(s, a, b, new):
    i = s.index(a); j = s.index(b, i); return s[:i] + new + s[j:]
s = rep(s, '// 闊葉樹冠：一群互相重疊的葉團', '// 圓形樹冠的葉團', rd('new_canopy.js'))
s = rep(s, '// 一般闊葉樹（橡樹', '// 白樺：', rd('new_broadleaf.js'))
s = rep(s, '// 針葉樹：整棵是一個略歪', '// 落葉後的枝幹', rd('new_conifer.js'))
s = rep(s, '// 落葉後的枝幹', '// 椰子樹', rd('new_bare.js'))
i = s.index('// 樹葉色票'); s = s[:i] + rd('new_helpers.js') + s[i:]
a = "const SPRUCE = { col: [52, 126, 68], n: 5, hw: 0.46, top: 0.03, th: 0.36 };"
b = "const FIR = { col: [42, 112, 84], n: 6, hw: 0.38, top: 0.02, th: 0.3 };"
assert a in s and b in s
s = s.replace(a, "const SPRUCE = { col: [52, 126, 68], hw: 0.46, top: 0.03, droop: 0.42, gap: 1, front: 3 };")
s = s.replace(b, "const FIR = { col: [42, 112, 84], hw: 0.36, top: 0.02, droop: 0.24, gap: 0.85, front: 2 };")
s = s.replace("// 針葉樹：雲杉（寬、枝層少）、冷杉（窄、偏藍綠），各有積雪版", "// 針葉樹：雲杉（寬、枝叢下垂）、冷杉（窄、枝叢較平、偏藍綠），各有積雪版")
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('ok')
