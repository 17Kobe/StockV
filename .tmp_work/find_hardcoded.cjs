// AST 掃描：找含中文、且不是 t()/$t() 的第一個引數的字串字面值 / 樣板字串片段
const fs = require('fs'), path = require('path');
const acorn = require('D:/Code/Other/iKDx/node_modules/acorn');
const walkLib = {
    full(node, cb) { (function rec(n) { if (!n || typeof n.type !== 'string') return; cb(n); for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(rec); else if (v && typeof v.type === 'string') rec(v); } })(node); },
    fullAncestor(node, cb) { (function rec(n, anc) { if (!n || typeof n.type !== 'string') return; const a = [...anc, n]; cb(n, null, a); for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => rec(x, a)); else if (v && typeof v.type === 'string') rec(v, a); } })(node, []); },
};
const site = 'D:/Code/Other/StockV/site';
const han = /[\u4e00-\u9fff]/;
function files(d, o = []) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) { if (['assets', 'vendor', 'libs', 'i18n', 'workers'].includes(f.name)) continue; files(p, o); }
        else if (/\.js$/.test(f.name) && !/^(_scan|dbg|geosprites|geoscenes|folk25|natives|corp-logos|sea|terrain|globe|tips)/.test(f.name)) o.push(p);
    }
    return o;
}
const only = process.argv[2];
const out = [];
for (const f of files(site)) {
    if (only && !f.replace(/\\/g, '/').includes(only)) continue;
    const src = fs.readFileSync(f, 'utf8');
    let ast;
    try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true }); }
    catch (e) { try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', locations: true }); } catch (e2) { console.log('PARSE FAIL', f, e2.message); continue; } }
    const tCalls = new Set();
    walkLib.full(ast, n => {
        if (n.type === 'CallExpression') {
            const c = n.callee;
            const nm = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && c.property.name === 't' ? 't' : '';
            if ((nm === 't' || nm === '$t') && n.arguments[0]) tCalls.add(n.arguments[0]);
        }
    });
    walkLib.fullAncestor(ast, (n, st, anc) => {
        let v = null;
        if (n.type === 'Literal' && typeof n.value === 'string') v = n.value;
        else if (n.type === 'TemplateElement') v = n.value.cooked;
        if (v == null || !han.test(v)) return;
        const parent = anc[anc.length - 2];
        if (tCalls.has(n) || (parent && tCalls.has(parent) && parent.type === 'TemplateLiteral')) return;
        out.push(`${path.relative(site, f)}:${n.loc.start.line}\t${v.replace(/\s+/g, ' ').slice(0, 90)}`);
    });
}
console.log(out.join('\n'));
console.error('total', out.length);
