/*! 股市村 StockV 正式站建置腳本 */
// 把原始碼 site/ 複製到 dist/，再做：
//   - JS：terser 壓縮、去掉所有註解（保留 /*! 版權行）、不產生 source map。
//         只改名「函式內的區域變數」（mangle.toplevel:false），全域名稱、模組 export、
//         動態 import 的字串路徑、Worker 檔名全部保留 → 不會改變行為。
//   - CSS：clean-css 壓縮並去註解。
//   - HTML：去掉註解（保留含版權字樣的那行），並在最前面注入網域鎖。
//   - vendor/：第三方函式庫（已壓縮）原樣複製，不動。
// 原始碼 site/ 與本機預覽（scripts/serve_local.py）完全不受影響，除錯照舊。
//
// 用法：npm run build   → 產出 dist/（Cloudflare Pages 的 Build output directory 要改成 dist）

import { readFileSync, writeFileSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify as terserMinify } from 'terser';
import CleanCSS from 'clean-css';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'site');
const OUT = join(ROOT, 'dist');
const GUARD = readFileSync(join(ROOT, 'scripts', 'domain-guard.js'), 'utf8').trim();

const isVendor = (p) => p.split(sep).includes('vendor');
// picks/ 底下是 ES module（含 type:'module' 的 Worker）；最外層的 *.js 是傳統 <script> 全域檔
const isModule = (rel) => rel.split(sep).includes('picks');

function walk(dir) {
    const out = [];
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) out.push(...walk(full));
        else out.push(full);
    }
    return out;
}

async function run() {
    rmSync(OUT, { recursive: true, force: true });
    cpSync(SRC, OUT, { recursive: true });

    const files = walk(OUT);
    let js = 0,
        css = 0,
        html = 0,
        kept = 0;

    for (const file of files) {
        const rel = relative(OUT, file);
        if (isVendor(rel)) {
            kept++;
            continue; // 第三方函式庫原樣保留
        }
        if (file.endsWith('.js')) {
            const code = readFileSync(file, 'utf8');
            const res = await terserMinify(code, {
                module: isModule(rel),
                compress: true,
                mangle: { toplevel: false }, // 只改名區域變數，保留全域／export／全部外部可見名稱
                format: { comments: /^!/ }, // 只留 /*! 版權行
                sourceMap: false,
            });
            if (res.error) throw new Error(`terser 失敗：${rel}\n${res.error}`);
            writeFileSync(file, res.code ?? '');
            js++;
        } else if (file.endsWith('.css')) {
            const code = readFileSync(file, 'utf8');
            const res = new CleanCSS({ level: 1 }).minify(code);
            if (res.errors.length) throw new Error(`clean-css 失敗：${rel}\n${res.errors.join('\n')}`);
            writeFileSync(file, res.styles);
            css++;
        } else if (file.endsWith('.html')) {
            let s = readFileSync(file, 'utf8');
            // 去掉 HTML 註解，但保留含「Work ID」版權字樣的那行
            s = s.replace(/<!--([\s\S]*?)-->/g, (m, body) => (/Work ID/i.test(body) ? m : ''));
            // 在 <head> 最前面注入網域鎖（每頁只注入一次）
            if (!s.includes('StockV: unauthorized host')) {
                s = s.replace(/<head([^>]*)>/i, (m) => `${m}\n<script>${GUARD}</script>`);
            }
            writeFileSync(file, s);
            html++;
        }
    }

    console.log(`建置完成 → dist/`);
    console.log(`  JS 壓縮 ${js}、CSS 壓縮 ${css}、HTML 處理 ${html}、vendor 原樣保留 ${kept}`);
}

run().catch((e) => {
    console.error(e);
    process.exit(1);
});
